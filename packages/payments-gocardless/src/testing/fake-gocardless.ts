/**
 * A GOCARDLESS THAT LIVES IN A TEST, written from the API reference: the
 * bodies, the fields it takes and refuses, the errors and their reasons, and
 * the slow life of a debit. Test only.
 *
 * It is strict where the reference is: a field the reference does not list, a
 * fourth key of metadata, a missing version header or an `app_fee` fails the
 * request, so a test that passes sent only what GoCardless documents. Where
 * the reference is silent it guesses, and each guess is marked GUESS: those
 * are what the sandbox script asks.
 *
 * TIME. It reads the clock it is given and catches up on each request:
 *   - a payment is made 5 days before its day (GUESS), goes to the bank 2 days
 *     before it (GUESS), and is confirmed 2 days after it;
 *   - a day on a weekend moves to the Monday.
 */
import type { PaymentHttpClient, WebhookDelivery } from '@adminium/add-on-host/contracts';

import { signatureOf } from '../signature.ts';
import { DAY_MS, dayMs, dayText, later } from '../terms.ts';

type Json = Record<string, unknown>;

interface Row extends Json {
  id: string;
  created_at: string;
}

export interface FakeOptions {
  now: () => number;
  token: string;
  secret: string;
  mode?: 'test' | 'live';
  /** The first debit of a subscription with no first day is taken and confirmed at once. */
  instant?: boolean;
  /** Refunds switched on for the account (off by default at GoCardless). */
  refunds?: boolean;
  /** The seven days GoCardless waits before a refund. */
  refundWait?: boolean;
  balance?: number;
  readOnly?: boolean;
  /** What the bank does with a payment, by its place among all that were made. */
  outcome?: (payment: Row) => 'confirmed' | 'failed';
}

const UNITS: Readonly<Record<string, 'week' | 'month' | 'year'>> = { weekly: 'week', monthly: 'month', yearly: 'year' };
const LEAD = 5 * DAY_MS;
const SUBMIT = 2 * DAY_MS;
const CONFIRM = 2 * DAY_MS;

/** The working day a debit due on a day is taken. */
function rolled(at: number): number {
  const day = new Date(at).getUTCDay();
  return at + (day === 6 ? 2 : day === 0 ? 1 : 0) * DAY_MS;
}

class Refused extends Error {
  readonly status: number;
  readonly type: string;
  readonly errors: Json[];
  constructor(status: number, type: string, errors: Json[], message = 'The request was refused.') {
    super(message);
    this.status = status;
    this.type = type;
    this.errors = errors;
  }
}
const invalid = (field: string, message: string) => new Refused(422, 'validation_failed', [{ field, message, request_pointer: `/${field}` }], 'Validation failed');
const state = (reason: string, message: string, more: Json = {}) => new Refused(422, 'invalid_state', [{ reason, message, ...more }], message);

const FIELDS: Readonly<Record<string, readonly string[]>> = {
  billing_requests: ['mandate_request', 'payment_request', 'metadata', 'links', 'fallback_enabled', 'purpose_code'],
  mandate_request: ['currency', 'scheme', 'verify', 'metadata', 'reference', 'description', 'constraints'],
  billing_request_flows: ['redirect_uri', 'exit_uri', 'prefilled_customer', 'language', 'lock_bank_account', 'lock_currency', 'lock_customer_details', 'show_redirect_buttons', 'show_success_redirect_button', 'skip_success_screen', 'links'],
  subscriptions: ['amount', 'currency', 'interval', 'interval_unit', 'day_of_month', 'month', 'start_date', 'end_date', 'count', 'name', 'metadata', 'payment_reference', 'retry_if_possible', 'links'],
  payments: ['amount', 'currency', 'charge_date', 'description', 'metadata', 'reference', 'retry_if_possible', 'links'],
  refunds: ['amount', 'total_amount_confirmation', 'reference', 'metadata', 'links'],
};

