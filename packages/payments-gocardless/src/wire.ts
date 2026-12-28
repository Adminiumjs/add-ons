/**
 * EVERY FACT ABOUT THE GOCARDLESS API THIS ADD-ON RELIES ON, IN ONE PLACE.
 *
 * Read from the GoCardless API reference (docs.gocardless.com/docs/
 * api-reference: billing-request, billing-request-flow, subscription, payment,
 * mandate, refund, creditor, event, webhooks, limits, responses-and-errors).
 * What the reference does not say was asked of a sandbox account
 * (`scripts/sandbox-proof.mjs`), whose answers are kept in
 * `src/testing/recorded.json`.
 */

import type { PaymentMode } from '@adminium/add-on-host/contracts';

export interface GocardlessHosts {
  /** The REST API: the only host the access token is sent to. */
  readonly api: string;
  /** Where a payer sets up the debit. */
  readonly pay: string;
}

export const GOCARDLESS_HOSTS: Readonly<Record<PaymentMode, GocardlessHosts>> = {
  test: { api: 'https://api-sandbox.gocardless.com', pay: 'pay-sandbox.gocardless.com' },
  live: { api: 'https://api.gocardless.com', pay: 'pay.gocardless.com' },
};

/** How a token of each mode starts: a token of the other mode is never sent anywhere. */
export const TOKEN_PREFIX: Readonly<Record<PaymentMode, string>> = { test: 'sandbox_', live: 'live_' };

/** Required on every request. */
export const API_VERSION = '2015-07-06';

/** The longest `Idempotency-Key` GoCardless takes. */
export const IDEMPOTENCY_KEY_MAX = 128;

const id = (value: string) => encodeURIComponent(value);

export const PATHS = {
  creditors: '/creditors',
  requests: '/billing_requests',
  request: (ref: string) => `/billing_requests/${id(ref)}`,
  requestCancel: (ref: string) => `/billing_requests/${id(ref)}/actions/cancel`,
  flows: '/billing_request_flows',
  mandate: (ref: string) => `/mandates/${id(ref)}`,
  mandateCancel: (ref: string) => `/mandates/${id(ref)}/actions/cancel`,
  subscriptions: '/subscriptions',
  subscription: (ref: string) => `/subscriptions/${id(ref)}`,
  subscriptionAction: (ref: string, action: 'pause' | 'resume' | 'cancel') => `/subscriptions/${id(ref)}/actions/${action}`,
  payments: '/payments',
  payment: (ref: string) => `/payments/${id(ref)}`,
  paymentCancel: (ref: string) => `/payments/${id(ref)}/actions/cancel`,
  refunds: '/refunds',
  refund: (ref: string) => `/refunds/${id(ref)}`,
  events: '/events',
} as const;

/** The webhook header, in lower case as the engine hands them: HMAC-SHA256 of the raw body, in hex, with the endpoint's secret. */
export const SIGNATURE_HEADER = 'webhook-signature';

/**
 * The debit scheme asked for, by currency. GoCardless collects in eight; the
 * other six ask for consent details of their own (ACH, PAD, BECS and the
 * Nordic schemes) that nobody has proved here, so they are refused by name.
 */
export const SCHEMES: Readonly<Record<string, { scheme: string; label: string }>> = {
  EUR: { scheme: 'sepa_core', label: 'SEPA Direct Debit' },
  GBP: { scheme: 'bacs', label: 'Bacs Direct Debit' },
};

/** The least GoCardless collects at a time, in the smallest unit: 1.00 in both currencies. */
export const LEAST_MINOR = 100;

/** The one way to pay this add-on offers. */
export const METHOD = 'direct_debit';

/** GoCardless keeps three keys of metadata on a resource, 50 characters a name and 500 a value: these are the three. */
export const META = {
  /** The membership, or the payment attempt, it was made for. */
  owner: 'adminium_ref',
  /** The price it was made at (`terms.ts`). */
  price: 'adminium_price',
  /** What else Adminium must read back, as JSON (`terms.ts`). */
  notes: 'adminium_notes',
} as const;

/** How long a set-up page is offered: GoCardless ends a flow after seven days, and Adminium the request with it. */
export const SIGNUP_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

/** A page for a single payment is offered for a day: the engine lets an unpaid one go after two. */
export const CHECKOUT_LIFETIME_MS = 24 * 60 * 60 * 1000;

/** …and a debit set up on it is collected only this long after the page was made. */
export const COLLECT_WITHIN_MS = 48 * 60 * 60 * 1000;

/** The largest interval that still charges once a year, as GoCardless asks. */
export const MAX_INTERVAL = { week: 52, month: 12, year: 1 } as const;

/** GoCardless refuses a refund this soon after the charge date, unless it switched that off for the account. */
export const REFUND_WAIT_DAYS = 7;

/** The most refunds of one payment. */
export const REFUNDS_MAX = 5;

/** How long an event may take to appear in the list after its own time: under a second was seen… */
export const EVENT_DELAY_MS = 3000;
/** …and one that takes longer is still found: each look reads this much of the time before it again. */
export const EVENT_AGAIN_MS = 10 * 60 * 1000;
/** The events of that time a cursor can name, so that they are not told again. */
export const EVENTS_NAMED = 160;
/** How long after a debit was paid it may still fail and be asked for again. */
export const RETRIED_WITHIN_MS = 90 * 24 * 60 * 60 * 1000;

/** Events a list call asks for, and the pages one call reads. */
export const EVENTS_PAGE = 200;
export const EVENT_PAGES = 10;
