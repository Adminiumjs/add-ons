/**
 * ONE PAYMENT BY BANK DEBIT: `payment-provider@1` spoken to GoCardless.
 *
 * The engine calls `createPaymentProvider({ http, credentials, mode })` for
 * every operation. A debit is taken in two steps, as a card service's
 * authorise and capture are:
 *
 *   1. The payer sets up a mandate on the GoCardless page (a billing request).
 *      Nothing is taken by that.
 *   2. `complete`, which only the engine calls and only while the record is
 *      still owed, asks for the one payment. One page makes one payment, ever:
 *      its key is the page's, and the mandate's payments are read first. A
 *      debit that failed is never asked for again behind the payer's back.
 *
 * The money is on its way for days (`processing`) and then there
 * (`succeeded`), so a pack bought this way is usable once it is paid. A bank
 * can still take it back afterwards. The contract has no "taken back", so it
 * is told as a dispute that was lost, which the engine records as money
 * returned (`news.ts`).
 */

import {
  providerError,
  type CheckoutCreated,
  type CheckoutInput,
  type CheckoutState,
  type CheckoutStatus,
  type CreatePaymentProvider,
  type CredentialCheck,
  type ExpireResult,
  type MethodList,
  type MinorAmount,
  type MissedEvents,
  type PaymentEvent,
  type PaymentProvider,
  type PaymentProviderContext,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type WebhookDelivery,
} from '@adminium/add-on-host/contracts';

import { createClient, isError, isRefusal, linkOf, metaOf, momentOf, noWayBack, text, type Json } from './client.ts';
import { decimalOf, fromMinor, readMinor, toCollect, toMinor } from './money.ts';
import { pageLanguage } from './locale.ts';
import { paymentNews, worstFirst } from './news.ts';
import { dayMs } from './terms.ts';
import { CHECKOUT_LIFETIME_MS, COLLECT_WITHIN_MS, META, METHOD, PATHS, SCHEMES } from './wire.ts';

/** The add-on's key, as its manifest says. */
export const GOCARDLESS_ADD_ON_KEY = 'payments-gocardless';

export interface GocardlessOptions {
  /** The clock (epoch ms). Defaults to the system clock. */
  now?: () => number;
}

/** What a page for one payment remembers: the amount is asked for only once the debit is set up. */
interface Asked {
  a: number;
  c: string;
  d: string;
}

function askedOf(request: Json): Asked | null {
  try {
    const body = JSON.parse(metaOf(request, META.notes) ?? '') as Partial<Asked>;
    return typeof body.a === 'number' && Number.isSafeInteger(body.a) && body.a > 0 && typeof body.c === 'string' && typeof body.d === 'string' ? { a: body.a, c: body.c, d: body.d } : null;
  } catch {
    return null;
  }
}

/** How a payment stands, in the contract's words. */
export function standingOf(payment: Json): CheckoutStatus {
  switch (text(payment['status'])) {
    case 'confirmed':
    case 'paid_out':
      return 'succeeded';
    case 'cancelled':
    case 'customer_approval_denied':
      return 'cancelled';
    case 'failed':
    case 'charged_back':
      return 'failed';
    default:
      return 'processing';
  }
}

