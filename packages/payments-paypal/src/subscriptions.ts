/**
 * THE MEMBERSHIPS HALF: `subscription-provider@1` spoken to PayPal Subscriptions v1.
 *
 * The same client id, secret and webhook as the payment half. What PayPal
 * calls a product and a subscription keep their names here; what the
 * contract calls a price is a PayPal subscription price with one regular
 * cycle (`/v1/billing/…`, PayPal's own path).
 *
 * How PayPal differs from a card service, and what this half does about it:
 *   - No customers: the member signs in to PayPal on its page. `customerRef`
 *     is always null and there is no card page (`manageLink` answers null).
 *   - The sign-up IS the subscription: `startSignup` makes one in
 *     `APPROVAL_PENDING`, and its id is both the sign-up ref and, once the
 *     member approves, the subscription ref.
 *   - PayPal makes a new subscription on every create, request id or not
 *     (measured 2026-12-16). Asked again for the same sign-up, the half
 *     re-reads the one the engine stored (`knownRef`) and answers it while it
 *     is open and made with the same terms.
 *   - An unapproved subscription cannot be ended or marked: every call but a
 *     read answers 404 (measured). `endSignup` is `NOT_SUPPORTED`; the page
 *     lapses after a day in Adminium's reading, and a late approval is a
 *     second subscription the engine cancels and refunds.
 *   - It ends only at once: no cancel at the period end, no undo.
 *   - A pause is a suspend with Adminium's note. Taking it back while the paid
 *     period runs is an activate; after that, the member signs up again.
 *   - A change of price is a revise the member approves on PayPal, and it
 *     applies from the next period. Nothing is charged at once.
 *   - A charge is a sale of the v1 Payments API, refunded there.
 */

import { createHash } from 'node:crypto';

import {
  compareAmounts,
  FIRST_CHARGE_MIN_LEAD_MS,
  providerError,
  sameAmount,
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
  type PaidWith,
  type PaymentProviderContext,
  type PeriodsQuery,
  type PortalEnsured,
  type PortalInput,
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
  type SubscriptionInterval,
  type SubscriptionMissedEvents,
  type SubscriptionPeriod,
  type SubscriptionPeriods,
  type SubscriptionProvider,
  type SubscriptionState,
  type SubscriptionStatus,
  type WebhookDelivery,
  type PaymentDispute,
} from '@adminium/add-on-host/contracts';

import { asObject, createPaypalClient, disputedPayment, disputeOf, isError, lastSegment, link, list, moneyOf, nextPath, reversalOf, text, timeOf, wireTime, type Json } from './client.ts';
import { paypalMinor, paypalValue } from './currency.ts';
import { paypalLocale } from './locale.ts';
import type { CertTrust } from './signature.ts';
import { createPaypalProvider, PAYPAL_ADD_ON_KEY } from './transport.ts';
import {
  FAILED_PERIODS_ALLOWED,
  MAX_INTERVAL_COUNT,
  PAUSE_NOTE,
  PRODUCT_ID_PREFIX,
  RETRY_WINDOW_MS,
  SIGNUP_LIFETIME_MS,
  SUBSCRIPTION_EVENTS,
  SUBSCRIPTION_PATHS,
} from './wire.ts';

export interface PaypalSubscriptionsOptions {
  /** The clock (epoch ms). Defaults to the system clock. */
  now?: () => number;
  /** The roots a webhook certificate must chain to. Defaults to the system roots and the pinned intermediates. */
  trust?: CertTrust;
}

const UNITS: Readonly<Record<SubscriptionInterval, string>> = { day: 'DAY', week: 'WEEK', month: 'MONTH', year: 'YEAR' };
const INTERVALS: Readonly<Record<string, SubscriptionInterval>> = { DAY: 'day', WEEK: 'week', MONTH: 'month', YEAR: 'year' };
const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PAID = new Set(['COMPLETED', 'PARTIALLY_REFUNDED', 'REFUNDED']);
const PAID_WITH_PAYPAL: PaidWith = { method: 'paypal', label: 'PayPal', delayed: false };
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
/** Pages of a list one call reads (prices 20 a page, transactions as PayPal pages them). */
const PAGES_MAX = 50;

/** `at` moved by `times` intervals, on the calendar (a month from 31 January is 3 March, as `Date` counts). */
function shifted(at: number, interval: SubscriptionInterval, count: number, times = 1): number {
  const date = new Date(at);
  if (interval === 'day') date.setUTCDate(date.getUTCDate() + count * times);
  else if (interval === 'week') date.setUTCDate(date.getUTCDate() + 7 * count * times);
  else if (interval === 'month') date.setUTCMonth(date.getUTCMonth() + count * times);
  else date.setUTCFullYear(date.getUTCFullYear() + count * times);
  return date.getTime();
}

function base32(bytes: Uint8Array, length: number): string {
  let out = '';
  let bits = 0;
  let value = 0;
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5 && out.length < length) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  return out;
}

/** The terms a price is found by, in its description: the same terms, the same price. */
function termsTag(parts: readonly unknown[]): string {
  return `adm:${createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 32)}`;
}