function checkFields(kind: string, body: Json): void {
  if ('app_fee' in body) throw new Error('an app fee was sent: Adminium takes no part of a payment');
  for (const field of Object.keys(body)) if (!FIELDS[kind]!.includes(field)) throw invalid(field, 'is not a field of this resource');
  const metadata = (body['metadata'] ?? {}) as Record<string, unknown>;
  if (Object.keys(metadata).length > 3) throw invalid('metadata', 'can have at most 3 keys');
  for (const [key, value] of Object.entries(metadata)) {
    if (key.length > 50) throw invalid('metadata', 'keys must be 50 characters or fewer');
    if (typeof value !== 'string' || value.length > 500) throw invalid('metadata', 'values must be strings of 500 characters or fewer');
  }
}

export interface Sent {
  method: string;
  path: string;
  url: string;
  headers: Record<string, string>;
  body: Json | null;
}

export type FakeGocardless = ReturnType<typeof createFakeGocardless>;

export function createFakeGocardless(options: FakeOptions) {
  const { now } = options;
  const live = options.mode === 'live';
  const host = live ? 'https://api.gocardless.com' : 'https://api-sandbox.gocardless.com';
  const pay = live ? 'https://pay.gocardless.com' : 'https://pay-sandbox.gocardless.com';
  const settings = { refunds: options.refunds ?? true, refundWait: options.refundWait ?? false, balance: options.balance ?? Infinity, readOnly: options.readOnly ?? false };
  let sequence = 0;
  const next = (prefix: string): string => `${prefix}${String((sequence += 1)).padStart(8, '0')}`;
  const at = () => new Date(now()).toISOString();

  const tables: Record<string, Map<string, Row>> = { billing_requests: new Map(), mandates: new Map(), subscriptions: new Map(), payments: new Map(), refunds: new Map() };
  const keys = new Map<string, string>();
  const events: Row[] = [];
  const requests: Sent[] = [];
  let down: { times: number; status: number; matches: RegExp } | null = null;
  const outcomes = new Map<string, 'confirmed' | 'failed'>();

  const single: Readonly<Record<string, string>> = { billing_requests: 'billing_request', mandates: 'mandate', subscriptions: 'subscription', payments: 'payment', refunds: 'refund' };
  function tell(kind: string, action: string, id: string, when = now(), more: Json = {}): Row {
    const event: Row = { id: next('EV'), created_at: new Date(when).toISOString(), resource_type: kind, action, details: { origin: 'gocardless', cause: `${single[kind]!}_${action}`, description: '' }, metadata: {}, links: { [single[kind]!]: id }, ...more };
    events.push(event);
    return event;
  }
  const row = (kind: string, id: string): Row => {
    const found = tables[kind]!.get(id);
    if (found === undefined) throw new Refused(404, 'invalid_api_usage', [{ reason: 'resource_not_found', message: 'Resource not found' }], 'Resource not found');
    return found;
  };
  const links = (one: Row): Record<string, string> => one['links'] as Record<string, string>;

  // ─── the life of a debit ─────────────────────────────────────────────────

  function debit(mandate: string, body: Json, day: number, subscription: string | null): Row {
    const payment: Row = { id: next('PM'), created_at: at(), amount: Number(body['amount']), amount_refunded: 0, currency: body['currency'], description: body['description'] ?? null, charge_date: dayText(day), status: 'pending_submission', scheme: row('mandates', mandate)['scheme'], metadata: body['metadata'] ?? {}, retry_if_possible: false, links: { mandate, creditor: 'CR0001', ...(subscription === null ? {} : { subscription }) } };
    tables['payments']!.set(payment.id, payment);
    tell('payments', 'created', payment.id);
    return payment;
  }

  /** The nominal days of a subscription, from its first one. */
  function dayOf(sub: Row, index: number): number {
    return rolled(later(dayMs(sub['start_date'])!, UNITS[sub['interval_unit'] as string]!, Number(sub['interval']) * index));
  }
  const nextOf = (sub: Row): number => sub['_next'] as number;

  function settle(payment: Row, when = now()): void {
    const outcome = outcomes.get(links(payment)['subscription'] ?? payment.id) ?? options.outcome?.(payment) ?? 'confirmed';
    payment['status'] = outcome;
    tell('payments', outcome, payment.id, when);
  }

  function catchUp(): void {
    for (const sub of tables['subscriptions']!.values()) {
      while (sub['status'] === 'active' && dayOf(sub, nextOf(sub)) - LEAD <= now()) {
        const index = nextOf(sub);
        const payment = debit(links(sub)['mandate']!, { amount: sub['amount'], currency: sub['currency'], description: sub['name'] }, dayOf(sub, index), sub.id);
        sub['_next'] = index + 1;
        tell('subscriptions', 'payment_created', sub.id);
        if (sub['count'] !== null && index + 1 >= Number(sub['count'])) {
          sub['status'] = 'finished';
          tell('subscriptions', 'finished', sub.id);
        }
        if (payment === undefined) break;
      }
    }
    for (const payment of tables['payments']!.values()) {
      const day = dayMs(payment['charge_date'])!;
      if (payment['status'] === 'pending_submission' && day - SUBMIT <= now()) {
        payment['status'] = 'submitted';
        tell('payments', 'submitted', payment.id, Math.min(now(), Math.max(day - SUBMIT, Date.parse(payment.created_at))));
      }
      if (payment['status'] === 'submitted' && day + CONFIRM <= now()) settle(payment, day + CONFIRM);
    }
  }

  // ─── what an answer shows ────────────────────────────────────────────────

  function shown(kind: string, one: Row): Json {
    const out: Json = Object.fromEntries(Object.entries(one).filter(([key]) => !key.startsWith('_')));
    if (kind === 'subscriptions') {
      const upcoming: Json[] = [];
      for (let index = nextOf(one); one['status'] === 'active' && upcoming.length < 10 && (one['count'] === null || index < Number(one['count'])); index += 1) upcoming.push({ charge_date: dayText(dayOf(one, index)), amount: one['amount'] });
      out['upcoming_payments'] = upcoming;
      out['earliest_charge_date_after_resume'] = one['status'] === 'paused' ? dayText(dayOf(one, resumeAt(one))) : null;
    }
    return out;
  }

  /** GUESS: a resumed subscription goes on at the next day of its old rhythm the bank can still make. */
  function resumeAt(sub: Row): number {
    let index = 0;
    const taken = [...tables['payments']!.values()].filter((one) => links(one)['subscription'] === sub.id && one['status'] !== 'cancelled').map((one) => dayMs(one['charge_date'])!);
    while (dayOf(sub, index) < now() + 3 * DAY_MS || taken.includes(dayOf(sub, index))) index += 1;
    return index;
  }

  // ─── the calls ───────────────────────────────────────────────────────────

  function create(kind: string, body: Json): Row {
    checkFields(kind, body);
    const linked = (body['links'] ?? {}) as Record<string, string>;
    if (kind === 'billing_requests') {
      const mandate = body['mandate_request'] as Json | undefined;
      if (mandate === undefined) throw invalid('mandate_request', 'is required here');
      checkFields('mandate_request', mandate);
      if (!['sepa_core', 'bacs'].includes(mandate['scheme'] as string)) throw invalid('scheme', 'is not one this account may use');
      const one: Row = { id: next('BRQ'), created_at: at(), status: 'pending', mandate_request: { ...mandate, links: {} }, payment_request: null, metadata: body['metadata'] ?? {}, links: { creditor: 'CR0001' }, actions: [], resources: {} };
      tables[kind]!.set(one.id, one);
      tell(kind, 'created', one.id);
      return one;
    }
    if (kind === 'billing_request_flows') {
      const request = row('billing_requests', linked['billing_request'] ?? '');
      if (['cancelled', 'fulfilled'].includes(request['status'] as string)) throw state('billing_request_not_open', 'The billing request is closed');
      const id = next('BRF');
      return { id, created_at: at(), redirect_uri: body['redirect_uri'], exit_uri: body['exit_uri'], authorisation_url: `${pay}/billing/static/flow?id=${id}`, expires_at: new Date(now() + 7 * DAY_MS).toISOString(), session_token: null, links: { billing_request: request.id } };
    }
    if (kind === 'subscriptions' || kind === 'payments') {
      const mandate = row('mandates', linked['mandate'] ?? '');
      if (!['pending_submission', 'submitted', 'active'].includes(mandate['status'] as string)) throw state('mandate_is_inactive', 'Mandate is failed, cancelled or expired');
      const soonest = dayMs(mandate['next_possible_charge_date'])!;
      if (!Number.isSafeInteger(Number(body['amount'])) || Number(body['amount']) < 1) throw invalid('amount', 'must be greater than 0');
      if (kind === 'payments') {
        const day = body['charge_date'] === undefined ? soonest : dayMs(body['charge_date'])!;
        if (day < soonest) throw invalid('charge_date', 'must be on or after the mandate’s next possible charge date');
        const made = debit(mandate.id, body, rolled(day), null);
        if (options.instant === true && day <= now()) settle(made);
        return made;
      }
      if (UNITS[body['interval_unit'] as string] === undefined) throw invalid('interval_unit', 'must be weekly, monthly or yearly');
      const start = body['start_date'] === undefined ? soonest : dayMs(body['start_date'])!;
      if (start < soonest) throw invalid('start_date', 'must be on or after the mandate’s next possible charge date');
      const one: Row = { id: next('SB'), created_at: at(), amount: Number(body['amount']), currency: body['currency'], status: 'active', name: body['name'] ?? null, start_date: dayText(start), end_date: null, interval: Number(body['interval'] ?? 1), interval_unit: body['interval_unit'], day_of_month: null, month: null, count: body['count'] ?? null, metadata: body['metadata'] ?? {}, links: { mandate: mandate.id }, _next: 0, _amended: 0 };
      tables[kind]!.set(one.id, one);
      tell(kind, 'created', one.id);
      catchUp();
      if (options.instant === true && start <= now()) for (const payment of tables['payments']!.values()) if (links(payment)['subscription'] === one.id && dayMs(payment['charge_date'])! - 3 * DAY_MS <= now() && payment['status'] !== 'confirmed') {
        // (On a weekend the first day has moved to the Monday: taken now all the same.)
        payment['charge_date'] = dayText(now());
        settle(payment);
      }
      return one;
    }
    if (kind === 'refunds') {
      if (!settings.refunds) throw new Refused(403, 'invalid_api_usage', [{ reason: 'forbidden', message: 'Refunds are not enabled for this account' }], 'You do not have permission to perform this action');
      const payment = row('payments', linked['payment'] ?? '');
      if (!['confirmed', 'paid_out'].includes(payment['status'] as string)) throw state('refund_payment_invalid_state', 'The payment has not been collected');
      if (settings.refundWait && now() < dayMs(payment['charge_date'])! + 8 * DAY_MS) throw new Refused(422, 'validation_failed', [{ message: 'The payment is within the refund waiting period' }], 'Validation failed');
      const amount = Number(body['amount']);
      const back = Number(payment['amount_refunded']) + amount;
      if (Number(body['total_amount_confirmation']) !== back) throw state('total_amount_confirmation_invalid', 'The total does not match');
      if (back > Number(payment['amount'])) throw invalid('amount', 'must not exceed the payment');
      if ([...tables['refunds']!.values()].filter((one) => links(one)['payment'] === payment.id).length >= 5) throw state('number_of_refunds_exceeded', 'Too many refunds');
      if (amount > settings.balance) throw new Refused(422, 'validation_failed', [{ reason: 'available_refund_amount_insufficient', message: 'Not enough balance', metadata: { available_refund_amount: settings.balance } }], 'Validation failed');
      payment['amount_refunded'] = back;
      const one: Row = { id: next('RF'), created_at: at(), amount, currency: payment['currency'], status: 'created', reference: null, metadata: body['metadata'] ?? {}, links: { payment: payment.id } };
      tables[kind]!.set(one.id, one);
      tell(kind, 'created', one.id);
      return one;
    }
    throw new Error(`the fake has no ${kind}`);
  }

  function cancelPayments(match: (one: Row) => boolean): void {
    for (const one of tables['payments']!.values()) if (one['status'] === 'pending_submission' && match(one)) {
      one['status'] = 'cancelled';
      tell('payments', 'cancelled', one.id);
    }
  }

  function act(kind: string, id: string, action: string): Row {
    const one = row(kind, id);
    const status = one['status'] as string;
    if (kind === 'billing_requests' && action === 'cancel') {
      // GUESS: the reference names no reason for a request that is done.
      if (status === 'fulfilled' || status === 'cancelled') throw state('cancellation_failed', 'The billing request cannot be cancelled');
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
    } else if (kind === 'mandates' && action === 'cancel') {
      if (status === 'cancelled') throw state('cancellation_failed', 'Already cancelled');
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
      cancelPayments((payment) => links(payment)['mandate'] === id);
      for (const sub of tables['subscriptions']!.values()) if (links(sub)['mandate'] === id && ['active', 'paused'].includes(sub['status'] as string)) {
        sub['status'] = 'cancelled';
        tell('subscriptions', 'cancelled', sub.id);
      }
    } else if (kind === 'payments' && action === 'cancel') {
      if (status !== 'pending_submission') throw state('cancellation_failed', 'Only a payment that has not been submitted can be cancelled');
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
    } else if (kind === 'subscriptions' && action === 'cancel') {
      if (status === 'cancelled' || status === 'finished') throw state('cancellation_failed', 'Already cancelled or finished');
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
    } else if (kind === 'subscriptions' && action === 'pause') {
      if (status === 'cancelled' || status === 'finished') throw state('subscription_already_ended', 'The subscription has ended');
      if (status === 'paused') throw state('subscription_cannot_be_paused', 'Already paused');
      one['status'] = 'paused';
      tell(kind, 'paused', id);
    } else if (kind === 'subscriptions' && action === 'resume') {
      if (status !== 'paused') throw state('subscription_not_paused', 'Not paused');
      one['_next'] = resumeAt(one);
      one['status'] = 'active';
      tell(kind, 'resumed', id);
    } else throw new Refused(404, 'invalid_api_usage', [{ reason: 'path_not_found', message: 'No such action' }]);
    return one;
  }

  function update(kind: string, id: string, body: Json): Row {
    const one = row(kind, id);
    if (kind !== 'subscriptions') throw new Error(`the fake updates no ${kind}`);
    checkFields(kind, body);
    for (const field of Object.keys(body)) if (!['amount', 'name', 'metadata', 'payment_reference', 'retry_if_possible'].includes(field)) throw invalid(field, 'cannot be changed');
    if (body['amount'] !== undefined && Number(body['amount']) !== one['amount']) {
      if (Number(one['_amended']) >= 10) throw state('number_of_subscription_amendments_exceeded', 'The amount has been changed 10 times');
      if (one['status'] === 'cancelled' || one['status'] === 'finished') throw state('subscription_already_ended', 'The subscription has ended');
      one['_amended'] = Number(one['_amended']) + 1;
      one['amount'] = Number(body['amount']);
      tell(kind, 'amended', id);
    }
    if (body['name'] !== undefined) one['name'] = body['name'];
    if (body['metadata'] !== undefined) one['metadata'] = body['metadata'];
    return one;
  }

  function listed(kind: string, query: URLSearchParams): Json {
    const filters: Readonly<Record<string, readonly string[]>> = {
      creditors: [], payments: ['subscription', 'mandate', 'status', 'customer'], subscriptions: ['mandate', 'customer', 'status'], refunds: ['payment', 'mandate'], events: ['resource_type', 'action', 'payment', 'subscription', 'mandate', 'billing_request', 'refund', 'include', 'created_at[gte]', 'created_at[gt]', 'created_at[lte]', 'created_at[lt]'],
    };
    for (const name of query.keys()) if (!['limit', 'after', 'before', ...filters[kind]!].includes(name)) throw new Refused(400, 'invalid_api_usage', [{ reason: 'invalid_filters', message: `${name} is not a filter here` }]);
    const limit = Number(query.get('limit') ?? 50);
    if (!(limit >= 1 && limit <= 500)) throw invalid('limit', 'must be between 1 and 500');
    const all: Row[] =
      kind === 'creditors'
        ? [{ id: 'CR0001', created_at: '2020-01-01T00:00:00.000Z', name: 'Hafenlicht Studio', can_create_refunds: settings.refunds, verification_status: 'successful', country_code: 'DE', links: {} }]
        : kind === 'events'
          ? events
          : [...tables[kind]!.values()];
    let rows = all.filter((one) => {
      for (const name of ['subscription', 'mandate', 'payment', 'billing_request', 'refund']) if (query.has(name) && links(one)[name] !== query.get(name)) return false;
      for (const name of ['resource_type', 'action', 'status']) if (query.has(name) && one[name] !== query.get(name)) return false;
      const made = Date.parse(one.created_at);
      return made >= Date.parse(query.get('created_at[gte]') ?? '1970-01-01') && made <= Date.parse(query.get('created_at[lte]') ?? '9999-12-31');
    });
    // Newest first, as every list is.
    rows = rows.map((one, index) => ({ one, index })).sort((a, b) => Date.parse(b.one.created_at) - Date.parse(a.one.created_at) || b.index - a.index).map(({ one }) => one);
    const from = query.has('after') ? rows.findIndex((one) => one.id === query.get('after')) + 1 : 0;
    const page = rows.slice(from, from + limit);
    const include = query.get('include');
    const more = from + limit < rows.length;
    return {
      [kind]: page.map((one) => (kind === 'creditors' || kind === 'events' ? one : shown(kind, one))),
      meta: { cursors: { before: null, after: more ? page.at(-1)!.id : null }, limit },
      ...(include === null ? {} : { linked: { [`${include}s`]: [...new Set(page.map((one) => links(one)[include]!))].map((id) => shown(`${include}s`, tables[`${include}s`]!.get(id)!)) } }),
    };
  }

  // ─── the door ────────────────────────────────────────────────────────────

  const http: PaymentHttpClient = async (url, init = {}) => {
    const address = new URL(url);
    const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([name, value]) => [name.toLowerCase(), value]));
    const method = init.method ?? 'GET';
    const body = init.body === undefined ? null : (JSON.parse(init.body) as Json);
    requests.push({ method, path: address.pathname, url, headers, body });
    const answer = (status: number, value: unknown) => ({ status, headers: { get: () => null }, text: async () => (value === undefined ? '' : JSON.stringify(value)) });
    if (address.origin !== host) throw new Error(`the wrong host was called: ${address.origin}`);
    if (down !== null && down.times > 0 && down.matches.test(`${method} ${address.pathname}`)) {
      down.times -= 1;
      if (down.status === 0) throw new Error('no answer');
      return answer(down.status, { error: { type: 'gocardless', code: down.status, message: 'Internal server error', errors: [{ reason: 'internal_server_error', message: 'Internal server error' }] } });
    }
    try {
      if (headers['gocardless-version'] !== '2015-07-06') throw new Refused(400, 'invalid_api_usage', [{ reason: 'missing_version_header', message: 'The version header is missing' }]);
      if (headers['authorization'] !== `Bearer ${options.token}`) throw new Refused(401, 'invalid_api_usage', [{ reason: 'access_token_not_found', message: 'The access token you have used is not a valid token' }], 'The access token you have used is not a valid token');
      if (method !== 'GET' && settings.readOnly) throw new Refused(403, 'invalid_api_usage', [{ reason: 'insufficient_permissions', message: 'Insufficient permissions' }], 'Insufficient permissions');
      catchUp();
      const [, kind = '', id, actions, action] = address.pathname.split('/').map(decodeURIComponent);
      if (method === 'GET' && id === undefined) return answer(200, listed(kind, address.searchParams));
      if (method === 'GET') return answer(200, { [kind]: shown(kind, row(kind, id!)) });
      const sent = (body?.[kind] ?? null) as Json | null;
      if (sent === null) throw new Refused(400, 'invalid_api_usage', [{ reason: 'invalid_document_structure', message: `The body must have a "${kind}" key` }]);
      if (method === 'PUT') return answer(200, { [kind]: shown(kind, update(kind, id!, sent)) });
      if (actions === 'actions') return answer(200, { [kind]: shown(kind, act(kind, id!, action!)) });
      const key = headers['idempotency-key'];
      if (key !== undefined) {
        if (key.length > 128) throw new Refused(400, 'invalid_api_usage', [{ reason: 'idempotency_key_too_long', message: 'Too long' }]);
        const before = keys.get(`${kind}:${key}`);
        if (before !== undefined) throw new Refused(409, 'invalid_state', [{ reason: 'idempotent_creation_conflict', message: 'A resource has already been created with this idempotency key', links: { conflicting_resource_id: before } }]);
      }
      const made = create(kind, sent);
      if (key !== undefined) keys.set(`${kind}:${key}`, made.id);
      return answer(201, { [kind]: shown(kind, made) });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      return answer(error.status, { error: { type: error.type, code: error.status, message: error.message, request_id: 'req-1', documentation_url: '', errors: error.errors } });
    }
  };

  const deliver = (batch: readonly Json[], secret = options.secret): WebhookDelivery => {
    const rawBody = JSON.stringify({ events: batch, meta: { webhook_id: next('WB') } });
    return { rawBody, headers: { 'webhook-signature': signatureOf(rawBody, secret), 'content-type': 'application/json' } };
  };

  return {
    http,
    requests,
    events,
    settings,
    deliver,
    row(kind: string, id: string): Json {
      catchUp();
      return shown(kind, row(kind, id));
    },
    rows(kind: string): Json[] {
      catchUp();
      return [...tables[kind]!.values()].map((one) => shown(kind, one));
    },
    catchUp,
    /** The payer finishes the page (or closes it with nothing set up). */
    finish(ref: string, outcome: 'succeeds' | 'fails' = 'succeeds'): void {
      const request = row('billing_requests', ref);
      if (outcome === 'fails') return;
      if (request['status'] !== 'pending') throw new Error(`the page is ${String(request['status'])}`);
      const mandate: Row = { id: next('MD'), created_at: at(), reference: 'HAFEN-1', status: 'pending_submission', scheme: (request['mandate_request'] as Json)['scheme'], next_possible_charge_date: dayText(options.instant === true ? now() : rolled(dayMs(dayText(now()))! + 4 * DAY_MS)), metadata: {}, links: { customer: next('CU'), creditor: 'CR0001' } };
      tables['mandates']!.set(mandate.id, mandate);
      tell('mandates', 'created', mandate.id);
      request['status'] = 'fulfilled';
      (request['mandate_request'] as Json)['links'] = { mandate: mandate.id };
      links(request)['mandate_request_mandate'] = mandate.id;
      tell('billing_requests', 'fulfilled', ref);
    },
    /** What the bank does with the next debits of a subscription (or with one payment). */
    bank(ref: string, outcome: 'confirmed' | 'failed'): void {
      // What is due by now was decided under the word before.
      catchUp();
      outcomes.set(ref, outcome);
    },
    /** A payment moves on by hand: taken back late, charged back, paid out. */
    move(ref: string, status: 'failed' | 'charged_back' | 'paid_out' | 'confirmed', action: string = status): Json {
      row('payments', ref)['status'] = status;
      return tell('payments', action, ref);
    },
    moveRefund(ref: string, status: string, action: string): Json {
      row('refunds', ref)['status'] = status;
      return tell('refunds', action, ref);
    },
    cancelMandate: (ref: string) => act('mandates', ref, 'cancel'),
    /** The day of a subscription's next debit. */
    nextDay: (ref: string): number => dayOf(row('subscriptions', ref), nextOf(row('subscriptions', ref))),
    /** GoCardless stops answering for a while. */
    fail(times: number, status = 500, matches = /./): void {
      down = { times, status, matches };
    },
    forgetKeys: () => keys.clear(),
    newest: (...refs: (string | null)[]): Json | null => events.filter((one) => refs.some((ref) => ref !== null && Object.values(links(one)).includes(ref))).at(-1) ?? null,
  };
}
