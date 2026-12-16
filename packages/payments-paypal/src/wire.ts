/**
 * EVERY FACT ABOUT THE PAYPAL REST API THIS ADD-ON RELIES ON, IN ONE PLACE.
 *
 * Read from PayPal's published OpenAPI descriptions
 * (`paypal/paypal-rest-api-specifications`, commit `90e8041ffe`, 2026-04-07:
 * `checkout_orders_v2.json` 2.32, `payments_payment_v2.json` 2.12,
 * `notifications_webhooks_v1.json` 1.11, read 2026-10-21) and the PayPal
 * developer pages named beside each value. The OpenAPI suite checks
 * every request this add-on builds against the same descriptions.
 */

import type { PaymentMode } from '@adminium/add-on-host/contracts';

/** The hosts of one mode. A call in one mode never reaches the other's host. */
export interface PaypalHosts {
  /** The REST API: the only host the credentials are sent to. */
  readonly api: string;
  /** Where a customer approves the payment. */
  readonly checkout: string;
}

export const PAYPAL_HOSTS: Readonly<Record<PaymentMode, PaypalHosts>> = {
  test: { api: 'https://api-m.sandbox.paypal.com', checkout: 'www.sandbox.paypal.com' },
  live: { api: 'https://api-m.paypal.com', checkout: 'www.paypal.com' },
};

/**
 * The hosts a webhook's signing certificate may be fetched from: exact
 * names, https only. PayPal states no rule for this (its example names
 * `api.sandbox.paypal.com`); pinning it is Adminium's own hardening, so a
 * forged delivery cannot point the check at a certificate of its choosing.
 */
export const CERT_HOSTS: Readonly<Record<PaymentMode, readonly string[]>> = {
  test: ['api.sandbox.paypal.com', 'api-m.sandbox.paypal.com'],
  live: ['api.paypal.com', 'api-m.paypal.com'],
};

/**
 * The name the signing certificate is issued to, per mode. The sandbox signs
 * with its own name: a real sandbox delivery (2026-10-22) named
 * `messageverificationcerts.sandbox.paypal.com`, and every live certificate
 * read back names `messageverificationcerts.paypal.com`. A certificate of
 * one mode never passes for the other.
 */
export const CERT_SUBJECTS: Readonly<Record<PaymentMode, string>> = {
  test: 'messageverificationcerts.sandbox.paypal.com',
  live: 'messageverificationcerts.paypal.com',
};

export const PAYPAL_PATHS = {
  token: '/v1/oauth2/token',
  orders: '/v2/checkout/orders',
  order: (id: string) => `/v2/checkout/orders/${encodeURIComponent(id)}`,
  capture: (id: string) => `/v2/checkout/orders/${encodeURIComponent(id)}/capture`,
  refundCapture: (id: string) => `/v2/payments/captures/${encodeURIComponent(id)}/refund`,
  refund: (id: string) => `/v2/payments/refunds/${encodeURIComponent(id)}`,
  events: '/v1/notifications/webhooks-events',
} as const;

/**
 * How long a checkout stays payable: six hours. PayPal keeps a
 * `PayPal-Request-Id` for six hours on order create and capture (developer.paypal.com idempotency reference), so
 * an order is never captured after its capture key could have been forgotten.
 */
export const ORDER_LIFETIME_MS = 6 * 60 * 60 * 1000;

/**
 * An order Adminium has ended carries this after its attempt id in
 * `custom_id`. PayPal has no call that cancels an order; the marker is how
 * `status` reads it as ended and `complete` refuses to capture it.
 */
export const VOID_MARKER = ':void';

/**
 * The events the sweep reads back when a webhook went missing (the webhook
 * guide lists the same). The dispute events are PayPal's own names
 * (developer.paypal.com/api/rest/webhooks/event-names, Disputes); a dispute
 * names the capture it is about in `disputed_transactions[].seller_transaction_id`.
 */
export const LISTENED_EVENTS = [
  'CHECKOUT.ORDER.APPROVED',
  'PAYMENT.CAPTURE.COMPLETED',
  'PAYMENT.CAPTURE.DECLINED',
  'PAYMENT.CAPTURE.DENIED',
  'PAYMENT.CAPTURE.PENDING',
  'PAYMENT.CAPTURE.REFUNDED',
  'PAYMENT.CAPTURE.REVERSED',
  'CUSTOMER.DISPUTE.CREATED',
  'CUSTOMER.DISPUTE.UPDATED',
  'CUSTOMER.DISPUTE.RESOLVED',
] as const;

