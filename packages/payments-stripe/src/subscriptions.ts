/**
 * THE MEMBERSHIPS HALF: `subscription-provider@1` spoken to Stripe's subscriptions.
 *
 * The engine calls `createSubscriptionProvider({ http, credentials, mode })`
 * for every operation, with the same key and webhook secret the payment half
 * uses. Stripe charges each period, retries, asks for 3DS and keeps the card;
 * this half makes the customer and the price, opens Checkout in subscription
 * mode, reads a subscription and its invoices, and changes it the few ways
 * Adminium allows. Nothing here keeps state between calls.
 *
 * Stripe's shapes this half relies on (API `2026-09-30.endive`; the measured
 * ones were measured in a sandbox on 2026-12-16):
 *   - A subscription's period lives on its ITEM (`items.data[].current_period_*`).
 *     A cycle invoice's own `period_start`/`period_end` is the period BEFORE the
 *     one it pays; the paid period is its subscription line's `period`.
 *   - `cancel_at_period_end` sets `cancel_at` to the period's end; `cancel_at`
 *     set to that end on its own leaves `cancel_at_period_end` false. Both read
 *     as "ends at the period's end" here.
 *   - An invoice's money is under `payments.data[].payment.payment_intent`;
 *     there is no `invoice.payment_intent` any more.
 *   - The pause endpoint starts the pause at once and moves the period's end to
 *     that moment. Adminium books a pause from the paid-through day, so the
 *     paid end is kept on the subscription's metadata, nothing is credited
 *     (`bill_for` none), and a pause taken back before that day resumes with
 *     the billing day unchanged and nothing charged.
 *   - A membership that starts later is a subscription with a trial at Stripe:
 *     there is no other way to hold its first charge back. The page says the
 *     start date in our line (`start-words.ts`), and a joining fee waits for the
 *     first invoice (`JOINING_FEE_KEY`) instead of being taken at the sign-up.
 *   - No subscription schedules, and never `pause_collection`.
 *
 * Every answer is data; a refusal is a `ProviderError`. Stripe's own words reach
 * staff only after every key-shaped string is taken out of them.
 */

import {
  FIRST_CHARGE_MIN_LEAD_MS,
  providerError,
  type CancelInput,
  type ChangeInput,
  type ChangeMade,
  type ChangePreview,
  type CreateSubscriptionProvider,
  type CredentialCheck,
  type CustomerEnsured,
  type CustomerInput,
  type ManageLink,
  type ManageLinkInput,
  type PaymentDispute,
  type PaymentProviderContext,
  type PendingChange,
  type PeriodKind,
  type PeriodsQuery,
  type PeriodState,
  type PortalEnsured,
  type PortalInput,
  type PortalWarning,
  type PriceEnsured,
  type PriceInput,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type ResumeInput,
  type SignupInput,
  type SignupStarted,
  type SignupState,
  type SubscriptionEvent,
  type SubscriptionEventKind,
  type SubscriptionMissedEvents,
  type SubscriptionPeriod,
  type SubscriptionPeriods,
  type SubscriptionProvider,
  type SubscriptionState,
  type SubscriptionStatus,
  type WebhookDelivery,
} from '@adminium/add-on-host/contracts';

import { stripeDecimal, stripeMinor } from './currency.ts';
import type { FormValue } from './form.ts';
import { checkoutLocale } from './locale.ts';
import { methodInfo } from './methods.ts';
import { verifyStripeSignature } from './signature.ts';
import { startWords } from './start-words.ts';
import {
  asObject,
  checkStripeCredentials,
  clockOf,
  createStripeProvider,
  idOf,
  isError,
  scrub,
  STRIPE_ADD_ON_KEY,
  stripeClient,
  text,
  type Json,
  type StripeProviderOptions,
} from './transport.ts';
import {
  JOINING_FEE_KEY,
  JOINING_FEE_KIND,
  KIND_KEY,
  MEMBERSHIP_KEY,
  MEMBERSHIP_PERMISSION_PROBES,
  PAID_THROUGH_KEY,
  PERMISSION_PROBES,
  PORTAL_MARK,
  SIGNATURE_HEADER,
  SIGNUP_LIFETIME_SECONDS,
  STRIPE_PATHS,
  SUBSCRIPTION_EVENTS,
} from './wire.ts';

/** What a membership needs of the key: the payment half's own permissions, then the memberships ones. */
const MEMBERSHIP_PROBES = [...PERMISSION_PROBES.filter((probe) => probe.optional !== true), ...MEMBERSHIP_PERMISSION_PROBES];

/** Stripe's statuses, read in the contract's words (a pause is read on its own, below). */
const STATUSES: Readonly<Record<string, SubscriptionStatus>> = {
  incomplete: 'pending',
  trialing: 'delayed',
  active: 'active',
  past_due: 'past_due',
  unpaid: 'lapsed',
  paused: 'paused',
  canceled: 'ended',
  incomplete_expired: 'ended',
};

const DISPUTE_STATUSES: Readonly<Record<string, PaymentDispute['status']>> = { won: 'won', lost: 'lost', warning_closed: 'closed' };

/** The line a joining fee is shown under on Checkout and the invoice. */
const JOINING_FEE_NAME = 'Joining fee';

const seconds = (ms: number) => Math.floor(ms / 1000);
const millis = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value * 1000) : null);
const list = (value: unknown): Json[] => {
  const data = asObject(value)?.['data'] ?? value;
  return Array.isArray(data) ? data.map(asObject).filter((one): one is Json => one !== null) : [];
};

/** A short stable name from text: hex of SHA-256, for the ids Adminium chooses at Stripe (a product, a price's lookup key). */
async function digest(...parts: string[]): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\u0000')));
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, 40);
}

