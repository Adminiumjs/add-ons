/**
 * A GOCARDLESS THAT LIVES IN A TEST, written from the API reference and
 * corrected against a sandbox account (`recorded.json` holds that account's
 * answers): the bodies, the fields it takes and refuses, the errors and their
 * reasons, and the slow life of a debit. Test only.
 *
 * It is strict where GoCardless is: a field the reference does not list, a
 * fourth key of metadata, a missing version header or an `app_fee` fails the
 * request, so a test that passes sent only what GoCardless documents. What
 * neither the reference nor the sandbox could show is marked GUESS.
 *
 * TIME. It reads the clock it is given and catches up on each request:
 *   - a debit can be taken 2 working days ahead by SEPA and 5 by Bacs, and a
 *     subscription's payment is made on the last day it can still be;
 *   - it goes to the bank once its day can no longer be reached, and is
 *     confirmed 2 days after it (GUESS, both: a sandbox moves money only when
 *     it is told to);
 *   - a day on a weekend moves to the Monday (bank holidays are left out).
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
  /** The balance is counted from what came in and went back, and began this far below nothing (pence or cents, in each currency). */
  owing?: number;
  readOnly?: boolean;
  /** What the bank does with a payment, by its place among all that were made. */
  outcome?: (payment: Row) => 'confirmed' | 'failed';
}

const UNITS: Readonly<Record<string, 'week' | 'month' | 'year'>> = { weekly: 'week', monthly: 'month', yearly: 'year' };
/** Working days between today and the first day a debit can be taken. */
const LEAD: Readonly<Record<string, number>> = { sepa_core: 2, bacs: 5 };
const CONFIRM = 2 * DAY_MS;
const LANGUAGES = ['da', 'de', 'en', 'es', 'fr', 'it', 'nl', 'nb', 'pt', 'sl', 'sv', 'cy'];

/** The working day a debit due on a day is taken. */
function rolled(at: number): number {
  const day = new Date(at).getUTCDay();
  return at + (day === 6 ? 2 : day === 0 ? 1 : 0) * DAY_MS;
}