/** The one regular cycle of a price, as PayPal writes it, or null. */
function regularOf(price: Json | null): Json | null {
  return list(price?.['billing_cycles']).find((one) => text(one['tenure_type']) === 'REGULAR') ?? null;
}

function intervalOf(cycle: Json | null): { interval: SubscriptionInterval; count: number } | null {
  const frequency = asObject(cycle?.['frequency']);
  const interval = INTERVALS[text(frequency?.['interval_unit']) ?? ''];
  const count = frequency?.['interval_count'];
  return interval === undefined ? null : { interval, count: typeof count === 'number' && Number.isInteger(count) && count > 0 ? count : 1 };
}

function cycleMoney(cycle: Json | null): { amount: string | null; currency: string | null } {
  return moneyOf(asObject(asObject(cycle?.['pricing_scheme'])?.['fixed_price']));
}

/** The minor units of an amount PayPal sent, as a bigint, or null. */
function minorOf(amount: string | null, currency: string): bigint | null {
  if (amount === null) return null;
  const minor = paypalMinor(amount, currency);
  return isError(minor) ? null : BigInt(minor.minor);
}

interface Charge {
  id: string;
  status: string;
  amount: string;
  currency: string;
  time: number;
}

/** Builds the memberships half for one operation. */
export function createPaypalSubscriptions(context: PaymentProviderContext, options: PaypalSubscriptionsOptions = {}): SubscriptionProvider {
  const now = options.now ?? (() => Date.now());
  const client = createPaypalClient(context, { now, ...(options.trust === undefined ? {} : { trust: options.trust }) });
  const { live, hosts, request } = client;

  /** PayPal answers a ref it could never have made with a 400 (INVALID_PARAMETER_SYNTAX), not a 404: both are unknown here. */
  function unknownRef<T>(answer: T | ProviderError): T | ProviderError {
    if (isError(answer) && answer.code === 'INVALID_REQUEST' && /INVALID_PARAMETER_SYNTAX|INVALID_RESOURCE_ID/.test(answer.providerMessage)) {
      return providerError('NOT_FOUND', answer.providerMessage);
    }
    return answer;
  }

  /** A subscription, with the price it runs on as it stands (an override of a joining fee included). */
  async function readSubscription(ref: string): Promise<Json | ProviderError> {
    const body = unknownRef(await request('GET', `${SUBSCRIPTION_PATHS.subscription(ref)}?fields=plan`));
    if (isError(body)) return body;
    if ('empty' in body) return providerError('UNAVAILABLE', 'PayPal sent an empty subscription.');
    return body;
  }

  async function readPrice(ref: string): Promise<Json | ProviderError> {
    const body = unknownRef(await request('GET', SUBSCRIPTION_PATHS.price(ref)));
    if (isError(body)) return body;
    if ('empty' in body) return providerError('UNAVAILABLE', 'PayPal sent an empty price.');
    return body;
  }

  function checkoutPage(href: string | null): string | ProviderError {
    if (href === null) return providerError('UNAVAILABLE', 'PayPal sent no page to send the member to.');
    let host = '';
    try {
      host = new URL(href).hostname;
    } catch {
      host = '';
    }
    return host === hosts.checkout ? href : providerError('UNAVAILABLE', `PayPal sent a page outside ${hosts.checkout}.`);
  }

  // ─── Reading a subscription ───────────────────────────────────────────────

  function stateOf(subscription: Json): SubscriptionState | ProviderError {
    const ref = text(subscription['id']);
    const priceRef = text(subscription['plan_id']);
    if (ref === null || priceRef === null) return providerError('UNAVAILABLE', 'PayPal sent a subscription with no id.');
    const price = asObject(subscription['plan']);
    const cycles = list(price?.['billing_cycles']);
    const regular = regularOf(price);
    const every = intervalOf(regular);
    const money = cycleMoney(regular);
    if (money.currency === null || every === null) return providerError('UNAVAILABLE', 'PayPal sent a subscription whose price Adminium cannot read.');
    const quantityText = text(subscription['quantity']) ?? '1';
    const whole = /^\d+$/.test(quantityText);
    const quantity = whole ? Math.min(Number(quantityText), 1_000_000) : 0;
    const membershipId = text(subscription['custom_id']);
    const info = asObject(subscription['billing_info']);
    const lastPaid = timeOf(asObject(info?.['last_payment'])?.['time']);
    const lastFailed = timeOf(asObject(info?.['last_failed_payment'])?.['time']);
    const failedCount = typeof info?.['failed_payments_count'] === 'number' ? Math.max(0, Math.min(1000, info['failed_payments_count'] as number)) : 0;
    const completed = list(info?.['cycle_executions']).reduce((sum, one) => sum + (typeof one['cycles_completed'] === 'number' ? (one['cycles_completed'] as number) : 0), 0);
    const next = timeOf(info?.['next_billing_time']);
    const start = timeOf(subscription['start_time']);
    // PayPal counts failures in a row; one in the same second as the last payment is the later news only while counted.
    const failing = lastFailed !== null && (lastPaid === null || lastFailed > lastPaid || (lastFailed === lastPaid && failedCount > 0));
    let status: SubscriptionStatus;
    let pausedBy: SubscriptionState['pausedBy'] = null;
    let firstChargeAt: number | null = null;
    switch (text(subscription['status'])) {
      case 'APPROVAL_PENDING':
      case 'APPROVED':
        status = 'pending';
        break;
      case 'ACTIVE':
        if (completed === 0 && lastPaid === null && start !== null && start > now()) {
          status = 'delayed';
          firstChargeAt = start;
        } else status = failing ? 'past_due' : 'active';
        break;
      case 'SUSPENDED':
        // Adminium's own pause carries its note; PayPal suspends after the failed periods the price allows.
        if (text(subscription['status_change_note']) !== PAUSE_NOTE && failing && failedCount >= FAILED_PERIODS_ALLOWED) status = 'lapsed';
        else {
          status = 'paused';
          pausedBy = 'request';
        }
        break;
      case 'CANCELLED':
      case 'EXPIRED':
        status = 'ended';
        break;
      default:
        return providerError('UNAVAILABLE', 'PayPal sent a subscription status Adminium does not know.');
    }
    const ended = status === 'ended' ? (timeOf(subscription['status_update_time']) ?? timeOf(subscription['update_time']) ?? now()) : null;
    // The paid period runs to the next charge; a suspended one may not say, so it is counted from the start.
    let periodEnd = status === 'pending' || status === 'delayed' ? null : next;
    if (periodEnd === null && start !== null && completed > 0 && status !== 'ended') periodEnd = shifted(start, every.interval, every.count, completed);
    const periodStart = periodEnd === null ? null : shifted(periodEnd, every.interval, -every.count);
    return {
      ok: true,
      subscriptionRef: ref,
      status,
      membershipId,
      customerRef: null,
      priceRef,
      quantity,
      unitAmount: money.amount,
      currency: money.currency,
      currentPeriodStart: periodStart,
      currentPeriodEnd: periodEnd,
      firstChargeAt,
      cancelAtPeriodEnd: false,
      cancelAt: null,
      pausedBy,
      failedAttempts: failedCount,
      // PayPal has no coupons: a price with a trial cycle, taxes or shipping is not one Adminium made.
      discounted: false,
      foreign: cycles.length !== 1 || regular === null || !whole || membershipId === null || asObject(price?.['taxes']) !== null || asObject(subscription['shipping_amount']) !== null,
      delayedMethod: false,
      pendingChange: null,
      endedAt: ended,
      livemode: live,
    };
  }

  function signupOf(subscription: Json): SignupState | ProviderError {
    const ref = text(subscription['id']);
    if (ref === null) return providerError('UNAVAILABLE', 'PayPal sent a subscription with no id.');
    const created = timeOf(subscription['create_time']);
    let status: SignupState['status'];
    switch (text(subscription['status'])) {
      case 'APPROVAL_PENDING':
      case 'APPROVED':
        status = created !== null && now() > created + SIGNUP_LIFETIME_MS ? 'expired' : 'open';
        break;
      case 'ACTIVE':
      case 'SUSPENDED':
        status = 'completed';
        break;
      default:
        // Ended: approved once if PayPal ever kept its charges (`billing_info`), else never.
        status = asObject(subscription['billing_info']) === null ? 'expired' : 'completed';
    }
    return {
      ok: true,
      signupRef: ref,
      status,
      membershipId: text(subscription['custom_id']),
      subscriptionRef: status === 'completed' ? ref : null,
      customerRef: null,
      livemode: live,
    };
  }

  /** The subscription as it stands, refused for a call that would change it once it ended or before it was approved. */
  async function changeable(ref: string): Promise<{ subscription: Json; state: SubscriptionState } | ProviderError> {
    const subscription = await readSubscription(ref);
    if (isError(subscription)) return subscription;
    const state = stateOf(subscription);
    if (isError(state)) return state;
    if (state.status === 'ended') return providerError('SUBSCRIPTION_ENDED', 'The subscription has ended at PayPal.');
    if (state.status === 'pending') return providerError('INVALID_REQUEST', 'The member has not approved this subscription at PayPal yet.');
    return { subscription, state };
  }

  async function reread(ref: string): Promise<SubscriptionState | ProviderError> {
    const subscription = await readSubscription(ref);
    return isError(subscription) ? subscription : stateOf(subscription);
  }

  // ─── Charges ──────────────────────────────────────────────────────────────

  async function chargesOf(ref: string, from: number): Promise<Charge[] | ProviderError> {
    const charges: Charge[] = [];
    const path = SUBSCRIPTION_PATHS.transactions(ref);
    let next: string | null = `${path}?${new URLSearchParams({ start_time: wireTime(from), end_time: wireTime(now()) }).toString()}`;
    for (let page = 0; next !== null && page < PAGES_MAX; page += 1) {
      const body = unknownRef(await request('GET', next));
      if (isError(body)) return body;
      if ('empty' in body) break;
      for (const one of list(body['transactions'])) {
        const id = text(one['id']);
        const money = moneyOf(asObject(one['amount_with_breakdown'])?.['gross_amount']);
        const time = timeOf(one['time']);
        if (id === null || money.amount === null || money.currency === null || time === null) continue;
        charges.push({ id, status: text(one['status']) ?? 'FAILED', amount: money.amount, currency: money.currency, time });
      }
      next = nextPath(link(body, 'next'), path);
    }
    return charges.sort((a, b) => a.time - b.time || (a.id < b.id ? -1 : 1));
  }

  /**
   * The periods of a subscription, from its charges. PayPal lists charges, not periods: a period is the first
   * attempt at it and the retries that follow within PayPal's retry window, until one is paid. Its ref is its first
   * attempt's id, so it stays the same as retries come in. A joining fee charged on its own is a `fee`.
   */
  function periodsOf(subscription: Json, charges: readonly Charge[]): SubscriptionPeriod[] {
    const ref = text(subscription['id']) ?? '';
    const price = asObject(subscription['plan']);
    const regular = regularOf(price);
    const every = intervalOf(regular) ?? { interval: 'month' as const, count: 1 };
    const unit = cycleMoney(regular);
    const currency = unit.currency ?? charges[0]?.currency ?? 'USD';
    const quantity = BigInt(/^\d+$/.test(text(subscription['quantity']) ?? '1') ? (text(subscription['quantity']) ?? '1') : '1');
    const unitMinor = minorOf(unit.amount, currency);
    const regularMinor = unitMinor === null ? null : unitMinor * quantity;
    const fee = moneyOf(asObject(asObject(price?.['payment_preferences'])?.['setup_fee']));
    const feeMinor = minorOf(fee.amount, currency);
    const start = timeOf(subscription['start_time']);
    const info = asObject(subscription['billing_info']);
    const next = timeOf(info?.['next_billing_time']);
    const span = shifted(0, every.interval, every.count) || DAY_MS;
    const window = Math.min(RETRY_WINDOW_MS, Math.floor(span * 0.9));
    const out: SubscriptionPeriod[] = [];
    const groups: Charge[][] = [];
    let feeSeen = false;
    for (const charge of charges) {
      const minor = minorOf(charge.amount, currency);
      const beforeStart = start !== null && charge.time < start - 12 * HOUR_MS;
      const feeShaped = feeMinor !== null && feeMinor > 0n && minor === feeMinor && (minor !== regularMinor || beforeStart);
      if (!feeSeen && feeShaped && groups.every((group) => !group.some((one) => PAID.has(one.status)))) {
        feeSeen = PAID.has(charge.status);
        out.push({
          periodRef: charge.id,
          kind: 'fee',
          state: PAID.has(charge.status) ? 'paid' : charge.status === 'PENDING' ? 'processing' : 'failed',
          amount: charge.amount,
          currency: charge.currency,
          joiningFee: charge.amount,
          start: charge.time,
          end: charge.time,
          chargeRef: PAID.has(charge.status) || charge.status === 'PENDING' ? charge.id : null,
          paidWith: PAID.has(charge.status) ? PAID_WITH_PAYPAL : null,
          paidAt: PAID.has(charge.status) ? charge.time : null,
          failureMessage: PAID.has(charge.status) || charge.status === 'PENDING' ? null : 'PayPal could not take the joining fee.',
        });
        continue;
      }
      const open = groups.at(-1);
      if (open !== undefined && !open.some((one) => PAID.has(one.status)) && charge.time - open[0]!.time <= window) open.push(charge);
      else groups.push([charge]);
    }
    groups.forEach((group, index) => {
      const first = group[0]!;
      const paid = group.find((one) => PAID.has(one.status)) ?? null;
      const held = group.find((one) => one.status === 'PENDING') ?? null;
      const charge = paid ?? held ?? group.at(-1)!;
      const state = paid !== null ? 'paid' : held !== null ? 'processing' : 'failed';
      const latest = index === groups.length - 1;
      const end = latest && next !== null && next > first.time ? next : shifted(first.time, every.interval, every.count);
      const minor = minorOf(charge.amount, currency);
      const withFee = feeMinor !== null && feeMinor > 0n && regularMinor !== null && minor === regularMinor + feeMinor;
      out.push({
        periodRef: first.id,
        kind: 'period',
        state,
        amount: charge.amount,
        currency: charge.currency,
        joiningFee: withFee ? fee.amount : null,
        start: first.time,
        end,
        chargeRef: paid?.id ?? held?.id ?? null,
        paidWith: state === 'failed' ? null : { ...PAID_WITH_PAYPAL, delayed: state === 'processing' },
        paidAt: paid?.time ?? null,
        failureMessage: state === 'failed' ? 'PayPal could not take the payment for this period.' : null,
      });
    });
    // A failed attempt PayPal reports on the subscription but not (yet) in its charges: one failed period, named by its time.
    const failed = asObject(info?.['last_failed_payment']);
    const failedAt = timeOf(failed?.['time']);
    const lastCharge = charges.at(-1)?.time ?? 0;
    if (failedAt !== null && failedAt > lastCharge + HOUR_MS && !charges.some((one) => Math.abs(one.time - failedAt) <= HOUR_MS)) {
      const money = moneyOf(failed?.['amount']);
      const amount = money.amount ?? unit.amount;
      if (amount !== null && compareAmounts(amount, '0') === 1) {
        out.push({
          periodRef: `${ref}:${Math.floor(failedAt / 1000)}`,
          kind: 'period',
          state: 'failed',
          amount,
          currency: money.currency ?? currency,
          joiningFee: null,
          start: failedAt,
          end: shifted(failedAt, every.interval, every.count),
          chargeRef: null,
          paidWith: null,
          paidAt: null,
          failureMessage: 'PayPal could not take the payment for this period.',
        });
      }
    }
    return out.filter((one) => compareAmounts(one.amount, '0') === 1);
  }

  // ─── Events ───────────────────────────────────────────────────────────────

  function eventOf(event: Json): SubscriptionEvent | ProviderError {
    const eventId = text(event['id']);
    const type = text(event['event_type']);
    const at = timeOf(event['create_time']);
    if (eventId === null || type === null || at === null) return providerError('INVALID_REQUEST', 'The event is missing its id, type or time.');
    const resource = asObject(event['resource']) ?? {};
    let kind: SubscriptionEventKind = 'other';
    let subscriptionRef: string | null = null;
    let membershipId: string | null = null;
    let chargeRef: string | null = null;
    let refundRef: string | null = null;
    let declined = false;
    let dispute: PaymentDispute | undefined;
    if (type.startsWith('BILLING.SUBSCRIPTION.')) {
      subscriptionRef = text(resource['id']);
      membershipId = text(resource['custom_id']);
      if (type === 'BILLING.SUBSCRIPTION.CREATED' || type === 'BILLING.SUBSCRIPTION.ACTIVATED') kind = 'signup';
      else if (type === 'BILLING.SUBSCRIPTION.UPDATED') kind = 'change';
      else if (type === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED') {
        kind = 'period';
        // Refused before any period was paid: a card that never worked, counted toward the card-testing breakers.
        const info = asObject(resource['billing_info']);
        declined = asObject(info?.['last_payment']) === null && list(info?.['cycle_executions']).every((one) => !(typeof one['cycles_completed'] === 'number' && (one['cycles_completed'] as number) > 0));
      } else kind = 'subscription';
    } else if (type === 'PAYMENT.SALE.REFUNDED') {
      // The payment half settles a refund by its sale, as it does a capture's.
      kind = 'refund';
      refundRef = text(resource['id']);
      chargeRef = text(resource['sale_id']) ?? lastSegment(link(resource, 'up'));
    } else if (type === 'PAYMENT.SALE.REVERSED') {
      kind = 'dispute';
      const reversal = reversalOf(resource, at);
      chargeRef = reversal.paymentRef;
      dispute = reversal.dispute;
    } else if (type.startsWith('PAYMENT.SALE.')) {
      kind = 'period';
      chargeRef = text(resource['id']);
      subscriptionRef = text(resource['billing_agreement_id']);
      membershipId = text(resource['custom']) ?? text(resource['custom_id']);
    } else if (type.startsWith('CUSTOMER.DISPUTE.')) {
      kind = 'dispute';
      chargeRef = disputedPayment(resource);
      dispute = disputeOf(type, resource);
    }
    const clip = (value: string | null) => (value === null ? null : value.slice(0, 255));
    return {
      ok: true,
      eventId: eventId.slice(0, 255),
      type: type.slice(0, 120),
      kind,
      // The sign-up and the subscription are the same PayPal object.
      signupRef: clip(subscriptionRef),
      subscriptionRef: clip(subscriptionRef),
      membershipId: clip(membershipId),
      periodRef: null,
      chargeRef: clip(chargeRef),
      refundRef: clip(refundRef),
      declined,
      ...(dispute === undefined ? {} : { dispute }),
      // A PayPal event carries no mode: the endpoint and the webhook id it was signed for are this mode's.
      livemode: live,
      occurredAt: at,
    };
  }

  // ─── Prices ───────────────────────────────────────────────────────────────

  /** The product a product key names, made the first time. */
  async function catalogEntry(productKey: string): Promise<string | ProviderError> {
    const id = `${PRODUCT_ID_PREFIX}${base32(createHash('sha256').update(productKey).digest(), 22 - PRODUCT_ID_PREFIX.length)}`;
    const known = await request('GET', SUBSCRIPTION_PATHS.product(id));
    if (!isError(known)) return id;
    if (known.code !== 'NOT_FOUND') return known;
    const made = await request('POST', SUBSCRIPTION_PATHS.products, { id, name: 'Membership', type: 'SERVICE' }, `product-${id}`);
    // Made a moment ago by another call: PayPal refuses the same id twice.
    if (isError(made) && !/DUPLICATE_RESOURCE_IDENTIFIER/.test(made.providerMessage)) return made;
    return id;
  }

  async function priceWithTag(productRef: string, tag: string): Promise<Json | null | ProviderError> {
    for (let page = 1; page <= PAGES_MAX; page += 1) {
      const query = new URLSearchParams({ product_id: productRef, page_size: '20', page: String(page), total_required: 'true' });
      const body = await request('GET', `${SUBSCRIPTION_PATHS.prices}?${query.toString()}`);
      if (isError(body)) return body;
      if ('empty' in body) return null;
      const found = list(body['plans']).find((one) => text(one['description']) === tag && text(one['status']) === 'ACTIVE');
      if (found !== undefined) return found;
      const pages = typeof body['total_pages'] === 'number' ? (body['total_pages'] as number) : page;
      if (page >= pages) return null;
    }
    return null;
  }

  // ─── The half ─────────────────────────────────────────────────────────────

  const provider: SubscriptionProvider = {
    key: PAYPAL_ADD_ON_KEY,
    mode: context.mode,
    /** PayPal changes what a member pays from the next period only. */
    changesAtOnce: false,

    /** The payment half's check, then a read of the subscription prices: an app without Subscriptions cannot list them. */
    async checkCredentials(): Promise<CredentialCheck | ProviderError> {
      const payments = await createPaypalProvider(context, { now, ...(options.trust === undefined ? {} : { trust: options.trust }) }).checkCredentials();
      if (isError(payments)) return payments;
      const reachable = await request('GET', `${SUBSCRIPTION_PATHS.prices}?page_size=1`);
      if (isError(reachable)) return reachable.code === 'PERMISSION_MISSING' ? { ...payments, missing: [...payments.missing, 'Subscriptions'] } : reachable;
      return payments;
    },

    /** PayPal keeps no customers of a shop: the member signs in to PayPal on its page. */
    async ensureCustomer(_input: CustomerInput): Promise<CustomerEnsured | ProviderError> {
      return { ok: true, customerRef: null, livemode: live };
    },

    async ensurePrice(input: PriceInput): Promise<PriceEnsured | ProviderError> {
      const money = paypalValue(input.amount, input.currency);
      if (isError(money)) return money;
      if (compareAmounts(money.value, '0') !== 1) return providerError('INVALID_REQUEST', 'A membership costs more than nothing.');
      const largest = MAX_INTERVAL_COUNT[input.interval];
      if (!Number.isInteger(input.intervalCount) || input.intervalCount < 1 || input.intervalCount > largest) {
        return providerError('INVALID_REQUEST', `PayPal charges every 1 to ${largest} ${input.interval}${largest === 1 ? '' : 's'}.`);
      }
      if (input.maxCycles !== null && (!Number.isInteger(input.maxCycles) || input.maxCycles < 1 || input.maxCycles > 999)) {
        return providerError('INVALID_REQUEST', 'PayPal ends a subscription after 1 to 999 periods.');
      }
      const productRef = await catalogEntry(input.productKey);
      if (isError(productRef)) return productRef;
      const minor = paypalMinor(money.value, money.currency);
      if (isError(minor)) return minor;
      const tag = termsTag([productRef, input.planKey, minor.minor, money.currency, input.interval, input.intervalCount, input.maxCycles]);
      const name = input.name.trim().slice(0, 127) || 'Membership';
      const found = await priceWithTag(productRef, tag);
      if (isError(found)) return found;
      let priceRef = text(found?.['id']);
      if (found !== null && priceRef !== null && text(found['name']) !== name) {
        // The name is the one thing a price may change: PayPal shows it on its page.
        const renamed = await request('PATCH', SUBSCRIPTION_PATHS.price(priceRef), [{ op: 'replace', path: '/name', value: name }]);
        if (isError(renamed)) return renamed;
      }
      if (priceRef === null) {
        const made = await request(
          'POST',
          SUBSCRIPTION_PATHS.prices,
          {
            product_id: productRef,
            name,
            description: tag,
            status: 'ACTIVE',
            quantity_supported: true,
            billing_cycles: [
              {
                frequency: { interval_unit: UNITS[input.interval], interval_count: input.intervalCount },
                tenure_type: 'REGULAR',
                sequence: 1,
                total_cycles: input.maxCycles ?? 0,
                pricing_scheme: { fixed_price: { value: money.value, currency_code: money.currency } },
              },
            ],
            payment_preferences: { auto_bill_outstanding: false, setup_fee_failure_action: 'CANCEL', payment_failure_threshold: FAILED_PERIODS_ALLOWED },
          },
          input.idempotencyKey,
        );
        if (isError(made)) return made;
        if ('empty' in made || text(made['id']) === null) return providerError('UNAVAILABLE', 'PayPal made the price but sent nothing back.');
        // A request id PayPal still holds answers the price it made for it, which must be for these terms.
        if (text(made['description']) !== tag) return providerError('INVALID_REQUEST', 'This idempotency key made a price for other terms.');
        priceRef = text(made['id'])!;
      }
      return { ok: true, productRef, priceRef, cyclesEnforced: true, livemode: live };
    },

    async startSignup(input: SignupInput): Promise<SignupStarted | ProviderError> {
      if (input.firstChargeAt !== null && input.firstChargeAt < now() + FIRST_CHARGE_MIN_LEAD_MS) {
        return providerError('TOO_SOON', 'A first charge is set at least two days ahead.');
      }
      if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 10_000) return providerError('INVALID_REQUEST', 'A membership is for 1 to 10,000 places.');
      const price = await readPrice(input.priceRef);
      if (isError(price)) return price;
      const currency = cycleMoney(regularOf(price)).currency;
      if (currency === null) return providerError('UNAVAILABLE', 'PayPal sent a price Adminium cannot read.');
      const fee = input.joiningFee === null ? null : paypalValue(input.joiningFee, currency);
      if (isError(fee)) return fee;
      const feeAmount = fee === null || compareAmounts(fee.value, '0') !== 1 ? null : fee.value;

      // PayPal makes a new subscription on every create: the one asked for before is answered again while it is open.
      if (input.knownRef !== undefined && input.knownRef !== null) {
        const known = await readSubscription(input.knownRef);
        if (!isError(known)) {
          const state = signupOf(known);
          const start = timeOf(known['start_time']);
          const created = timeOf(known['create_time']);
          const knownFee = moneyOf(asObject(asObject(asObject(known['plan'])?.['payment_preferences'])?.['setup_fee'])).amount;
          const sameFee = feeAmount === null ? knownFee === null || compareAmounts(knownFee, '0') !== 1 : knownFee !== null && sameAmount(knownFee, feeAmount);
          const sameStart = input.firstChargeAt === null ? start === null || created === null || Math.abs(start - created) < 5 * 60 * 1000 : start !== null && Math.abs(start - input.firstChargeAt) < 1000;
          if (
            !isError(state) &&
            state.status === 'open' &&
            state.membershipId === input.membershipId &&
            text(known['plan_id']) === input.priceRef &&
            text(known['quantity']) === String(input.quantity) &&
            sameFee &&
            sameStart
          ) {
            const url = checkoutPage(link(known, 'approve'));
            if (isError(url)) return url;
            return { ok: true, signupRef: state.signupRef, url, expiresAt: (created ?? now()) + SIGNUP_LIFETIME_MS };
          }
        } else if (known.code !== 'NOT_FOUND') return known;
      }

      const locale = paypalLocale(input.locale);
      const made = await request(
        'POST',
        SUBSCRIPTION_PATHS.subscriptions,
        {
          plan_id: input.priceRef,
          quantity: String(input.quantity),
          custom_id: input.membershipId.slice(0, 127),
          subscriber: { email_address: input.customerEmail },
          ...(input.firstChargeAt === null ? {} : { start_time: wireTime(input.firstChargeAt) }),
          ...(feeAmount === null ? {} : { plan: { payment_preferences: { setup_fee: { value: feeAmount, currency_code: currency } } } }),
          application_context: {
            ...(locale === null ? {} : { locale }),
            shipping_preference: 'NO_SHIPPING',
            user_action: 'SUBSCRIBE_NOW',
            return_url: input.successUrl,
            cancel_url: input.cancelUrl,
          },
        },
        input.idempotencyKey,
      );
      if (isError(made)) return made;
      if ('empty' in made) return providerError('UNAVAILABLE', 'PayPal made the subscription but sent nothing back.');
      const signupRef = text(made['id']);
      if (signupRef === null) return providerError('UNAVAILABLE', 'PayPal made the subscription but sent no id.');
      const url = checkoutPage(link(made, 'approve'));
      if (isError(url)) return url;
      return { ok: true, signupRef, url, expiresAt: (timeOf(made['create_time']) ?? now()) + SIGNUP_LIFETIME_MS };
    },

    async signupStatus(signupRef: string): Promise<SignupState | ProviderError> {
      const subscription = await readSubscription(signupRef);
      return isError(subscription) ? subscription : signupOf(subscription);
    },

    /** PayPal refuses every call but a read on a subscription nobody approved: the page lapses instead. */
    async endSignup(signupRef: string): Promise<SignupState | ProviderError> {
      const state = await provider.signupStatus(signupRef);
      if (isError(state) || state.status === 'expired') return state;
      if (state.status === 'completed') return providerError('ALREADY_COMPLETED', 'The member finished signing up before the sign-up could be ended.');
      return providerError('NOT_SUPPORTED', 'PayPal cannot end a subscription nobody has approved; Adminium stops waiting for it after a day.');
    },

    async status(subscriptionRef: string): Promise<SubscriptionState | ProviderError> {
      return reread(subscriptionRef);
    },

    async periods(subscriptionRef: string, query: PeriodsQuery): Promise<SubscriptionPeriods | ProviderError> {
      const subscription = await readSubscription(subscriptionRef);
      if (isError(subscription)) return subscription;
      const status = text(subscription['status']);
      if (status === 'APPROVAL_PENDING' || status === 'APPROVED') return { ok: true, periods: [], cursor: null, more: false, livemode: live };
      const from = (timeOf(subscription['create_time']) ?? timeOf(subscription['start_time']) ?? now()) - DAY_MS;
      const charges = await chargesOf(subscriptionRef, from);
      if (isError(charges)) return charges;
      const since = query.since;
      const periods = periodsOf(subscription, charges).filter((one) => since === null || Math.max(one.start, one.paidAt ?? 0) >= since);
      return { ok: true, periods, cursor: null, more: false, livemode: live };
    },

    async cancel(subscriptionRef: string, input: CancelInput): Promise<SubscriptionState | ProviderError> {
      if (input.at !== 'now') return providerError('NOT_SUPPORTED', 'PayPal ends a subscription at once only, never at a later date.');
      const current = await changeable(subscriptionRef);
      if (isError(current)) return current;
      const done = await request('POST', SUBSCRIPTION_PATHS.action(subscriptionRef, 'cancel'), { reason: 'Ended from Adminium.' });
      if (isError(done)) return done;
      return reread(subscriptionRef);
    },

    async undoCancel(_subscriptionRef: string): Promise<SubscriptionState | ProviderError> {
      return providerError('NOT_SUPPORTED', 'PayPal cannot take back an ended subscription.');
    },

    async pause(subscriptionRef: string): Promise<SubscriptionState | ProviderError> {
      const current = await changeable(subscriptionRef);
      if (isError(current)) return current;
      if (text(current.subscription['status']) === 'SUSPENDED') return current.state;
      const done = await request('POST', SUBSCRIPTION_PATHS.action(subscriptionRef, 'suspend'), { reason: PAUSE_NOTE });
      if (isError(done)) return done;
      return reread(subscriptionRef);
    },

    async resume(subscriptionRef: string, input: ResumeInput): Promise<SubscriptionState | ProviderError> {
      if ((input.at ?? 'now') === 'now') return providerError('NOT_SUPPORTED', 'PayPal resumes a pause that has begun by a new sign-up, not by charging the old one.');
      const current = await changeable(subscriptionRef);
      if (isError(current)) return current;
      if (current.state.status !== 'paused') {
        return current.state.status === 'lapsed' ? providerError('INVALID_REQUEST', 'PayPal suspended this subscription after failed charges; the member signs up again.') : current.state;
      }
      if (current.state.currentPeriodEnd === null || current.state.currentPeriodEnd <= now()) {
        return providerError('INVALID_REQUEST', 'The paid period has ended; the member signs up again.');
      }
      const done = await request('POST', SUBSCRIPTION_PATHS.action(subscriptionRef, 'activate'), { reason: 'Pause taken back at the member request (Adminium).' });
      if (isError(done)) return done;
      return reread(subscriptionRef);
    },

    async changePrice(subscriptionRef: string, input: ChangeInput): Promise<ChangeMade | ProviderError> {
      if (input.when === 'now') return providerError('NOT_SUPPORTED', 'PayPal changes what a member pays from the next period only.');
      if (!Number.isInteger(input.quantity) || input.quantity < 1 || input.quantity > 10_000) return providerError('INVALID_REQUEST', 'A membership is for 1 to 10,000 places.');
      const current = await changeable(subscriptionRef);
      if (isError(current)) return current;
      const target = await readPrice(input.priceRef);
      if (isError(target)) return target;
      if (cycleMoney(regularOf(target)).currency !== current.state.currency) return providerError('INVALID_REQUEST', 'A change keeps the currency the member pays in.');
      const revised = await request(
        'POST',
        SUBSCRIPTION_PATHS.action(subscriptionRef, 'revise'),
        {
          plan_id: input.priceRef,
          quantity: String(input.quantity),
          application_context: { shipping_preference: 'NO_SHIPPING', return_url: input.returnUrl, cancel_url: input.returnUrl },
        },
        input.idempotencyKey,
      );
      if (isError(revised)) return revised;
      const subscription = await reread(subscriptionRef);
      if (isError(subscription)) return subscription;
      const approve = 'empty' in revised ? null : link(revised, 'approve');
      if (approve === null) return { ok: true, subscription, approveUrl: null, differenceRef: null };
      const url = checkoutPage(approve);
      if (isError(url)) return url;
      // The member approves on PayPal; until then PayPal keeps the old price and says nothing of the new one.
      return {
        ok: true,
        subscription: { ...subscription, pendingChange: { priceRef: input.priceRef, quantity: input.quantity, waitsFor: 'approval', expiresAt: null } },
        approveUrl: url,
        differenceRef: null,
      };
    },

    async previewChange(_subscriptionRef: string, _input: { priceRef: string; quantity: number }): Promise<ChangePreview | ProviderError> {
      return providerError('NOT_SUPPORTED', 'PayPal charges nothing at once for a change.');
    },

    async refund(input: RefundInput): Promise<RefundState | ProviderError> {
      return client.refundMoney(input, 'sale');
    },

    async refundStatus(refundRef: string): Promise<RefundState | ProviderError> {
      return client.readRefund(refundRef, 'sale');
    },

    /** No card page of its own: the member changes how they pay in their PayPal account. */
    async ensurePortal(_input: PortalInput): Promise<PortalEnsured | ProviderError> {
      return { ok: true, configurationRef: null, defaultWarnings: [] };
    },

    async manageLink(_customerRef: string, _input: ManageLinkInput): Promise<ManageLink | ProviderError> {
      return { ok: true, url: null };
    },

    async readEvent(delivery: WebhookDelivery): Promise<SubscriptionEvent | ProviderError> {
      const event = await client.verified(delivery);
      return isError(event) ? event : eventOf(event);
    },

    /** Its own event types newer than the cursor (`createPaypalClient` says how PayPal lists them). */
    async listMissedEvents(cursor: string | null): Promise<SubscriptionMissedEvents | ProviderError> {
      return client.missedEvents<SubscriptionEvent>(cursor, new Set<string>(SUBSCRIPTION_EVENTS), eventOf);
    },
  };
  return provider;
}

/** The server half's export: the factory the engine calls per operation. */
export const createSubscriptionProvider: CreateSubscriptionProvider = (context) => createPaypalSubscriptions(context);
