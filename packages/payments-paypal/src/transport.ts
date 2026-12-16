/**
 * THE TRANSPORT: `payment-provider@1` spoken to the PayPal REST API.
 *
 * The engine calls `createPaymentProvider({ http, credentials, mode })` for
 * every operation. `http` reaches only the hosts in the manifest's
 * `network.allow` and follows no redirect; `credentials` is one mode's
 * `client_id`, `client_secret` and `webhook_id`. A test-mode provider talks to
 * the sandbox hosts only, a live one to the live hosts only.
 *
 * PayPal takes money in two steps (Orders v2): the customer APPROVES on the
 * PayPal page, then Adminium CAPTURES. `complete` is the capture, and only the
 * engine calls it (the return page, the `CHECKOUT.ORDER.APPROVED` webhook and
 * the sweep, under one lock); `status` never captures. How it reads,
 * always from the CAPTURE, never from the order:
 *   - no capture yet (created, waiting, approved)      → `pending`
 *   - capture `COMPLETED` (or since refunded)            → `succeeded`
 *   - capture `PENDING`                                  → `processing`, with PayPal's reason
 *   - capture `DECLINED` / `FAILED`                      → `failed`
 *   - order `VOIDED`, ended by Adminium, or past 6 hours → `expired`
 *
 * PayPal has no call that cancels an order, so `expire` writes a marker into
 * the order's `custom_id` (a field PayPal lets a merchant change until the
 * order completes). `status` reads a marked order as expired and `complete`
 * never captures one. Since only Adminium can capture, a marked order can
 * never take money.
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
  type PaymentEventKind,
  type PaymentProvider,
  type PaymentProviderContext,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type WebhookDelivery,
} from '@adminium/add-on-host/contracts';

import { asObject, createPaypalClient, disputedPayment, disputeOf, isError, lastSegment, link, list, reversalOf, text, type DisputeOutcome, type Json } from './client.ts';
import { paypalDecimal, paypalMinor, paypalValue, readValue } from './currency.ts';
import { paypalLocale } from './locale.ts';
import type { CertTrust } from './signature.ts';
import { LISTENED_EVENTS, ORDER_LIFETIME_MS, PAYPAL_PATHS, VOID_MARKER } from './wire.ts';

export { forgetPaypalCaches } from './client.ts';

/** The add-on's key, as its manifest says. */
export const PAYPAL_ADD_ON_KEY = 'payments-paypal';

type PaymentEventOut = PaymentEvent & { readonly dispute?: DisputeOutcome };

export interface PaypalProviderOptions {
  /** The clock (epoch ms). Defaults to the system clock. */
  now?: () => number;
  /** The roots and intermediates a webhook certificate must chain to. Defaults to the system roots and the pinned DigiCert intermediates. */
  trust?: CertTrust;
}

/** Why PayPal holds a capture, in a sentence (`capture_status_details.reason`). */
const PENDING_REASONS: Readonly<Record<string, string>> = {
  BUYER_COMPLAINT: 'The customer has opened a complaint about this payment.',
  CHARGEBACK: 'The payment is being charged back.',
  ECHECK: 'The customer paid with an eCheck, which has not cleared yet.',
  INTERNATIONAL_WITHDRAWAL: 'PayPal is waiting for the seller to withdraw the money in this currency.',
  OTHER: 'PayPal is holding the payment.',
  PENDING_REVIEW: 'PayPal is reviewing the payment.',
  RECEIVING_PREFERENCE_MANDATES_MANUAL_ACTION: 'The seller must accept this payment by hand in PayPal, for example because of its currency.',
  REFUNDED: 'The payment was refunded.',
  TRANSACTION_APPROVED_AWAITING_FUNDING: 'The customer approved the payment, and PayPal is waiting for the money.',
  UNILATERAL: 'The PayPal account the money goes to is not confirmed yet.',
  VERIFICATION_REQUIRED: 'The PayPal account the money goes to must be verified first.',
  DECLINED_BY_RISK_FRAUD_FILTERS: 'PayPal declined the payment on a risk check.',
};