/** The first day a debit asked for at a moment can be taken. */
function soonestOf(scheme: unknown, at: number): number {
  let day = dayMs(dayText(at))!;
  for (let left = LEAD[scheme as string]!; left > 0; ) {
    day += DAY_MS;
    if (rolled(day) === day) left -= 1;
  }
  return day;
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
  if (Object.keys(metadata).length > 3) throw new Refused(422, 'invalid_api_usage', [{ field: 'metadata', message: `No more than 3 properties are allowed; ${String(Object.keys(metadata).length)} were supplied.` }]);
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
  /** What a refund can come out of. */
  const funds = (currency: unknown): number => {
    if (options.owing === undefined) return settings.balance;
    const sum = (kind: string, statuses: readonly string[]) => [...tables[kind]!.values()].filter((one) => one['currency'] === currency && statuses.includes(one['status'] as string)).reduce((total, one) => total + Number(one['amount']), 0);
    return sum('payments', ['confirmed']) - sum('refunds', ['created', 'pending_submission', 'submitted', 'paid']) - options.owing;
  };
  let sequence = 0;
  const next = (prefix: string): string => `${prefix}${String((sequence += 1)).padStart(8, '0')}`;
  const at = () => new Date(now()).toISOString();

  const tables: Record<string, Map<string, Row>> = { billing_requests: new Map(), mandates: new Map(), subscriptions: new Map(), payments: new Map(), refunds: new Map() };
  const keys = new Map<string, string>();
  const events: Row[] = [];
  const requests: Sent[] = [];
  let down: { times: number; status: number; matches: RegExp } | null = null;
  const outcomes = new Map<string, 'confirmed' | 'failed'>();

  /** The cause GoCardless names, where it is not the resource and the action. */
  const CAUSES: Readonly<Record<string, string>> = { 'mandates active': 'mandate_activated', 'mandates transferred': 'bank_account_transferred', 'mandates failed': 'invalid_bank_details', 'mandates customer_approval_granted': 'customer_approval_granted', 'subscriptions customer_approval_granted': 'customer_approval_granted', 'subscriptions payment_created': 'payment_created', 'payments failed': 'refer_to_payer', 'payments charged_back': 'authorisation_disputed' };
  const single: Readonly<Record<string, string>> = { billing_requests: 'billing_request', mandates: 'mandate', subscriptions: 'subscription', payments: 'payment', refunds: 'refund' };
  function tell(kind: string, action: string, id: string, when = now(), more: Json = {}): Row {
    const event: Row = { id: next('EV'), created_at: new Date(when).toISOString(), resource_type: kind, action, details: { origin: 'gocardless', cause: CAUSES[`${kind} ${action}`] ?? `${single[kind]!}_${action}`, description: '' }, metadata: {}, links: { [single[kind]!]: id }, ...more };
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
    const payment: Row = { id: next('PM'), created_at: at(), amount: Number(body['amount']), amount_refunded: 0, currency: body['currency'], description: body['description'] ?? null, charge_date: dayText(day), status: row('mandates', mandate)['status'] === 'pending_customer_approval' ? 'pending_customer_approval' : 'pending_submission', scheme: row('mandates', mandate)['scheme'], metadata: body['metadata'] ?? {}, retry_if_possible: false, links: { mandate, creditor: 'CR0001', ...(subscription === null ? {} : { subscription }) } };
    tables['payments']!.set(payment.id, payment);
    tell('payments', 'created', payment.id);
    return payment;
  }

  /** The nominal days of a subscription, from its first one. */
  function dayOf(sub: Row, index: number): number {
    return rolled(later(dayMs(sub['start_date'])!, UNITS[sub['interval_unit'] as string]!, Number(sub['interval']) * index));
  }
  const nextOf = (sub: Row): number => sub['_next'] as number;
  /** What is left of a set number of payments. One that was made and stopped counts; one a pause passed over does not, and is made at the end. */
  const leftOf = (sub: Row): number => (sub['count'] === null ? Infinity : Number(sub['count']) - [...tables['payments']!.values()].filter((one) => links(one)['subscription'] === sub.id).length);

  function settle(payment: Row, when = now()): void {
    const outcome = outcomes.get(links(payment)['subscription'] ?? payment.id) ?? options.outcome?.(payment) ?? 'confirmed';
    payment['status'] = outcome;
    tell('payments', outcome, payment.id, when);
  }

  function catchUp(): void {
    for (const sub of tables['subscriptions']!.values()) {
      const scheme = tables['mandates']!.get(links(sub)['mandate']!)!['scheme'];
      while (sub['status'] === 'active' && leftOf(sub) > 0 && dayOf(sub, nextOf(sub)) <= soonestOf(scheme, now())) {
        const index = nextOf(sub);
        const payment = debit(links(sub)['mandate']!, { amount: sub['amount'], currency: sub['currency'], description: sub['name'] }, dayOf(sub, index), sub.id);
        sub['_next'] = index + 1;
        tell('subscriptions', 'payment_created', sub.id, now(), { links: { subscription: sub.id, payment: payment.id } });
      }
      // GUESS: with its last payment made it reads active for hours, at the least; `finished` comes by the day that payment is taken.
      if (sub['status'] === 'active' && leftOf(sub) <= 0 && dayOf(sub, nextOf(sub) - 1) <= now()) {
        sub['status'] = 'finished';
        tell('subscriptions', 'finished', sub.id);
      }
    }
    for (const payment of tables['payments']!.values()) {
      const day = dayMs(payment['charge_date'])!;
      if (payment['status'] === 'pending_submission' && day < soonestOf(payment['scheme'], now())) {
        payment['status'] = 'submitted';
        tell('payments', 'submitted', payment.id, Math.min(now(), day));
      }
      if (payment['status'] === 'submitted' && day + CONFIRM <= now()) settle(payment, day + CONFIRM);
    }
  }

  // ─── what an answer shows ────────────────────────────────────────────────

  function shown(kind: string, one: Row): Json {
    const out: Json = Object.fromEntries(Object.entries(one).filter(([key]) => !key.startsWith('_')));
    if (kind === 'mandates') out['next_possible_charge_date'] = ['cancelled', 'failed', 'expired'].includes(one['status'] as string) ? null : dayText(options.instant === true ? now() : soonestOf(one['scheme'], now()));
    if (kind === 'subscriptions') {
      const upcoming: Json[] = [];
      for (let index = nextOf(one); one['status'] === 'active' && upcoming.length < Math.min(10, leftOf(one)); index += 1) upcoming.push({ charge_date: dayText(dayOf(one, index)), amount: one['amount'] });
      out['upcoming_payments'] = upcoming;
      // A changed amount is forgotten by one that was cancelled, once a payment was made at the first.
      if (one['status'] === 'cancelled') out['amount'] = one['_first'];
      out['earliest_charge_date_after_resume'] = one['status'] === 'paused' ? dayText(dayOf(one, resumeAt(one))) : null;
    }
    return out;
  }

  /** A resumed subscription goes on at the next day of its old rhythm the bank can still make; one whose debit was made and stopped is not made again. */
  function resumeAt(sub: Row): number {
    let index = 0;
    const taken = [...tables['payments']!.values()].filter((one) => links(one)['subscription'] === sub.id).map((one) => dayMs(one['charge_date'])!);
    while (dayOf(sub, index) < soonestOf(row('mandates', links(sub)['mandate']!)['scheme'], now()) || taken.includes(dayOf(sub, index))) index += 1;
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
      if (['cancelled', 'fulfilled'].includes(request['status'] as string)) throw state('billing_request_must_be_pending', 'The billing request must be in a pending state to use this action');
      if (body['language'] !== undefined && !LANGUAGES.includes(body['language'] as string)) throw invalid('prefilled_language', `must be one of ${LANGUAGES.join(', ')}`);
      for (const field of ['redirect_uri', 'exit_uri']) if (/^(\[.*\]|[\d.]+)$/.test(new URL(body[field] as string).hostname)) throw invalid(field, 'must use a domain name, not an IP address');
      const id = next('BRF');
      return { id, created_at: at(), redirect_uri: body['redirect_uri'], exit_uri: body['exit_uri'], authorisation_url: `${pay}/billing/static/flow?id=${id}`, expires_at: new Date(now() + 7 * DAY_MS).toISOString(), session_token: null, links: { billing_request: request.id } };
    }
    if (kind === 'subscriptions' || kind === 'payments') {
      const mandate = row('mandates', linked['mandate'] ?? '');
      if (!['pending_customer_approval', 'pending_submission', 'submitted', 'active'].includes(mandate['status'] as string)) throw state('mandate_is_inactive', 'Mandate is failed, cancelled, expired or blocked');
      const soonest = options.instant === true ? dayMs(dayText(now()))! : soonestOf(mandate['scheme'], now());
      if (!Number.isSafeInteger(Number(body['amount'])) || Number(body['amount']) < 1) throw invalid('amount', 'must be greater than 0');
      if (Number(body['amount']) < 100) throw invalid('amount', 'is lower than the minimum permitted amount');
      if (body['currency'] !== (mandate['scheme'] === 'bacs' ? 'GBP' : 'EUR')) throw invalid('currency', `must be ${mandate['scheme'] === 'bacs' ? 'GBP' : 'EUR'} for a ${String(mandate['scheme'])} mandate`);
      if (kind === 'payments') {
        const day = body['charge_date'] === undefined ? soonest : dayMs(body['charge_date'])!;
        if (day < soonest) throw invalid('charge_date', "must be on or after mandate's next_possible_charge_date");
        const made = debit(mandate.id, body, rolled(day), null);
        if (options.instant === true && day <= now()) settle(made);
        return made;
      }
      if (UNITS[body['interval_unit'] as string] === undefined) throw invalid('interval_unit', 'must be weekly, monthly or yearly');
      const start = body['start_date'] === undefined ? soonest : dayMs(body['start_date'])!;
      if (start < soonest) throw invalid('start_date', "must be on or after mandate's next_possible_charge_date");
      const one: Row = { id: next('SB'), created_at: at(), amount: Number(body['amount']), currency: body['currency'], status: mandate['status'] === 'pending_customer_approval' ? 'pending_customer_approval' : 'active', name: body['name'] ?? null, start_date: dayText(start), end_date: null, interval: Number(body['interval'] ?? 1), interval_unit: body['interval_unit'], day_of_month: null, month: null, count: body['count'] ?? null, metadata: body['metadata'] ?? {}, links: { mandate: mandate.id }, _next: 0, _amended: 0, _first: Number(body['amount']) };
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
      // GUESS: an account whose refunds are off could not be asked.
      if (!settings.refunds) throw new Refused(403, 'invalid_api_usage', [{ reason: 'forbidden', message: 'Refunds are not enabled for this account' }], 'You do not have permission to perform this action');
      const payment = row('payments', linked['payment'] ?? '');
      if (!['confirmed', 'paid_out'].includes(payment['status'] as string)) throw state('refund_payment_invalid_state', 'The payment has not been collected');
      const amount = Number(body['amount']);
      if (amount > funds(payment['currency'])) throw new Refused(422, 'validation_failed', [{ reason: 'available_refund_amount_insufficient', message: 'It’s not possible to process this refund because you don’t have enough funds in EUR.', metadata: { available_refund_amount: funds(payment['currency']) } }], 'Validation failed');
      const left = Math.ceil((dayMs(payment['charge_date'])! + 7 * DAY_MS - dayMs(dayText(now()))!) / DAY_MS);
      if (settings.refundWait && left > 0) throw new Refused(422, 'invalid_api_usage', [{ reason: 'feature_disabled', message: `This refund cannot be issued as the 7 calendar days fraud prevention period has not yet passed. Please try again in ${String(left)} calendar days.`, metadata: { no_of_days_until_refund_possible: left } }]);
      const back = Number(payment['amount_refunded']) + amount;
      if (Number(body['total_amount_confirmation']) !== back) throw state('total_amount_confirmation_invalid', 'The total does not match');
      if (back > Number(payment['amount'])) throw invalid('amount', 'must not exceed the payment');
      if ([...tables['refunds']!.values()].filter((one) => links(one)['payment'] === payment.id).length >= 5) throw state('number_of_refunds_exceeded', 'Too many refunds');
      payment['amount_refunded'] = back;
      const one: Row = { id: next('RF'), created_at: at(), amount, currency: payment['currency'], status: 'created', reference: null, metadata: body['metadata'] ?? {}, links: { payment: payment.id } };
      tables[kind]!.set(one.id, one);
      tell(kind, 'created', one.id);
      return one;
    }
    throw new Error(`the fake has no ${kind}`);
  }

  function cancelPayments(match: (one: Row) => boolean, cause: string): void {
    for (const one of tables['payments']!.values()) if (one['status'] === 'pending_submission' && match(one)) {
      one['status'] = 'cancelled';
      tell('payments', 'cancelled', one.id, now(), { details: { origin: 'bank', cause, description: '' } });
    }
  }

  /** A mandate that is gone takes its subscriptions and its waiting payments with it (a few seconds later, at GoCardless). */
  function lose(id: string, action: string): void {
    row('mandates', id)['status'] = action;
    tell('mandates', action, id);
    const cause = CAUSES[`mandates ${action}`] ?? `mandate_${action}`;
    cancelPayments((payment) => links(payment)['mandate'] === id, cause);
    for (const sub of tables['subscriptions']!.values()) if (links(sub)['mandate'] === id && ['active', 'paused', 'pending_customer_approval'].includes(sub['status'] as string)) {
      sub['status'] = 'cancelled';
      tell('subscriptions', 'cancelled', sub.id, now(), { details: { origin: 'bank', cause, description: '' } });
    }
  }

  function act(kind: string, id: string, action: string): Row {
    const one = row(kind, id);
    const status = one['status'] as string;
    if (kind === 'billing_requests' && action === 'cancel') {
      if (status === 'fulfilled') throw state('billing_request_is_already_fulfilled', 'Billing request cannot be modified as it has already been fulfilled');
      if (status === 'cancelled') return one;
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
    } else if (kind === 'mandates' && action === 'cancel') {
      if (status === 'cancelled') throw state('cancellation_failed', 'Cancellation failed');
      lose(id, 'cancelled');
    } else if (kind === 'payments' && action === 'cancel') {
      if (status !== 'pending_submission' && status !== 'pending_customer_approval') throw state('cancellation_failed', 'Only a payment that has not been submitted can be cancelled');
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
    } else if (kind === 'payments' && action === 'retry') {
      // One that came back after it was paid may be asked for again; one the payer's bank took back may not.
      if (status !== 'failed') throw state('retry_failed', 'Only failed payments can be retried');
      if (!events.some((event) => links(event)['payment'] === id && event['action'] === 'confirmed')) throw state('retry_failed', 'Payment will be retried automatically');
      one['status'] = 'pending_submission';
      one['charge_date'] = dayText(soonestOf(one['scheme'], now()));
      tell(kind, 'resubmission_requested', id, now(), { details: { origin: 'api', cause: 'payment_retried', description: '' } });
    } else if (kind === 'subscriptions' && action === 'cancel') {
      // GUESS for `finished`: only one that still read active could be asked.
      if (status === 'cancelled' || status === 'finished') throw state('cancellation_failed', 'Cancellation failed');
      one['status'] = 'cancelled';
      tell(kind, 'cancelled', id);
    } else if (kind === 'subscriptions' && action === 'pause') {
      if (status !== 'active' && status !== 'paused') throw state('subscription_already_ended', 'Subscription has already ended');
      if (leftOf(one) <= 0) throw state('subscription_already_ended', 'Subscription has already ended');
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
    if (kind === 'mandates') {
      if (Object.keys(body).some((field) => field !== 'metadata')) throw invalid('mandates', 'takes metadata only');
      checkFields('payments', body);
      one['metadata'] = body['metadata'];
      return one;
    }
    if (kind !== 'subscriptions') throw new Error(`the fake updates no ${kind}`);
    checkFields(kind, body);
    for (const field of Object.keys(body)) if (!['amount', 'name', 'metadata', 'payment_reference', 'retry_if_possible'].includes(field)) throw invalid(field, 'cannot be changed');
    // One that is paused takes no change at all, its metadata included; one with its last payment made neither.
    if (['paused', 'cancelled', 'pending_customer_approval'].includes(one['status'] as string)) throw state('subscription_not_active', 'Subscription not active');
    if (one['status'] === 'finished' || leftOf(one) <= 0) throw state('subscription_already_ended', 'Subscription has already ended');
    if (body['amount'] !== undefined && Number(body['amount']) !== one['amount']) {
      if (Number(one['_amended']) >= 10) throw state('number_of_subscription_amendments_exceeded', 'A maximum of ten amount amendments can be created against a subscription');
      if (nextOf(one) === 0) one['_first'] = Number(body['amount']);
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
      if (query.has('customer') && links(tables['mandates']!.get(links(one)['mandate']!)!)['customer'] !== query.get('customer')) return false;
      for (const name of ['subscription', 'mandate', 'payment', 'billing_request', 'refund']) if (query.has(name) && (links(one)[name] !== query.get(name) || (kind === 'events' && one['resource_type'] !== `${name}s`))) return false;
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
      if (method === 'GET' && kind === 'balances') {
        if (address.searchParams.get('creditor') !== 'CR0001') throw invalid('creditor', 'must be given');
        return answer(200, { balances: ['GBP', 'EUR'].flatMap((currency) => [{ balance_type: 'pending_payouts', amount: 0, currency }, { balance_type: 'confirmed_funds', amount: funds(currency), currency }]) });
      }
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

  /** GoCardless' own scenario simulators, the ones the sandbox script asks for: the states and events a sandbox went through. */
  function simulate(name: string, ref: string): void {
    catchUp();
    const kind = name.startsWith('mandate') ? 'mandates' : name.startsWith('refund') ? 'refunds' : 'payments';
    const one = row(kind, ref);
    const from = (...allowed: string[]): void => {
      if (!allowed.includes(one['status'] as string)) throw state('scenario_simulator_incompatible_with_resource', `Simulator only supports ${kind} in states: [${allowed.join(', ')}]`);
    };
    const through = (...steps: string[]): void => {
      for (const step of steps) {
        one['status'] = step;
        tell(kind, step, ref);
      }
    };
    if (kind === 'refunds') {
      from('created', 'pending_submission', 'submitted', 'paid');
      through(name === 'refund_paid' ? 'paid' : 'bounced');
    } else if (kind === 'payments') {
      if (name === 'payment_late_failure' && one['status'] === 'paid_out') return through('failed');
      // (Time passes at once here, so a debit may have gone to the bank already.)
      from('pending_submission', 'submitted');
      const steps: Readonly<Record<string, string[]>> = { payment_confirmed: ['confirmed'], payment_paid_out: ['confirmed', 'paid_out'], payment_failed: ['failed'], payment_late_failure: ['confirmed', 'failed'], payment_charged_back: ['confirmed', 'paid_out', 'charged_back'] };
      through(...(one['status'] === 'submitted' ? [] : ['submitted']), ...steps[name]!);
    } else if (name === 'mandate_activated') through('submitted', 'active');
    else if (name === 'mandate_transferred') {
      through('submitted', 'active');
      tell('mandates', 'transferred', ref);
    } else lose(ref, name.replace('mandate_', ''));
  }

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
    simulate,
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
    finish(ref: string, outcome: 'succeeds' | 'fails' | 'second signature' = 'succeeds'): void {
      const request = row('billing_requests', ref);
      if (outcome === 'fails') return;
      if (request['status'] !== 'pending') throw new Error(`the page is ${String(request['status'])}`);
      const mandate: Row = { id: next('MD'), created_at: at(), reference: 'HAFEN-1', status: outcome === 'second signature' ? 'pending_customer_approval' : 'pending_submission', scheme: (request['mandate_request'] as Json)['scheme'], metadata: {}, links: { customer: next('CU'), creditor: 'CR0001' } };
      tables['mandates']!.set(mandate.id, mandate);
      tell('mandates', 'created', mandate.id);
      request['status'] = 'fulfilled';
      (request['mandate_request'] as Json)['links'] = { mandate: mandate.id };
      links(request)['mandate_request_mandate'] = mandate.id;
      tell('billing_requests', 'fulfilled', ref);
    },
    /** GoCardless gives a mandate another id: the subscription goes with it, what was paid stays with the old one (GUESS: no sandbox can be made to). */
    replace(ref: string): string {
      const old = row('mandates', ref);
      const mandate: Row = { ...old, id: next('MD'), created_at: at(), metadata: { ...(old['metadata'] as Json) }, links: { ...links(old) } };
      tables['mandates']!.set(mandate.id, mandate);
      old['status'] = 'cancelled';
      for (const one of tables['subscriptions']!.values()) if (links(one)['mandate'] === ref) links(one)['mandate'] = mandate.id;
      tell('mandates', 'replaced', ref, now(), { links: { mandate: ref, new_mandate: mandate.id } });
      return mandate.id;
    },
    /** The second person signs too. */
    approve(ref: string): void {
      row('mandates', ref)['status'] = 'pending_submission';
      tell('mandates', 'customer_approval_granted', ref);
      for (const one of tables['payments']!.values()) if (links(one)['mandate'] === ref && one['status'] === 'pending_customer_approval') one['status'] = 'pending_submission';
      for (const one of tables['subscriptions']!.values()) if (links(one)['mandate'] === ref && one['status'] === 'pending_customer_approval') {
        one['status'] = 'active';
        tell('subscriptions', 'customer_approval_granted', one.id);
      }
      catchUp();
    },
    /** What the bank does with the next debits of a subscription (or with one payment). */
    bank(ref: string, outcome: 'confirmed' | 'failed'): void {
      // What is due by now was decided under the word before.
      catchUp();
      outcomes.set(ref, outcome);
    },
    /** A payment moves on by hand: taken back late, charged back, paid out. */
    move(ref: string, status: 'failed' | 'charged_back' | 'paid_out' | 'confirmed', action: string = status): Row {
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