/** Webhook headers, in lower case as the engine hands them. */
export const WEBHOOK_HEADERS = {
  id: 'paypal-transmission-id',
  time: 'paypal-transmission-time',
  signature: 'paypal-transmission-sig',
  certUrl: 'paypal-cert-url',
  algorithm: 'paypal-auth-algo',
} as const;

/** The webhook id PayPal signs simulator events with (developer.paypal.com/api/rest/webhooks/simulator). */
export const SIMULATOR_WEBHOOK_ID = 'WEBHOOK_ID';

// ─── The memberships half (`subscription-provider@1`) ───────────────────────
//
// Read from `billing_subscriptions_v1.json` 1.8 and `catalogs_products_v1.json`
// 1.0 at the same commit (read 2026-12-16), and measured on the sandbox the
// same day. Where the sandbox and the description differ, the sandbox wins and
// the line says so.

export const SUBSCRIPTION_PATHS = {
  products: '/v1/catalogs/products',
  product: (id: string) => `/v1/catalogs/products/${encodeURIComponent(id)}`,
  prices: '/v1/billing/plans',
  price: (id: string) => `/v1/billing/plans/${encodeURIComponent(id)}`,
  subscriptions: '/v1/billing/subscriptions',
  subscription: (id: string) => `/v1/billing/subscriptions/${encodeURIComponent(id)}`,
  action: (id: string, action: 'suspend' | 'activate' | 'cancel' | 'revise') => `/v1/billing/subscriptions/${encodeURIComponent(id)}/${action}`,
  transactions: (id: string) => `/v1/billing/subscriptions/${encodeURIComponent(id)}/transactions`,
  /** A subscription charge is a sale of the v1 Payments API, refunded there. */
  saleRefund: (id: string) => `/v1/payments/sale/${encodeURIComponent(id)}/refund`,
  saleRefundRead: (id: string) => `/v1/payments/refund/${encodeURIComponent(id)}`,
} as const;

/**
 * A product id Adminium chooses, so the same product key finds the same
 * product without a list, 22 characters long as PayPal's own are. The
 * description's pattern says `PROD-`, but the
 * sandbox refuses a chosen id with that prefix (INVALID_PARAMETER_SYNTAX) and
 * takes this one, for a product and for a price that names it.
 */
export const PRODUCT_ID_PREFIX = 'ADM-';

/**
 * How long a sign-up page is offered: a day. PayPal states no end for a
 * subscription nobody approved, and has no call that ends one (every call
 * but a read answers 404 until it is approved). Past this the engine stops
 * waiting; an approval after it is a second subscription, which the engine
 * cancels and refunds.
 */
export const SIGNUP_LIFETIME_MS = 24 * 60 * 60 * 1000;

/**
 * The note a suspend carries (`status_change_note`): the member's own pause.
 * A subscription suspended without it was suspended by PayPal (after the
 * failed charges the price allows) or by hand in the PayPal account.
 */
export const PAUSE_NOTE = 'Paused at the member request (Adminium).';

/** Failed periods before PayPal suspends a subscription (`payment_failure_threshold`). PayPal retries each period twice. */
export const FAILED_PERIODS_ALLOWED = 2;

/** The longest gap between a period's first attempt and its last retry: PayPal retries after 5 days, twice. */
export const RETRY_WINDOW_MS = 11 * 24 * 60 * 60 * 1000;

/** The largest `interval_count` PayPal takes per unit. */
export const MAX_INTERVAL_COUNT = { day: 365, week: 52, month: 12, year: 1 } as const;

/**
 * The events the memberships half reads, added to the same webhook. The
 * subscription events name it by its id, a sale by `billing_agreement_id`;
 * a refund and a dispute name the sale, and the payment half settles them.
 */
export const SUBSCRIPTION_EVENTS = [
  'BILLING.SUBSCRIPTION.CREATED',
  'BILLING.SUBSCRIPTION.ACTIVATED',
  'BILLING.SUBSCRIPTION.UPDATED',
  'BILLING.SUBSCRIPTION.EXPIRED',
  'BILLING.SUBSCRIPTION.CANCELLED',
  'BILLING.SUBSCRIPTION.SUSPENDED',
  'BILLING.SUBSCRIPTION.PAYMENT.FAILED',
  'PAYMENT.SALE.COMPLETED',
  'PAYMENT.SALE.DENIED',
  'PAYMENT.SALE.PENDING',
  'PAYMENT.SALE.REFUNDED',
  'PAYMENT.SALE.REVERSED',
  'CUSTOMER.DISPUTE.CREATED',
  'CUSTOMER.DISPUTE.UPDATED',
  'CUSTOMER.DISPUTE.RESOLVED',
] as const;