/** Builds the memberships half for one operation. */
export function createStripeSubscriptions(context: PaymentProviderContext, options: StripeProviderOptions = {}): SubscriptionProvider {
  const now = clockOf(options);
  const live = context.mode === 'live';
  const { request, call, refusal } = stripeClient(context, options);
  const payments = () => createStripeProvider(context, options);

  function amountOf(minor: unknown, currency: string | null): string | null {
    if (currency === null || (typeof minor !== 'number' && typeof minor !== 'string')) return null;
    const decimal = stripeDecimal(String(minor), currency);
    return isError(decimal) ? null : decimal;
  }

  // ─── The subscription ─────────────────────────────────────────────────────

  async function readSubscription(ref: string): Promise<Json | ProviderError> {
    return request('GET', `${STRIPE_PATHS.subscription(ref)}?expand[]=default_payment_method&expand[]=latest_invoice`);
  }

  function stateOf(sub: Json): SubscriptionState | ProviderError {
    const subscriptionRef = text(sub['id']);
    const status = STATUSES[text(sub['status']) ?? ''];
    const items = list(sub['items']);
    const item = items[0] ?? null;
    const price = asObject(item?.['price']);
    const priceRef = idOf(item?.['price']);
    const currency = (text(sub['currency']) ?? text(price?.['currency']))?.toUpperCase() ?? null;
    if (subscriptionRef === null || status === undefined || priceRef === null || currency === null) {
      return providerError('UNAVAILABLE', 'Stripe sent a subscription Adminium cannot read.');
    }
    const metadata = asObject(sub['metadata']) ?? {};
    const perUnit = text(price?.['billing_scheme']) !== 'tiered' && text(asObject(price?.['recurring'])?.['usage_type']) !== 'metered';
    const unitAmount = perUnit ? amountOf(price?.['unit_amount'], currency) : null;
    const quantity = typeof item?.['quantity'] === 'number' ? Math.max(0, Math.min(1_000_000, Math.floor(item['quantity'] as number))) : 1;

    let start = millis(item?.['current_period_start']);
    let end = millis(item?.['current_period_end']);
    // A pause booked ahead: Stripe moved the end to the pause; the paid end is the one kept on the metadata.
    const paidThrough = millis(Number(text(metadata[PAID_THROUGH_KEY]) ?? Number.NaN));
    if (status === 'paused' && paidThrough !== null && (end === null || paidThrough > end)) end = paidThrough;
    if (start === null || end === null || end <= start) {
      start = null;
      end = null;
    }

    const cancelAtRaw = millis(sub['cancel_at']);
    const itemEnd = millis(item?.['current_period_end']);
    const atPeriodEnd = sub['cancel_at_period_end'] === true || (cancelAtRaw !== null && itemEnd !== null && cancelAtRaw === itemEnd && status !== 'paused');
    const details = asObject(asObject(sub['status_details'])?.['paused']);
    const pauseType = text(asObject(details?.['subscription'])?.['type']);
    const pausedBy = status === 'paused' ? (pauseType === 'pause_requested' ? 'request' : 'rule') : null;

    const invoice = asObject(sub['latest_invoice']);
    const failedAttempts =
      invoice !== null && text(invoice['status']) === 'open' && typeof invoice['attempt_count'] === 'number' ? Math.min(1000, invoice['attempt_count'] as number) : 0;
    const method = text(asObject(sub['default_payment_method'])?.['type']);
    const pending = asObject(sub['pending_update']);
    const pendingItem = list(pending?.['subscription_items'])[0] ?? null;
    const pendingPrice = idOf(pendingItem?.['price']);
    const pendingChange: PendingChange | null =
      pending !== null && pendingPrice !== null
        ? {
            priceRef: pendingPrice,
            quantity: typeof pendingItem?.['quantity'] === 'number' ? (pendingItem['quantity'] as number) : quantity,
            waitsFor: 'payment',
            expiresAt: millis(pending['expires_at']),
          }
        : null;
    const discounts = sub['discounts'];
    const ended = status === 'ended';
    return {
      ok: true,
      subscriptionRef: subscriptionRef.slice(0, 255),
      status,
      membershipId: text(metadata[MEMBERSHIP_KEY])?.slice(0, 255) ?? null,
      customerRef: idOf(sub['customer']),
      priceRef: priceRef.slice(0, 255),
      quantity,
      unitAmount,
      currency,
      currentPeriodStart: start,
      currentPeriodEnd: end,
      firstChargeAt: status === 'delayed' ? millis(sub['trial_end']) : null,
      cancelAtPeriodEnd: !ended && atPeriodEnd,
      cancelAt: ended || atPeriodEnd ? null : cancelAtRaw,
      pausedBy,
      failedAttempts,
      discounted: (Array.isArray(discounts) && discounts.length > 0) || asObject(sub['discount']) !== null,
      foreign: items.length !== 1 || unitAmount === null || text(price?.['type']) === 'one_time',
      delayedMethod: method !== null && methodInfo(method).delayed,
      pendingChange,
      endedAt: ended ? (millis(sub['ended_at']) ?? millis(sub['canceled_at']) ?? millis(sub['created']) ?? now()) : null,
      livemode: sub['livemode'] === true,
    };
  }

  async function status(ref: string): Promise<SubscriptionState | ProviderError> {
    const sub = await readSubscription(ref);
    return isError(sub) ? sub : stateOf(sub);
  }

  /** The subscription as it stands, refused when it has ended (nothing changes an ended one). */
  async function running(ref: string): Promise<{ sub: Json; state: SubscriptionState } | ProviderError> {
    const sub = await readSubscription(ref);
    if (isError(sub)) return sub;
    const state = stateOf(sub);
    if (isError(state)) return state;
    if (state.status === 'ended') return providerError('SUBSCRIPTION_ENDED', 'This subscription has ended at Stripe; nothing can change it now.');
    return { sub, state };
  }

  /** A write to the subscription, answered with how it stands afterwards. */
  async function write(path: string, form: Parameters<typeof request>[2], key?: string): Promise<SubscriptionState | ProviderError> {
    const body = await request('POST', path, form, key);
    if (isError(body)) return body;
    const ref = text(body['id']);
    return ref === null ? providerError('UNAVAILABLE', 'Stripe sent no subscription back.') : status(ref);
  }

  // ─── Its invoices, as periods ─────────────────────────────────────────────

  async function intentOf(ref: string | null): Promise<Json | null> {
    if (ref === null) return null;
    const body = await request('GET', STRIPE_PATHS.paymentIntent(ref));
    return isError(body) ? null : body;
  }

  async function periodOf(invoice: Json): Promise<SubscriptionPeriod | null> {
    const periodRef = text(invoice['id']);
    const currency = text(invoice['currency'])?.toUpperCase() ?? null;
    const invoiceStatus = text(invoice['status']);
    if (periodRef === null || currency === null || invoiceStatus === null || invoiceStatus === 'draft') return null;
    const total = Number(invoice['total'] ?? 0);
    const due = Number(invoice['amount_due'] ?? 0);
    if (total <= 0 && due <= 0) return null;

    const lines = list(invoice['lines']);
    const parentOf = (line: Json) => asObject(line['parent']);
    const subLine = (line: Json) => text(parentOf(line)?.['type']) === 'subscription_item_details';
    const proration = (line: Json) => asObject(parentOf(line)?.['subscription_item_details'])?.['proration'] === true;
    const own = lines.find((line) => subLine(line) && !proration(line)) ?? null;
    const reason = text(invoice['billing_reason']);
    const created = millis(invoice['created']) ?? now();

    let kind: PeriodKind = reason === 'subscription_update' ? 'difference' : 'period';
    let feeMinor = 0;
    for (const line of lines) if (!subLine(line) && typeof line['amount'] === 'number') feeMinor += line['amount'] as number;
    // A sign-up with a delayed first charge: its first invoice carries only the joining fee.
    if (reason === 'subscription_create' && own !== null && Number(own['amount'] ?? 0) === 0 && feeMinor > 0) kind = 'fee';

    let start: number | null;
    let end: number | null;
    if (kind === 'fee') {
      start = created;
      end = created;
    } else {
      const from = kind === 'difference' ? (lines.find((line) => subLine(line) && Number(line['amount'] ?? 0) > 0) ?? own) : own;
      const period = asObject(from?.['period']);
      start = millis(period?.['start']) ?? millis(invoice['period_start']);
      end = millis(period?.['end']) ?? millis(invoice['period_end']);
      if (start === null || end === null || end <= start) return null;
    }

    const paid = invoiceStatus === 'paid';
    const money = list(invoice['payments']).map((one) => asObject(one['payment']));
    const chargeRef = money.map((payment) => idOf(payment?.['payment_intent']) ?? idOf(payment?.['charge'])).find((one) => one !== null) ?? null;
    let state: PeriodState = paid ? 'paid' : invoiceStatus === 'void' ? 'void' : invoiceStatus === 'uncollectible' ? 'failed' : 'open';
    let failureMessage: string | null = null;
    if (state === 'open' && Number(invoice['attempt_count'] ?? 0) > 0) {
      const intent = await intentOf(chargeRef);
      const intentStatus = text(intent?.['status']);
      if (intentStatus === 'processing') state = 'processing';
      else if (intentStatus !== 'requires_action') {
        state = 'failed';
        const error = text(asObject(intent?.['last_payment_error'])?.['message']) ?? text(asObject(invoice['last_finalization_error'])?.['message']);
        failureMessage = scrub(error ?? 'The charge did not go through.', context.credentials).slice(0, 2000);
      }
    }
    const amount = amountOf(paid ? invoice['amount_paid'] : invoice['amount_due'], currency);
    if (amount === null || /^0+(\.0+)?$/.test(amount)) return null;
    const joiningFee = kind === 'period' && feeMinor > 0 ? amountOf(feeMinor, currency) : null;
    return {
      periodRef: periodRef.slice(0, 255),
      kind,
      state,
      amount,
      currency,
      joiningFee,
      start,
      end,
      chargeRef: paid || state === 'processing' || state === 'failed' ? (chargeRef?.slice(0, 255) ?? null) : null,
      paidWith: null,
      paidAt: paid ? (millis(asObject(invoice['status_transitions'])?.['paid_at']) ?? created) : null,
      failureMessage,
    };
  }

  /** Every invoice of one subscription made at or after `since`, oldest first. At most 500 are read. */
  async function invoicesOf(ref: string, since: number | null): Promise<Json[] | ProviderError> {
    const out: Json[] = [];
    let after: string | null = null;
    for (let page = 0; page < 5; page += 1) {
      const query = new URLSearchParams({ subscription: ref, limit: '100' });
      query.append('expand[]', 'data.payments');
      if (since !== null) query.set('created[gte]', String(seconds(since)));
      if (after !== null) query.set('starting_after', after);
      const body = await request('GET', `${STRIPE_PATHS.invoices}?${query.toString()}`);
      if (isError(body)) return body;
      const data = list(body['data']);
      out.push(...data);
      after = text(data.at(-1)?.['id']);
      if (body['has_more'] !== true || after === null) break;
    }
    return out.reverse();
  }

  // ─── Events ───────────────────────────────────────────────────────────────

  function eventOf(event: Json): SubscriptionEvent | ProviderError {
    const eventId = text(event['id']);
    const type = text(event['type']);
    const created = event['created'];
    if (eventId === null || type === null || typeof created !== 'number') {
      return providerError('INVALID_REQUEST', 'The event is missing its id, type or time.');
    }
    const object = asObject(asObject(event['data'])?.['object']) ?? {};
    const metadata = asObject(object['metadata']);
    let kind: SubscriptionEventKind = 'other';
    let signupRef: string | null = null;
    let subscriptionRef: string | null = null;
    let membershipId: string | null = null;
    let periodRef: string | null = null;
    let chargeRef: string | null = null;
    let refundRef: string | null = null;
    let declined = false;
    let dispute: PaymentDispute | undefined;
    if (type.startsWith('checkout.session.')) {
      if (text(object['mode']) === 'subscription') {
        kind = 'signup';
        signupRef = text(object['id']);
        subscriptionRef = idOf(object['subscription']);
        membershipId = text(object['client_reference_id']) ?? text(metadata?.[MEMBERSHIP_KEY]);
      }
    } else if (type === 'customer.subscription.pending_update_applied' || type === 'customer.subscription.pending_update_expired') {
      kind = 'change';
      subscriptionRef = text(object['id']);
      membershipId = text(metadata?.[MEMBERSHIP_KEY]);
    } else if (type.startsWith('customer.subscription.')) {
      kind = 'subscription';
      subscriptionRef = text(object['id']);
      membershipId = text(metadata?.[MEMBERSHIP_KEY]);
    } else if (type.startsWith('invoice.')) {
      const details = asObject(asObject(object['parent'])?.['subscription_details']);
      subscriptionRef = idOf(details?.['subscription']);
      if (subscriptionRef !== null) {
        kind = 'period';
        periodRef = text(object['id']);
        membershipId = text(asObject(details?.['metadata'])?.[MEMBERSHIP_KEY]);
        declined = type === 'invoice.payment_failed' && text(object['billing_reason']) === 'subscription_create';
      }
    } else if (type === 'setup_intent.setup_failed') {
      // A card refused while a trial's sign-up saved it: counted toward the card-testing breakers.
      declined = true;
    } else if (type === 'charge.refunded') {
      kind = 'refund';
      chargeRef = idOf(object['payment_intent']);
      refundRef = idOf(list(object['refunds'])[0]);
    } else if (type.startsWith('charge.dispute.')) {
      kind = 'dispute';
      chargeRef = idOf(object['payment_intent']);
      const currency = text(object['currency'])?.toUpperCase() ?? null;
      const amount = amountOf(object['amount'], currency);
      dispute = {
        status: DISPUTE_STATUSES[text(object['status']) ?? ''] ?? (type === 'charge.dispute.closed' ? 'closed' : 'open'),
        amount,
        currency: amount === null ? null : currency,
        openedAt: millis(object['created']),
      };
    }
    const clip = (value: string | null) => (value === null ? null : value.slice(0, 255));
    return {
      ok: true,
      eventId: eventId.slice(0, 255),
      type: type.slice(0, 120),
      kind,
      signupRef: clip(signupRef),
      subscriptionRef: clip(subscriptionRef),
      membershipId: clip(membershipId),
      periodRef: clip(periodRef),
      chargeRef: clip(chargeRef),
      refundRef: clip(refundRef),
      declined,
      ...(dispute === undefined ? {} : { dispute }),
      livemode: event['livemode'] === true,
      occurredAt: Math.max(0, Math.round(created * 1000)),
    };
  }

  // ─── A joining fee that waits for the first invoice ───────────────────────

  interface Fee {
    minor: string;
    state: 'due' | 'added' | 'held';
    times: number;
  }
  const feeText = (fee: Fee) => `${fee.minor}:${fee.state}:${String(fee.times)}`;
  function feeOf(sub: Json): Fee | null {
    const match = /^([1-9]\d{0,14}):(due|added|held):(\d{1,4})$/.exec(text(asObject(sub['metadata'])?.[JOINING_FEE_KEY]) ?? '');
    return match === null ? null : { minor: match[1]!, state: match[2] as Fee['state'], times: Number(match[3]) };
  }

  /** What a joining fee is billed as at Stripe, made the first time. */
  async function feeEntry(): Promise<string | ProviderError> {
    const ref = `adm_${await digest(JOINING_FEE_KIND)}`;
    const known = await request('GET', STRIPE_PATHS.product(ref));
    if (!isError(known)) return ref;
    if (known.code !== 'NOT_FOUND') return known;
    const made = await request('POST', STRIPE_PATHS.products, { id: ref, name: JOINING_FEE_NAME, metadata: { [KIND_KEY]: JOINING_FEE_KIND } }, `product:${ref}`);
    return isError(made) ? made : ref;
  }

  /** Puts a fee that is not on an invoice yet on the next one, and says so in the same write, so it is put there once. */
  async function addFee(sub: Json): Promise<ProviderError | null> {
    const fee = feeOf(sub);
    const ref = text(sub['id']);
    const currency = text(sub['currency']);
    if (fee === null || fee.state === 'added' || ref === null || currency === null) return null;
    const product = await feeEntry();
    if (isError(product)) return product;
    const added = await request(
      'POST',
      STRIPE_PATHS.subscription(ref),
      {
        add_invoice_items: [{ price_data: { currency, product, unit_amount: fee.minor }, quantity: 1, metadata: { [KIND_KEY]: JOINING_FEE_KIND } }],
        proration_behavior: 'none',
        metadata: { [JOINING_FEE_KEY]: feeText({ ...fee, state: 'added', times: fee.times + 1 }) },
      },
      `fee:${ref}:${String(fee.times)}`,
    );
    return isError(added) ? added : null;
  }

  /** Takes a waiting fee off again. The customer is this membership's alone, and only Adminium's own line is touched. */
  async function removeFee(sub: Json): Promise<ProviderError | null> {
    const fee = feeOf(sub);
    const ref = text(sub['id']);
    const customer = idOf(sub['customer']);
    if (fee === null || fee.state !== 'added' || ref === null || customer === null) return null;
    const waiting = await request('GET', `${STRIPE_PATHS.invoiceItems}?${new URLSearchParams({ customer, pending: 'true', limit: '100' }).toString()}`);
    if (isError(waiting)) return waiting;
    for (const item of list(waiting['data'])) {
      const id = text(item['id']);
      if (id === null || text(asObject(item['metadata'])?.[KIND_KEY]) !== JOINING_FEE_KIND) continue;
      const gone = await request('DELETE', STRIPE_PATHS.invoiceItem(id));
      if (isError(gone) && gone.code !== 'NOT_FOUND') return gone;
    }
    const written = await request('POST', STRIPE_PATHS.subscription(ref), { metadata: { [JOINING_FEE_KEY]: feeText({ ...fee, state: 'held' }) } });
    return isError(written) ? written : null;
  }

  // ─── Sign-ups ─────────────────────────────────────────────────────────────

  function signupOf(session: Json): SignupState | ProviderError {
    const signupRef = text(session['id']);
    if (signupRef === null) return providerError('UNAVAILABLE', 'Stripe sent a sign-up with no id.');
    const state = text(session['status']);
    const subscriptionRef = idOf(session['subscription']);
    const status = state === 'expired' ? 'expired' : state === 'complete' && subscriptionRef !== null ? 'completed' : 'open';
    return {
      ok: true,
      signupRef,
      status,
      membershipId: text(session['client_reference_id']) ?? text(asObject(session['metadata'])?.[MEMBERSHIP_KEY]),
      subscriptionRef: status === 'completed' ? subscriptionRef : null,
      customerRef: idOf(session['customer']),
      livemode: session['livemode'] === true,
    };
  }

  /** The open sign-up page made for this membership, if Stripe still has one. */
  async function openSignupOf(membershipId: string, customerRef: string | null): Promise<Json | null> {
    const query = new URLSearchParams({ status: 'open', limit: '100' });
    if (customerRef !== null) query.set('customer', customerRef);
    const found = await request('GET', `${STRIPE_PATHS.sessions}?${query.toString()}`);
    if (isError(found)) return null;
    return list(found['data']).find((one) => text(one['mode']) === 'subscription' && text(one['client_reference_id']) === membershipId.slice(0, 200)) ?? null;
  }

  async function signupStatus(ref: string): Promise<SignupState | ProviderError> {
    const session = await request('GET', STRIPE_PATHS.session(ref));
    if (isError(session)) return session;
    if (text(session['mode']) !== null && text(session['mode']) !== 'subscription') return providerError('NOT_FOUND', 'That checkout is not a membership sign-up.');
    const state = signupOf(session);
    if (isError(state) || state.subscriptionRef === null || text(asObject(session['metadata'])?.[JOINING_FEE_KEY]) === null) return state;
    // A fee that goes with the first charge is on the next invoice before the sign-up counts as finished.
    const sub = await request('GET', STRIPE_PATHS.subscription(state.subscriptionRef));
    if (isError(sub)) return sub;
    const failed = feeOf(sub)?.state === 'due' && text(sub['status']) !== 'canceled' ? await addFee(sub) : null;
    return failed ?? state;
  }

  // ─── The card page ────────────────────────────────────────────────────────

  /** Whether a portal configuration is Adminium's own, as made: the card and invoice history only. */
  function isOurs(config: Json): boolean {
    const features = asObject(config['features']) ?? {};
    const on = (name: string) => asObject(features[name])?.['enabled'] === true;
    return (
      config['active'] !== false &&
      text(asObject(config['metadata'])?.['adminium']) === PORTAL_MARK.adminium &&
      on('payment_method_update') &&
      on('invoice_history') &&
      !on('subscription_cancel') &&
      !on('subscription_update') &&
      !on('customer_update')
    );
  }

  function warningsOf(config: Json | null): PortalWarning[] {
    if (config === null) return [];
    const features = asObject(config['features']) ?? {};
    const on = (name: string) => asObject(features[name])?.['enabled'] === true;
    const out: PortalWarning[] = [];
    if (on('subscription_cancel')) out.push('cancel');
    if (on('subscription_update')) out.push('plan_changes');
    if (asObject(config['login_page'])?.['enabled'] === true) out.push('login_page');
    return out;
  }

  const provider: SubscriptionProvider = {
    key: STRIPE_ADD_ON_KEY,
    mode: context.mode,
    /** A pause that has begun ends with a fresh period, charged then. */
    resumesAtOnce: true,

    checkCredentials(): Promise<CredentialCheck | ProviderError> {
      return checkStripeCredentials(context, options, MEMBERSHIP_PROBES);
    },

    async ensureCustomer(input: CustomerInput): Promise<CustomerEnsured | ProviderError> {
      if (input.knownRef !== null) {
        const known = await request('GET', STRIPE_PATHS.customer(input.knownRef));
        if (!isError(known) && known['deleted'] !== true) return { ok: true, customerRef: input.knownRef, livemode: live };
        if (isError(known) && known.code !== 'NOT_FOUND') return known;
      }
      const locale = checkoutLocale(input.locale);
      const body = await request(
        'POST',
        STRIPE_PATHS.customers,
        {
          email: input.email,
          metadata: { [MEMBERSHIP_KEY]: input.membershipId },
          ...(locale === 'auto' ? {} : { preferred_locales: [locale] }),
        },
        input.idempotencyKey,
      );
      if (isError(body)) return body;
      const ref = text(body['id']);
      return ref === null ? providerError('UNAVAILABLE', 'Stripe made the customer but sent no id.') : { ok: true, customerRef: ref, livemode: live };
    },

    /**
     * One product per kind of membership (its id chosen by Adminium, so it is
     * found again), and one price per amount, period and currency, found again
     * by a lookup key made from them. A Stripe price has no number of cycles,
     * so a membership of a set number of periods is ended by `cancel(ref, { at })`.
     */
    async ensurePrice(input: PriceInput): Promise<PriceEnsured | ProviderError> {
      const minor = stripeMinor(input.amount, input.currency);
      if (isError(minor)) return minor;
      const productRef = `adm_${await digest(input.productKey, input.planKey)}`;
      const name = input.name.trim() === '' ? 'Membership' : input.name.trim().slice(0, 250);
      const product = await request('GET', STRIPE_PATHS.product(productRef));
      if (isError(product)) {
        if (product.code !== 'NOT_FOUND') return product;
        const made = await request('POST', STRIPE_PATHS.products, { id: productRef, name, metadata: { adminium_kind: input.planKey.slice(0, 450) } }, `${input.idempotencyKey}:product`);
        if (isError(made)) return made;
      } else if (text(product['name']) !== name || product['active'] === false) {
        const renamed = await request('POST', STRIPE_PATHS.product(productRef), { name, active: true });
        if (isError(renamed)) return renamed;
      }
      const lookupKey = `adm_${await digest(productRef, minor.minor, minor.currency, input.interval, String(input.intervalCount))}`;
      const found = await request('GET', `${STRIPE_PATHS.prices}?lookup_keys[]=${encodeURIComponent(lookupKey)}&active=true&limit=1`);
      if (isError(found)) return found;
      let priceRef = text(list(found['data'])[0]?.['id']);
      if (priceRef === null) {
        const made = await request(
          'POST',
          STRIPE_PATHS.prices,
          {
            product: productRef,
            currency: minor.currency.toLowerCase(),
            unit_amount: minor.minor,
            recurring: { interval: input.interval, interval_count: input.intervalCount },
            lookup_key: lookupKey,
            nickname: name,
            metadata: { adminium_kind: input.planKey.slice(0, 450) },
          },
          `${input.idempotencyKey}:price`,
        );
        if (isError(made)) return made;
        priceRef = text(made['id']);
      }
      if (priceRef === null) return providerError('UNAVAILABLE', 'Stripe made the price but sent no id.');
      return { ok: true, productRef, priceRef, cyclesEnforced: input.maxCycles === null, livemode: live };
    },

    async startSignup(input: SignupInput): Promise<SignupStarted | ProviderError> {
      if (input.firstChargeAt !== null && input.firstChargeAt - now() < FIRST_CHARGE_MIN_LEAD_MS) {
        return providerError('TOO_SOON', 'Stripe takes a delayed first charge no sooner than 48 hours ahead: charge the first period now.');
      }
      if (!Number.isInteger(input.quantity) || input.quantity < 1) return providerError('INVALID_REQUEST', 'A membership is for one or more.');
      const lines: FormValue[] = [{ price: input.priceRef, quantity: input.quantity }];
      const starts = input.firstChargeAt !== null && input.firstChargeFor === 'start';
      let waits: string | null = null;
      let says: string | null = null;
      if (input.joiningFee !== null || starts) {
        const price = await request('GET', `${STRIPE_PATHS.prices}/${encodeURIComponent(input.priceRef)}`);
        if (isError(price)) return price;
        const currency = text(price['currency'])?.toUpperCase() ?? '';
        const fee = stripeMinor(input.joiningFee ?? '0', currency);
        if (isError(fee)) return fee;
        if (starts) {
          waits = fee.minor === '0' ? null : `${fee.minor}:due:0`;
          const minor = typeof price['unit_amount'] === 'number' ? BigInt(price['unit_amount']) * BigInt(input.quantity) : null;
          const [amount, total] = [minor, minor === null ? null : minor + BigInt(fee.minor)].map((one) => amountOf(one === null ? null : String(one), currency));
          if (amount != null && total != null) says = startWords({ locale: input.locale, at: input.firstChargeAt!, amount, total, fee: waits === null ? null : amountOf(fee.minor, currency), currency });
        } else if (fee.minor !== '0') lines.push({ quantity: 1, price_data: { currency: fee.currency.toLowerCase(), unit_amount: fee.minor, product_data: { name: JOINING_FEE_NAME } } });
      }
      const form: { [field: string]: FormValue } = {
        mode: 'subscription',
        ui_mode: 'hosted_page',
        line_items: lines,
        success_url: input.successUrl,
        cancel_url: input.cancelUrl,
        client_reference_id: input.membershipId.slice(0, 200),
        metadata: { [MEMBERSHIP_KEY]: input.membershipId, ...(waits === null ? {} : { [JOINING_FEE_KEY]: waits }) },
        ...(says === null ? {} : { custom_text: { submit: { message: says } } }),
        subscription_data: {
          metadata: { [MEMBERSHIP_KEY]: input.membershipId, ...(waits === null ? {} : { [JOINING_FEE_KEY]: waits }) },
          billing_mode: { type: 'flexible' },
          ...(input.firstChargeAt === null ? {} : { trial_end: seconds(input.firstChargeAt) }),
        },
        expires_at: seconds(now()) + SIGNUP_LIFETIME_SECONDS,
        locale: checkoutLocale(input.locale),
        allow_promotion_codes: false,
        automatic_tax: { enabled: false },
        ...(input.customerRef === null ? { customer_email: input.customerEmail } : { customer: input.customerRef }),
      };
      const sent = await call('POST', STRIPE_PATHS.sessions, form, input.idempotencyKey);
      if (isError(sent)) return sent;
      let body: Json;
      if (sent.status >= 200 && sent.status < 300 && sent.body !== null) {
        if (sent.body['livemode'] !== live) return providerError('MODE_MISMATCH', `Stripe answered for ${live ? 'test' : 'live'} payments, and this call was for ${context.mode}.`);
        body = sent.body;
      }
      else if (text(asObject(sent.body?.['error'])?.['type']) === 'idempotency_error') {
        // The same key, sent again later: its page closes at a time that has moved, so Stripe
        // refuses the replay. The sign-up made the first time is still the answer: find it.
        const found = await openSignupOf(input.membershipId, input.customerRef);
        if (found === null) return refusal(sent.status, sent.body, false);
        body = found;
      } else return refusal(sent.status, sent.body, false);
      const ref = text(body['id']);
      const url = text(body['url']);
      if (ref === null || url === null) return providerError('UNAVAILABLE', 'Stripe made the sign-up but sent no page to send the member to.');
      return { ok: true, signupRef: ref, url, expiresAt: millis(body['expires_at']) };
    },

    signupStatus,

    async endSignup(ref: string): Promise<SignupState | ProviderError> {
      const body = await request('POST', STRIPE_PATHS.expireSession(ref));
      if (!isError(body)) return signupOf(body);
      if (body.code !== 'INVALID_REQUEST') return body;
      // Stripe ends only an open session. Read it to say why this one was not.
      const state = await signupStatus(ref);
      if (isError(state)) return body;
      if (state.status === 'completed') return providerError('ALREADY_COMPLETED', 'The member finished signing up before the page could be closed.');
      return state;
    },

    status,

    async periods(ref: string, query: PeriodsQuery): Promise<SubscriptionPeriods | ProviderError> {
      const sub = await request('GET', STRIPE_PATHS.subscription(ref));
      if (isError(sub)) return sub;
      const invoices = await invoicesOf(ref, query.since);
      if (isError(invoices)) return invoices;
      const all: SubscriptionPeriod[] = [];
      for (const invoice of invoices) {
        const period = await periodOf(invoice);
        if (period !== null) all.push(period);
      }
      // The cursor is the last period handed out: the next page starts after it.
      const from = query.cursor === null ? 0 : all.findIndex((one) => one.periodRef === query.cursor) + 1;
      const page = all.slice(from, from + 100);
      const more = from + page.length < all.length;
      return { ok: true, periods: page, cursor: more ? (page.at(-1)?.periodRef ?? null) : null, more, livemode: live };
    },

    async cancel(ref: string, input: CancelInput): Promise<SubscriptionState | ProviderError> {
      const now_ = await running(ref);
      if (isError(now_)) return now_;
      if (input.at === 'now') {
        const body = await request('DELETE', STRIPE_PATHS.subscription(ref));
        if (isError(body)) return body;
        // A fee still waiting has no invoice to go on any more; taken off all the same, so nobody bills it by hand.
        if (now_.state.status === 'delayed') await removeFee(now_.sub);
        return status(ref);
      }
      if (now_.state.status === 'delayed' && (input.at === 'period_end' || input.at <= (now_.state.firstChargeAt ?? 0))) {
        // Ended before it starts: the fee must not be billed on that day. Where Stripe will not take it off, the
        // subscription ends now instead: nothing of it was given yet, and nothing is left to bill it with.
        const failed = await removeFee(now_.sub);
        if (failed !== null) {
          if (failed.retryable) return failed;
          const body = await request('DELETE', STRIPE_PATHS.subscription(ref));
          return isError(body) ? body : status(ref);
        }
      }
      if (input.at === 'period_end') return write(STRIPE_PATHS.subscription(ref), { cancel_at_period_end: true });
      if (!Number.isFinite(input.at) || input.at <= now()) return providerError('INVALID_REQUEST', 'An end date is in the future.');
      return write(STRIPE_PATHS.subscription(ref), { cancel_at: seconds(input.at), proration_behavior: 'none' });
    },

    async undoCancel(ref: string): Promise<SubscriptionState | ProviderError> {
      const now_ = await running(ref);
      if (isError(now_)) return now_;
      const ending = now_.sub['cancel_at_period_end'] === true ? { cancel_at_period_end: false } : now_.sub['cancel_at'] !== null && now_.sub['cancel_at'] !== undefined ? { cancel_at: '' } : null;
      const after = ending === null ? now_.state : await write(STRIPE_PATHS.subscription(ref), ending);
      if (isError(after) || feeOf(now_.sub)?.state !== 'held') return after;
      // It starts after all: the fee goes with its first charge again.
      return (await addFee(now_.sub)) ?? after;
    },

    /**
     * Pauses at Stripe now, keeping the paid end on the metadata: Adminium
     * counts the pause from that day, Stripe charges nothing in the meantime,
     * and nothing is credited for the days already paid.
     */
    async pause(ref: string): Promise<SubscriptionState | ProviderError> {
      const now_ = await running(ref);
      if (isError(now_)) return now_;
      if (now_.state.status === 'paused') return now_.state;
      const paidEnd = now_.state.currentPeriodEnd;
      if (paidEnd !== null) {
        const kept = await request('POST', STRIPE_PATHS.subscription(ref), { metadata: { [PAID_THROUGH_KEY]: String(seconds(paidEnd)) } });
        if (isError(kept)) return kept;
      }
      return write(STRIPE_PATHS.pauseSubscription(ref), { bill_for: { unused_time_from: { type: 'none' }, outstanding_usage_through: { type: 'none' } } });
    },

    async resume(ref: string, input: ResumeInput): Promise<SubscriptionState | ProviderError> {
      const now_ = await running(ref);
      if (isError(now_)) return now_;
      if (now_.state.status !== 'paused') return now_.state;
      const paidThrough = millis(Number(text(asObject(now_.sub['metadata'])?.[PAID_THROUGH_KEY]) ?? Number.NaN));
      const clear = { metadata: { [PAID_THROUGH_KEY]: '' } };
      // Asked to resume now while the paid days still run: Stripe would start a fresh period and charge
      // nothing for it (measured), so the pause is taken back instead, the billing day kept.
      const takeBack = input.at === 'renewal' || (paidThrough !== null && paidThrough > now());
      if (takeBack) {
        if (paidThrough === null || paidThrough <= now()) {
          return providerError('INVALID_REQUEST', 'The paid period has ended, so the pause has begun: resume it now instead.');
        }
        const back = await request('POST', STRIPE_PATHS.resumeSubscription(ref), { billing_cycle_anchor: { type: 'unchanged' }, proration_behavior: 'none' }, input.idempotencyKey);
        if (isError(back)) return back;
        return write(STRIPE_PATHS.subscription(ref), clear);
      }
      const resumed = await request(
        'POST',
        STRIPE_PATHS.resumeSubscription(ref),
        { billing_cycle_anchor: { type: 'now' }, payment_behavior: 'resume_on_payment_success' },
        input.idempotencyKey,
      );
      // A declined card keeps it paused: read how it stands, and say so with the state.
      if (isError(resumed) && resumed.code !== 'INVALID_REQUEST') return resumed;
      const after = await status(ref);
      if (isError(after) || after.status === 'paused') return after;
      return write(STRIPE_PATHS.subscription(ref), clear);
    },

    async changePrice(ref: string, input: ChangeInput): Promise<ChangeMade | ProviderError> {
      const now_ = await running(ref);
      if (isError(now_)) return now_;
      const itemRef = text(list(now_.sub['items'])[0]?.['id']);
      if (itemRef === null) return providerError('UNAVAILABLE', 'Stripe sent a subscription with no item.');
      const items = [{ id: itemRef, price: input.priceRef, quantity: input.quantity }];
      if (input.when === 'renewal') {
        const state = await write(STRIPE_PATHS.subscription(ref), { items, proration_behavior: 'none' }, input.idempotencyKey);
        return isError(state) ? state : { ok: true, subscription: state, approveUrl: null, differenceRef: null };
      }
      const body = await request(
        'POST',
        `${STRIPE_PATHS.subscription(ref)}?expand[]=latest_invoice`,
        { items, proration_behavior: 'always_invoice', payment_behavior: 'pending_if_incomplete' },
        input.idempotencyKey,
      );
      if (isError(body)) return body;
      const invoice = asObject(body['latest_invoice']);
      const differenceRef = text(invoice?.['billing_reason']) === 'subscription_update' ? text(invoice?.['id']) : null;
      const state = await status(ref);
      return isError(state) ? state : { ok: true, subscription: state, approveUrl: null, differenceRef };
    },

    async previewChange(ref: string, input: { priceRef: string; quantity: number }): Promise<ChangePreview | ProviderError> {
      const now_ = await running(ref);
      if (isError(now_)) return now_;
      const itemRef = text(list(now_.sub['items'])[0]?.['id']);
      if (itemRef === null || now_.state.currentPeriodEnd === null) return providerError('INVALID_REQUEST', 'This subscription has no running period to change.');
      const body = await request('POST', STRIPE_PATHS.invoicePreview, {
        subscription: ref,
        subscription_details: {
          items: [{ id: itemRef, price: input.priceRef, quantity: input.quantity }],
          proration_behavior: 'always_invoice',
          proration_date: seconds(now()),
        },
      });
      if (isError(body)) return body;
      const currency = text(body['currency'])?.toUpperCase() ?? null;
      const amount = amountOf(body['amount_due'], currency);
      if (amount === null || currency === null) return providerError('UNAVAILABLE', 'Stripe sent a preview Adminium cannot read.');
      return { ok: true, amount, currency, periodEnd: now_.state.currentPeriodEnd };
    },

    refund(input: RefundInput): Promise<RefundState | ProviderError> {
      return payments().refund(input);
    },

    refundStatus(ref: string): Promise<RefundState | ProviderError> {
      return payments().refundStatus(ref);
    },

    async ensurePortal(input: PortalInput): Promise<PortalEnsured | ProviderError> {
      let configurationRef: string | null = null;
      if (input.knownRef !== null) {
        const known = await request('GET', STRIPE_PATHS.portalConfiguration(input.knownRef));
        if (!isError(known) && isOurs(known)) configurationRef = input.knownRef;
        else if (isError(known) && known.code !== 'NOT_FOUND') return known;
      }
      const all = await request('GET', `${STRIPE_PATHS.portalConfigurations}?limit=100`);
      if (isError(all)) return all;
      const configs = list(all['data']);
      if (configurationRef === null) configurationRef = text(configs.find(isOurs)?.['id']);
      if (configurationRef === null) {
        const made = await request(
          'POST',
          STRIPE_PATHS.portalConfigurations,
          {
            features: {
              payment_method_update: { enabled: true },
              invoice_history: { enabled: true },
              customer_update: { enabled: false },
              subscription_cancel: { enabled: false },
              subscription_update: { enabled: false },
            },
            metadata: { ...PORTAL_MARK },
          },
          input.idempotencyKey,
        );
        if (isError(made)) return made;
        configurationRef = text(made['id']);
        if (configurationRef === null) return providerError('UNAVAILABLE', 'Stripe made the card page settings but sent no id.');
      }
      const fallback = configs.find((one) => one['is_default'] === true) ?? null;
      const defaultWarnings = fallback === null || text(fallback['id']) === configurationRef ? [] : warningsOf(fallback);
      return { ok: true, configurationRef, defaultWarnings };
    },

    async manageLink(customerRef: string, input: ManageLinkInput): Promise<ManageLink | ProviderError> {
      const body = await request('POST', STRIPE_PATHS.portalSessions, {
        customer: customerRef,
        return_url: input.returnUrl,
        locale: checkoutLocale(input.locale),
        ...(input.configurationRef === null ? {} : { configuration: input.configurationRef }),
      });
      if (isError(body)) return body;
      const url = text(body['url']);
      return url === null ? providerError('UNAVAILABLE', 'Stripe opened the card page but sent no address.') : { ok: true, url };
    },

    async readEvent(delivery: WebhookDelivery): Promise<SubscriptionEvent | ProviderError> {
      const secret = context.credentials['webhook_secret'] ?? '';
      if (secret === '') return providerError('SIGNATURE_INVALID', `No webhook signing secret is saved for ${context.mode} payments.`);
      const verdict = await verifyStripeSignature(delivery.rawBody, delivery.headers[SIGNATURE_HEADER], secret, seconds(now()));
      if (verdict !== 'ok') {
        const why: Record<typeof verdict, string> = {
          missing: 'The delivery carries no Stripe signature.',
          malformed: 'The Stripe signature header cannot be read.',
          'too-old': 'The signature is more than five minutes old.',
          mismatch: 'The signature does not match the saved signing secret.',
        };
        return providerError('SIGNATURE_INVALID', why[verdict]);
      }
      let event: Json | null;
      try {
        event = asObject(JSON.parse(delivery.rawBody));
      } catch {
        event = null;
      }
      return event === null ? providerError('INVALID_REQUEST', 'The event is not JSON.') : eventOf(event);
    },

    /**
     * Its own event types, newer than the cursor, whether or not their delivery
     * failed: a subscription's news is read again from Stripe anyway, so a
     * repeat costs a read, and a delivery that "succeeded" to a server that
     * then fell over is not lost.
     */
    async listMissedEvents(cursor: string | null): Promise<SubscriptionMissedEvents | ProviderError> {
      const query = new URLSearchParams({ limit: '100' });
      SUBSCRIPTION_EVENTS.forEach((type, index) => query.append(`types[${index}]`, type));
      if (cursor !== null) query.append('ending_before', cursor);
      const body = await request('GET', `${STRIPE_PATHS.events}?${query.toString()}`);
      if (isError(body)) return body;
      const data = list(body['data']);
      const seen = new Set<string>();
      const events: SubscriptionEvent[] = [];
      for (const one of [...data].reverse()) {
        const event = eventOf(one);
        if (isError(event) || seen.has(event.eventId)) continue;
        seen.add(event.eventId);
        events.push(event);
      }
      const newest = text(data[0]?.['id']);
      return { ok: true, events: events.slice(0, 500), cursor: newest ?? cursor, more: cursor !== null && body['has_more'] === true };
    },
  };
  return provider;
}

/** The server half's export: the factory the engine calls per operation. */
export const createSubscriptionProvider: CreateSubscriptionProvider = (context) => createStripeSubscriptions(context);