/** Builds the provider for one operation. */
export function createPaypalProvider(context: PaymentProviderContext, options: PaypalProviderOptions = {}): PaymentProvider {
  const client = createPaypalClient(context, { now: options.now ?? (() => Date.now()), ...(options.trust === undefined ? {} : { trust: options.trust }) });
  const { now, hosts, live, scrub, request } = client;

  function issueOf(error: ProviderError, issue: string): boolean {
    return error.providerMessage.includes(issue);
  }

  // ─── Reading PayPal's objects ─────────────────────────────────────────────

  function unitOf(order: Json): Json | null {
    return list(order['purchase_units'])[0] ?? null;
  }

  function captureOf(order: Json): Json | null {
    return list(asObject(unitOf(order)?.['payments'])?.['captures']).at(-1) ?? null;
  }

  function attemptOf(order: Json): { attemptId: string | null; voided: boolean } {
    const custom = text(unitOf(order)?.['custom_id']);
    if (custom === null) return { attemptId: null, voided: false };
    const voided = custom.endsWith(VOID_MARKER);
    return { attemptId: voided ? custom.slice(0, -VOID_MARKER.length) : custom, voided };
  }

  function createdAt(order: Json): number | null {
    const at = Date.parse(text(order['create_time']) ?? '');
    return Number.isNaN(at) ? null : at;
  }

  function stateOf(order: Json, override?: { status: CheckoutStatus; message: string }): CheckoutState | ProviderError {
    const ref = text(order['id']);
    if (ref === null) return providerError('UNAVAILABLE', 'PayPal sent an order with no id.');
    const capture = captureOf(order);
    const captureStatus = text(capture?.['status']);
    const reason = text(asObject(capture?.['status_details'])?.['reason']);
    const { attemptId, voided } = attemptOf(order);
    let status: CheckoutStatus;
    if (captureStatus !== null) {
      status =
        captureStatus === 'COMPLETED' || captureStatus === 'PARTIALLY_REFUNDED' || captureStatus === 'REFUNDED'
          ? 'succeeded'
          : captureStatus === 'PENDING'
            ? 'processing'
            : 'failed';
    } else {
      const orderStatus = text(order['status']);
      const created = createdAt(order);
      const tooOld = created !== null && now() - created > ORDER_LIFETIME_MS;
      status = orderStatus === 'VOIDED' || voided || tooOld ? 'expired' : orderStatus === 'COMPLETED' ? 'failed' : 'pending';
    }
    if (override !== undefined && captureStatus === null) status = override.status;
    const moved = status === 'succeeded' || status === 'processing';
    const money = asObject(capture?.['amount']);
    const currency = moved ? (text(money?.['currency_code'])?.toUpperCase() ?? null) : null;
    const amount = moved ? readValue(money?.['value'], currency) : null;
    const settled = Date.parse(text(capture?.['update_time']) ?? text(capture?.['create_time']) ?? '');
    let failureMessage: string | null = null;
    if (override !== undefined && captureStatus === null) failureMessage = override.message;
    else if (status === 'failed') failureMessage = reason === null ? 'PayPal declined the payment, and nothing was taken.' : (PENDING_REASONS[reason] ?? 'PayPal declined the payment, and nothing was taken.');
    else if (status === 'processing') failureMessage = PENDING_REASONS[reason ?? 'OTHER'] ?? PENDING_REASONS['OTHER']!;
    return {
      ok: true,
      ref,
      status,
      attemptId,
      amount,
      currency: amount === null ? null : currency,
      livemode: live,
      paymentRef: moved || status === 'failed' ? text(capture?.['id']) : null,
      paidWith: moved ? { method: 'paypal', label: 'PayPal', delayed: status === 'processing' } : null,
      settledAt: status === 'succeeded' && !Number.isNaN(settled) ? settled : null,
      failureMessage: failureMessage === null ? null : scrub(failureMessage),
    };
  }

  function eventOf(event: Json): PaymentEventOut | ProviderError {
    const eventId = text(event['id']);
    const type = text(event['event_type']);
    const at = Date.parse(text(event['create_time']) ?? '');
    if (eventId === null || type === null || Number.isNaN(at)) return providerError('INVALID_REQUEST', 'The event is missing its id, type or time.');
    const resource = asObject(event['resource']) ?? {};
    let kind: PaymentEventKind = 'other';
    let checkoutRef: string | null = null;
    let paymentRef: string | null = null;
    let refundRef: string | null = null;
    let dispute: DisputeOutcome | null = null;
    if (type.startsWith('CHECKOUT.ORDER.')) {
      kind = 'checkout';
      checkoutRef = text(resource['id']);
    } else if (type === 'PAYMENT.CAPTURE.REFUNDED' || type === 'PAYMENT.SALE.REFUNDED') {
      // A membership's charge is a sale; its refund names it by `sale_id` (v1), a capture's by an "up" link (v2).
      kind = 'refund';
      refundRef = text(resource['id']);
      paymentRef = text(resource['sale_id']) ?? lastSegment(link(resource, 'up'));
    } else if (type === 'PAYMENT.CAPTURE.REVERSED' || type === 'PAYMENT.SALE.REVERSED') {
      kind = 'dispute';
      const reversal = reversalOf(resource, at);
      paymentRef = reversal.paymentRef;
      dispute = reversal.dispute;
    } else if (type.startsWith('CUSTOMER.DISPUTE.')) {
      // The resource is the dispute; the capture it is about is the seller's transaction id.
      kind = 'dispute';
      paymentRef = disputedPayment(resource);
      dispute = disputeOf(type, resource);
    } else if (type.startsWith('PAYMENT.CAPTURE.')) {
      kind = 'checkout';
      paymentRef = text(resource['id']);
      checkoutRef = text(asObject(asObject(resource['supplementary_data'])?.['related_ids'])?.['order_id']);
    }
    const clip = (value: string | null) => (value === null ? null : value.slice(0, 255));
    return {
      ok: true,
      eventId: eventId.slice(0, 255),
      type: type.slice(0, 120),
      kind,
      checkoutRef: clip(checkoutRef),
      paymentRef: clip(paymentRef),
      refundRef: clip(refundRef),
      // A PayPal event carries no mode: the endpoint and the webhook id it was signed for are this mode's.
      livemode: live,
      occurredAt: at,
      ...(dispute === null ? {} : { dispute }),
    };
  }

  async function voidOrder(order: Json): Promise<{ empty: true } | Json | ProviderError> {
    const { attemptId } = attemptOf(order);
    const ref = text(order['id']) ?? '';
    const op = text(unitOf(order)?.['custom_id']) === null ? 'add' : 'replace';
    return request('PATCH', PAYPAL_PATHS.order(ref), [
      { op, path: "/purchase_units/@reference_id=='default'/custom_id", value: `${(attemptId ?? 'adminium').slice(0, 240)}${VOID_MARKER}` },
    ]);
  }

  const provider: PaymentProvider = {
    key: PAYPAL_ADD_ON_KEY,
    mode: context.mode,

    /**
     * A token proves the client id and secret; the merchant id comes from an
     * order made for 1.00 USD that no one can approve or capture: it is
     * marked ended at once, and PayPal discards an order nobody approves.
     */
    async checkCredentials(): Promise<CredentialCheck | ProviderError> {
      const bearer = await client.token();
      if (isError(bearer)) return bearer;
      const order = await request(
        'POST',
        PAYPAL_PATHS.orders,
        {
          intent: 'CAPTURE',
          purchase_units: [{ reference_id: 'default', custom_id: `adminium-check${VOID_MARKER}`, amount: { currency_code: 'USD', value: '1.00' } }],
        },
        `adminium-check-${client.accountKey}-${Math.floor(now() / 3_600_000)}`,
      );
      if (isError(order)) {
        if (order.code === 'PERMISSION_MISSING') {
          return providerError('PERMISSION_MISSING', 'The REST app may not take payments. In the PayPal developer dashboard, switch on Accept payments for it.');
        }
        return order;
      }
      if ('empty' in order) return providerError('UNAVAILABLE', 'PayPal did not say which account the app belongs to.');
      const merchant = text(asObject(unitOf(order)?.['payee'])?.['merchant_id']);
      if (merchant === null) return providerError('UNAVAILABLE', 'PayPal did not say which account the app belongs to.');
      return { ok: true, accountId: merchant.slice(0, 255), livemode: live, missing: [] };
    },

    async createCheckout(input: CheckoutInput): Promise<CheckoutCreated | ProviderError> {
      const money = paypalValue(input.payable.amount, input.payable.currency);
      if (isError(money)) return money;
      if (!input.methods.includes('paypal')) return providerError('INVALID_REQUEST', 'No way to pay is allowed for this payment.');
      if (input.idempotencyKey.length > 108) return providerError('INVALID_REQUEST', 'The request id is longer than PayPal keeps.');
      const locale = paypalLocale(input.payable.locale);
      // A plain row's description is often its number again: say it once ("ORD-1006", not "ORD-1006 · ORD-1006").
      const description = [...new Set([input.payable.reference.trim(), input.payable.description.trim()])].filter((one) => one !== '').join(' · ');
      const order = await request(
        'POST',
        PAYPAL_PATHS.orders,
        {
          intent: 'CAPTURE',
          purchase_units: [
            {
              reference_id: 'default',
              custom_id: input.attemptId.slice(0, 240),
              ...(description === '' ? {} : { description: description.slice(0, 127) }),
              amount: { currency_code: money.currency, value: money.value },
            },
          ],
          payment_source: {
            paypal: {
              ...(input.payable.customerEmail === null ? {} : { email_address: input.payable.customerEmail }),
              experience_context: {
                return_url: input.successUrl,
                cancel_url: input.cancelUrl,
                user_action: 'PAY_NOW',
                shipping_preference: 'NO_SHIPPING',
                ...(locale === null ? {} : { locale }),
              },
            },
          },
        },
        input.idempotencyKey,
      );
      if (isError(order)) return order;
      if ('empty' in order) return providerError('UNAVAILABLE', 'PayPal made the order but sent nothing back.');
      const ref = text(order['id']);
      const url = link(order, 'payer-action') ?? link(order, 'approve');
      if (ref === null || url === null) return providerError('UNAVAILABLE', 'PayPal made the order but sent no page to send the customer to.');
      let host: string;
      try {
        host = new URL(url).hostname;
      } catch {
        host = '';
      }
      if (host !== hosts.checkout) return providerError('UNAVAILABLE', `PayPal sent a page outside ${hosts.checkout}.`);
      const created = createdAt(order) ?? now();
      return { ok: true, ref, url, expiresAt: created + ORDER_LIFETIME_MS };
    },

    async status(ref: string): Promise<CheckoutState | ProviderError> {
      const order = await request('GET', PAYPAL_PATHS.order(ref));
      if (isError(order)) return order;
      if ('empty' in order) return providerError('UNAVAILABLE', 'PayPal sent an empty order.');
      return stateOf(order);
    },

    /** The capture. Only an approved order that Adminium has not ended is captured. */
    async complete(ref: string, idempotencyKey: string): Promise<CheckoutState | ProviderError> {
      const order = await request('GET', PAYPAL_PATHS.order(ref));
      if (isError(order)) return order;
      if ('empty' in order) return providerError('UNAVAILABLE', 'PayPal sent an empty order.');
      const state = stateOf(order);
      if (isError(state) || captureOf(order) !== null || state.status !== 'pending' || text(order['status']) !== 'APPROVED') return state;
      const captured = await request('POST', PAYPAL_PATHS.capture(ref), {}, idempotencyKey);
      if (!isError(captured)) {
        if ('empty' in captured) return provider.status(ref);
        return stateOf(captured);
      }
      // Captured already (another caller, or a retry after PayPal forgot the key): read it.
      if (issueOf(captured, 'ORDER_ALREADY_CAPTURED')) return provider.status(ref);
      if (issueOf(captured, 'INSTRUMENT_DECLINED') || issueOf(captured, 'PAYER_ACTION_REQUIRED')) {
        return stateOf(order, { status: 'failed', message: 'PayPal declined the way the customer chose to pay, and nothing was taken.' });
      }
      return captured;
    },

    async expire(ref: string): Promise<ExpireResult | ProviderError> {
      const order = await request('GET', PAYPAL_PATHS.order(ref));
      if (isError(order)) return order;
      if ('empty' in order) return providerError('UNAVAILABLE', 'PayPal sent an empty order.');
      const state = stateOf(order);
      if (isError(state)) return state;
      if (state.status === 'succeeded' || state.status === 'processing' || text(order['status']) === 'COMPLETED') {
        return providerError('ALREADY_COMPLETED', 'The customer finished paying before the checkout could be ended.');
      }
      if (state.status === 'expired') return { ok: true, ref, status: 'expired' };
      const patched = await voidOrder(order);
      if (isError(patched)) {
        const again = await provider.status(ref);
        if (!isError(again) && (again.status === 'succeeded' || again.status === 'processing')) {
          return providerError('ALREADY_COMPLETED', 'The customer finished paying before the checkout could be ended.');
        }
        return patched;
      }
      return { ok: true, ref, status: 'expired' };
    },

    async refund(input: RefundInput): Promise<RefundState | ProviderError> {
      return client.refundMoney(input, 'capture');
    },

    async refundStatus(ref: string): Promise<RefundState | ProviderError> {
      return client.readRefund(ref, 'capture');
    },

    async verifyWebhook(delivery: WebhookDelivery): Promise<PaymentEvent | ProviderError> {
      const event = await client.verified(delivery);
      return isError(event) ? event : eventOf(event);
    },

    /** The payment events the webhook guide lists, newer than the cursor (`createPaypalClient` says how it reads). */
    async listMissedEvents(cursor: string | null): Promise<MissedEvents | ProviderError> {
      return client.missedEvents<PaymentEvent>(cursor, new Set<string>(LISTENED_EVENTS), eventOf);
    },

    /** One way: the customer pays with their PayPal account. Venmo and Pay Later are not offered on the PayPal page this add-on uses. */
    async methodsFor(): Promise<MethodList | ProviderError> {
      return { ok: true, methods: [{ id: 'paypal', label: 'PayPal', delayed: false }] };
    },

    toMinor(amount: string, currency: string): MinorAmount | ProviderError {
      return paypalMinor(amount, currency);
    },

    fromMinor(minor: string, currency: string): string | ProviderError {
      return paypalDecimal(minor, currency);
    },
  };
  return provider;
}

/** The server half's export: the factory the engine calls per operation. */
export const createPaymentProvider: CreatePaymentProvider = (context) => createPaypalProvider(context);