export function createGocardlessProvider(context: PaymentProviderContext, options: GocardlessOptions = {}): PaymentProvider {
  const now = options.now ?? (() => Date.now());
  const client = createClient(context, { now });
  const { live, request } = client;

  const readRequest = (ref: string) => request('GET', PATHS.request(ref), 'billing_requests');
  const mandateOf = (body: Json): string | null => linkOf(body, 'mandate_request_mandate') ?? linkOf(body['mandate_request'] as Json | null, 'mandate');

  /** The one payment a page's mandate was used for, or null. */
  async function paymentOf(ref: string, mandate: string): Promise<Json | null | ProviderError> {
    let rows = await client.all(PATHS.payments, 'payments', { mandate }, 1);
    if (!isError(rows) && rows.length === 0) {
      // GoCardless may have replaced the mandate, and listed its payment with the new one: it is still the same payer's.
      const found = await client.call('GET', PATHS.mandate(mandate), 'mandates');
      if (isRefusal(found)) return found.error;
      const customer = linkOf(found, 'customer');
      if (customer !== null) rows = await client.all(PATHS.payments, 'payments', { customer }, 1);
    }
    if (isError(rows)) return rows;
    return rows.find((one) => metaOf(one, META.price) === ref) ?? null;
  }

  function stateOf(body: Json, payment: Json | null): CheckoutState | ProviderError {
    const ref = text(body['id']);
    if (ref === null) return providerError('UNAVAILABLE', 'GoCardless sent a page with no id.');
    const created = momentOf(body['created_at']) ?? now();
    const requested = text(body['status']);
    let status: CheckoutStatus;
    if (payment !== null) status = standingOf(payment);
    else if (requested === 'cancelled') status = 'expired';
    else if (requested === 'fulfilled') status = now() > created + COLLECT_WITHIN_MS ? 'expired' : 'pending';
    else status = now() > created + CHECKOUT_LIFETIME_MS ? 'expired' : 'pending';
    const moved = payment !== null && (status === 'processing' || status === 'succeeded');
    const minor = moved ? readMinor(payment['amount']) : null;
    const currency = moved ? (text(payment['currency'])?.toUpperCase() ?? null) : null;
    const known = minor !== null && currency !== null;
    if (moved && !known) return providerError('UNAVAILABLE', 'GoCardless sent a payment Adminium cannot read.');
    return {
      ok: true,
      ref,
      status,
      attemptId: metaOf(body, META.owner),
      amount: known ? decimalOf(minor) : null,
      currency: known ? currency : null,
      livemode: live,
      paymentRef: payment === null || status === 'cancelled' ? null : text(payment['id']),
      paidWith: moved ? { method: METHOD, label: SCHEMES[currency ?? '']?.label ?? 'Direct Debit', delayed: true } : null,
      // The day it was taken from the payer's account: GoCardless keeps no moment for it.
      settledAt: status === 'succeeded' ? Math.min(dayMs(payment?.['charge_date']) ?? now(), now()) : null,
      failureMessage: status === 'failed' ? 'The payer’s bank did not pay this debit.' : null,
    };
  }

  async function read(ref: string): Promise<{ body: Json; mandate: string | null; payment: Json | null; state: CheckoutState } | ProviderError> {
    const body = await readRequest(ref);
    if (isError(body)) return body;
    const mandate = mandateOf(body);
    const payment = mandate === null ? null : await paymentOf(ref, mandate);
    if (isError(payment)) return payment;
    const state = stateOf(body, payment);
    return isError(state) ? state : { body, mandate, payment, state };
  }

  /** Ends a page nobody used, and lets go of a mandate nothing was asked of. */
  async function close(ref: string, mandate: string | null): Promise<void | ProviderError> {
    const done = mandate === null ? await client.call('POST', PATHS.requestCancel(ref), 'billing_requests', {}) : await client.call('POST', PATHS.mandateCancel(mandate), 'mandates', {});
    if (isRefusal(done) && (done.error.retryable || done.status === 401 || done.status === 403)) return done.error;
  }

  const provider: PaymentProvider = {
    key: GOCARDLESS_ADD_ON_KEY,
    mode: context.mode,

    async checkCredentials(): Promise<CredentialCheck | ProviderError> {
      return client.check();
    },

    async createCheckout(input: CheckoutInput): Promise<CheckoutCreated | ProviderError> {
      const money = toCollect(input.payable.amount, input.payable.currency);
      if (isError(money)) return money;
      if (!input.methods.includes(METHOD)) return providerError('INVALID_REQUEST', 'No way to pay is allowed for this payment.');
      const nowhere = noWayBack(input.successUrl, input.cancelUrl);
      if (nowhere !== null) return nowhere;
      const account = await client.ready();
      if (isError(account)) return account;
      // A plain row's description is often its number again: say it once.
      const description = [...new Set([input.payable.reference.trim(), input.payable.description.trim()])].filter((one) => one !== '').join(' · ').slice(0, 200);
      const asked: Asked = { a: Number(money.minor), c: money.currency, d: description.slice(0, 100) };
      const made = await client.create(
        PATHS.requests,
        'billing_requests',
        {
          mandate_request: { currency: money.currency, scheme: SCHEMES[money.currency]!.scheme, description: [description, `${input.payable.amount} ${money.currency}`].filter((one) => one !== '').join(' · ') },
          metadata: { [META.owner]: input.attemptId.slice(0, 500), [META.notes]: JSON.stringify(asked) },
          ...(account.creditor === null ? {} : { links: { creditor: account.creditor } }),
        },
        input.idempotencyKey,
      );
      if (isRefusal(made)) return made.error;
      const ref = text(made.made['id']);
      if (ref === null) return providerError('UNAVAILABLE', 'GoCardless made the page but sent no id.');
      const language = pageLanguage(input.payable.locale);
      const flow = await request('POST', PATHS.flows, 'billing_request_flows', {
        redirect_uri: input.successUrl,
        exit_uri: input.cancelUrl,
        ...(input.payable.customerEmail === null ? {} : { prefilled_customer: { email: input.payable.customerEmail } }),
        // Else the payer may choose another currency on the page, and the mandate would not fit the price.
        lock_currency: true,
        ...(language === null ? {} : { language }),
        links: { billing_request: ref },
      });
      if (isError(flow)) return flow;
      const url = client.payUrl(flow);
      if (typeof url !== 'string') return url;
      return { ok: true, ref, url, expiresAt: (momentOf(made.made['created_at']) ?? now()) + CHECKOUT_LIFETIME_MS };
    },

    async status(ref: string): Promise<CheckoutState | ProviderError> {
      const found = await read(ref);
      return isError(found) ? found : found.state;
    },

    /** The debit asked for, once the payer has set it up. `idempotencyKey` changes with each try, so it is not the one used. */
    async complete(ref: string, _idempotencyKey: string): Promise<CheckoutState | ProviderError> {
      const found = await read(ref);
      if (isError(found)) return found;
      const { body, mandate, payment, state } = found;
      if (payment !== null || mandate === null || state.status !== 'pending' || text(body['status']) !== 'fulfilled') return state;
      const asked = askedOf(body);
      if (asked === null) return providerError('UNAVAILABLE', 'This page was not made by Adminium.');
      const made = await client.create(
        PATHS.payments,
        'payments',
        { amount: asked.a, currency: asked.c, ...(asked.d === '' ? {} : { description: asked.d }), metadata: { [META.owner]: metaOf(body, META.owner) ?? '', [META.price]: ref }, links: { mandate } },
        `collect:${ref}`,
      );
      return isRefusal(made) ? made.error : stateOf(body, made.made);
    },

    async expire(ref: string): Promise<ExpireResult | ProviderError> {
      const found = await read(ref);
      if (isError(found)) return found;
      const paid = () => providerError('ALREADY_COMPLETED', 'The payer set up the debit before the page could be ended.');
      if (found.payment !== null) return paid();
      if (text(found.body['status']) !== 'cancelled') {
        const closed = await close(ref, found.mandate);
        if (closed !== undefined) return closed;
        // Set up while it was being ended: a page with a mandate is let go too, and one with a payment is a payment.
        const again = await read(ref);
        if (isError(again)) return again;
        if (again.payment !== null) return paid();
        if (found.mandate === null && again.mandate !== null) {
          const letGo = await close(ref, again.mandate);
          if (letGo !== undefined) return letGo;
        }
      }
      return { ok: true, ref, status: 'expired' };
    },

    async refund(input: RefundInput): Promise<RefundState | ProviderError> {
      return client.refund(input);
    },

    async refundStatus(ref: string): Promise<RefundState | ProviderError> {
      return client.refundStatus(ref);
    },

    /** One delivery holds many events and one is answered: the most serious. The rest wait in the events list. */
    async verifyWebhook(delivery: WebhookDelivery): Promise<PaymentEvent | ProviderError> {
      const events = await client.verified(delivery);
      if (isError(events)) return events;
      return paymentNews(client, worstFirst(events)[0]!, null);
    },

    async listMissedEvents(cursor: string | null): Promise<MissedEvents | ProviderError> {
      return client.missed<PaymentEvent>(cursor, [{ type: 'billing_requests' }, { type: 'payments', include: 'payment' }, { type: 'refunds', include: 'refund' }], (event, linked) => paymentNews(client, event, linked));
    },

    async methodsFor(input): Promise<MethodList | ProviderError> {
      const scheme = SCHEMES[input.currency.toUpperCase()];
      return { ok: true, methods: scheme === undefined ? [] : [{ id: METHOD, label: scheme.label, delayed: true }] };
    },

    toMinor(amount: string, currency: string): MinorAmount | ProviderError {
      return toMinor(amount, currency);
    },

    fromMinor(minor: string, currency: string): string | ProviderError {
      return fromMinor(minor, currency);
    },
  };
  return provider;
}

/** The server half's export: the factory the engine calls per operation. */
export const createPaymentProvider: CreatePaymentProvider = (context) => createGocardlessProvider(context);
