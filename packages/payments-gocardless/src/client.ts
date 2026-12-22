/**
 * ONE GOCARDLESS CLIENT, SHARED BY THE TWO HALVES.
 *
 * The payment half and the memberships half talk to the same account with the
 * same access token and hear the same webhook. What they share is here: the
 * request and how a refusal reads, a create that is safe to send twice, the
 * creditor, refunds, a delivery's signature and the events list.
 *
 * The token is a header of a request and nothing else: it is not kept past
 * the call it was handed in for, not returned, not logged, not in a message.
 */

import { createHash } from 'node:crypto';

import {
  providerError,
  type CredentialCheck,
  type PaymentHttpResponse,
  type PaymentProviderContext,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type RefundStatus,
  type WebhookDelivery,
} from '@adminium/add-on-host/contracts';

import { decimalOf, readMinor, toMinor } from './money.ts';
import { signatureMatches } from './signature.ts';
import { DAY_MS, dayText } from './terms.ts';
import { API_VERSION, EVENT_AGAIN_MS, EVENT_DELAY_MS, EVENT_PAGES, EVENTS_NAMED, EVENTS_PAGE, GOCARDLESS_HOSTS, IDEMPOTENCY_KEY_MAX, META, PATHS, REFUND_WAIT_DAYS, REFUNDS_MAX, RETRIED_WITHIN_MS, SIGNATURE_HEADER, TOKEN_PREFIX, type GocardlessHosts } from './wire.ts';

export type Json = Record<string, unknown>;

export const isError = (value: unknown): value is ProviderError => typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false;
export const asObject = (value: unknown): Json | null => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null);
export const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(asObject).filter((one): one is Json => one !== null) : []);
export const text = (value: unknown): string | null => (typeof value === 'string' && value !== '' ? value : null);
export const linkOf = (body: Json | null, name: string): string | null => text(asObject(body?.['links'])?.[name]);
export const metaOf = (body: Json | null, name: string): string | null => text(asObject(body?.['metadata'])?.[name]);
/** GoCardless sends a payer back to a name only: an Adminium opened by an IP address is told so before anything is made. */
export function noWayBack(...addresses: string[]): ProviderError | null {
  const bare = addresses.some((one) => {
    try {
      return /^(\[.*\]|[\d.]+)$/.test(new URL(one).hostname);
    } catch {
      return false;
    }
  });
  return bare ? providerError('INVALID_REQUEST', 'GoCardless sends people back to a domain name only, not to an IP address. Open Adminium under a name.') : null;
}
/** A moment GoCardless wrote, as epoch ms, or null. */
export function momentOf(value: unknown): number | null {
  const at = Date.parse(text(value) ?? '');
  return Number.isNaN(at) ? null : at;
}

/** What GoCardless said no with, beside the refusal the engine reads: never put in an answer. */
export interface Refusal {
  readonly error: ProviderError;
  readonly status: number;
  readonly reasons: readonly string[];
  /** The resource an idempotency key already made. */
  readonly conflicting: string | null;
  /** The days until a payment can be refunded, where that is why it was refused. */
  readonly refundIn: number | null;
}

export type Method = 'GET' | 'POST' | 'PUT';

/** A list's answer: its rows, what was included with them, and whether more wait. */
interface Page {
  rows: Json[];
  linked: Json;
  after: string | null;
}

export interface GocardlessClient {
  readonly live: boolean;
  readonly hosts: GocardlessHosts;
  readonly now: () => number;
  /** The named resource of a 2xx answer, or the refusal. */
  call(method: Method, path: string, envelope: string, body?: Json, key?: string): Promise<Json | Refusal>;
  /** The same, a refusal as the engine reads one. */
  request(method: Method, path: string, envelope: string, body?: Json, key?: string): Promise<Json | ProviderError>;
  /** Makes a resource once per key: a key used before answers the resource it made. */
  create(path: string, envelope: string, body: Json, key: string): Promise<{ made: Json; again: boolean } | Refusal>;
  /** Every row of a list, newest first, up to `pages` pages. */
  all(path: string, envelope: string, query: Readonly<Record<string, string>>, pages?: number): Promise<Json[] | ProviderError>;
  /** The account's own creditor: whose name the debit carries, and whether refunds are switched on. */
  creditor(): Promise<{ id: string; refunds: boolean; several: boolean } | ProviderError>;
  check(): Promise<CredentialCheck | ProviderError>;
  /** Refused with words, while refunds are off: money that cannot be given back is not taken. */
  ready(): Promise<{ creditor: string | null } | ProviderError>;
  refund(input: RefundInput): Promise<RefundState | ProviderError>;
  refundStatus(ref: string): Promise<RefundState | ProviderError>;
  /** The events of a delivery whose signature verifies. */
  verified(delivery: WebhookDelivery): Promise<Json[] | ProviderError>;
  missed<T extends { eventId: string; occurredAt: number }>(
    cursor: string | null,
    kinds: readonly { type: string; include?: string }[],
    read: (event: Json, linked: Json | null) => Promise<T | null | ProviderError>,
  ): Promise<{ ok: true; events: T[]; cursor: string | null; more: boolean } | ProviderError>;
  /** Whether a payment was asked for again after it had failed: one list for as long as this client lives. */
  retried(ref: string): Promise<boolean | ProviderError>;
  payUrl(flow: Json): string | ProviderError;
}

export const isRefusal = (value: unknown): value is Refusal => typeof value === 'object' && value !== null && isError((value as { error?: unknown }).error);
const plain = <T>(value: T | Refusal): T | ProviderError => (isRefusal(value) ? value.error : (value as T));

export const REFUNDS_OFF = 'Refunds are switched off in your GoCardless account. Switch them on there (GoCardless support can do it for you), then try again.';

/** An idempotency key as GoCardless takes one: a longer one is its own fingerprint. */
export const keyText = (key: string): string => (key.length <= IDEMPOTENCY_KEY_MAX ? key : `sha256:${createHash('sha256').update(key).digest('hex')}`);

const REFUND_STATUSES: Readonly<Record<string, RefundStatus>> = {
  created: 'pending',
  pending_submission: 'pending',
  submitted: 'pending',
  paid: 'succeeded',
  cancelled: 'cancelled',
  bounced: 'failed',
  funds_returned: 'failed',
};

export function createClient(context: PaymentProviderContext, options: { now: () => number }): GocardlessClient {
  const { now } = options;
  const hosts = GOCARDLESS_HOSTS[context.mode];
  const live = context.mode === 'live';
  const token = context.credentials['access_token'] ?? '';
  const secret = context.credentials['webhook_secret'] ?? '';

  function scrub(message: string): string {
    let out = message.replace(/Bearer\s+\S+/gi, 'Bearer [a token]').replace(/\b(?:live|sandbox)_[A-Za-z0-9_-]{8,}/g, '[a token]');
    for (const value of [token, secret]) if (value.length >= 6) out = out.split(value).join('[a saved secret]');
    return out.slice(0, 2000);
  }

  function refusalOf(status: number, body: Json | null): Refusal {
    const error = asObject(body?.['error']);
    const errors = list(error?.['errors']);
    const reasons = errors.map((one) => text(one['reason'])).filter((one): one is string => one !== null);
    const said = [text(error?.['message']) ?? `GoCardless answered ${String(status)}.`, ...errors.map((one) => [text(one['field']), text(one['message'])].filter((part) => part !== null).join(' '))]
      .filter((one) => one !== '')
      .slice(0, 6);
    const message = scrub([...new Set(said)].join(' '));
    const conflicting = errors.map((one) => text(asObject(one['links'])?.['conflicting_resource_id'])).find((one) => one !== null) ?? null;
    const refundIn = errors.map((one) => readMinor(asObject(one['metadata'])?.['no_of_days_until_refund_possible'])).find((one) => one !== null) ?? null;
    const make = (code: ProviderError['code'], retryable = false): Refusal => ({ error: providerError(code, message, retryable), status, reasons, conflicting, refundIn });
    if (status === 401) return make('CREDENTIALS_REFUSED');
    if (status === 403) return make('PERMISSION_MISSING');
    if (status === 404 || status === 410) return make('NOT_FOUND');
    if (status === 429) return make('RATE_LIMITED', true);
    if (status >= 500) return make('UNAVAILABLE', true);
    return make('INVALID_REQUEST');
  }
  const away = (message: string): Refusal => ({ error: providerError('UNAVAILABLE', message, true), status: 0, reasons: [], conflicting: null, refundIn: null });
  const no = (code: ProviderError['code'], message: string): Refusal => ({ error: providerError(code, message), status: 0, reasons: [], conflicting: null, refundIn: null });

  async function exchange(method: Method, path: string, body?: Json, key?: string): Promise<Json | Refusal> {
    if (token === '') return no('CREDENTIALS_REFUSED', `No access token is saved for ${context.mode} payments.`);
    if (token.startsWith(TOKEN_PREFIX[live ? 'test' : 'live'])) return no('MODE_MISMATCH', live ? 'This is a sandbox access token. Live payments need one from your live account.' : 'This is a live access token. Test payments need one from your sandbox account.');
    let response: PaymentHttpResponse;
    try {
      response = await context.http(`${hosts.api}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          'gocardless-version': API_VERSION,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
          ...(key === undefined ? {} : { 'idempotency-key': keyText(key) }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      return away('GoCardless could not be reached.');
    }
    const raw = await response.text();
    let parsed: Json | null = null;
    if (raw !== '') {
      try {
        parsed = asObject(JSON.parse(raw));
      } catch {
        if (response.status >= 200 && response.status < 300) return away('GoCardless answered with something that is not JSON.');
      }
    }
    if (response.status < 200 || response.status >= 300) return refusalOf(response.status, parsed);
    return parsed ?? {};
  }

  async function call(method: Method, path: string, envelope: string, body?: Json, key?: string): Promise<Json | Refusal> {
    const answer = await exchange(method, path, body === undefined ? undefined : { [envelope]: body }, key);
    if (isRefusal(answer)) return answer;
    return asObject(answer[envelope]) ?? no('UNAVAILABLE', 'GoCardless sent an answer Adminium cannot read.');
  }
  const request: GocardlessClient['request'] = async (...asked) => plain(await call(...asked));

  const create: GocardlessClient['create'] = async (path, envelope, body, key) => {
    const made = await call('POST', path, envelope, body, key);
    if (!isRefusal(made)) return { made, again: false };
    if (!made.reasons.includes('idempotent_creation_conflict') || made.conflicting === null) return made;
    const found = await call('GET', `${path}/${encodeURIComponent(made.conflicting)}`, envelope);
    return isRefusal(found) ? found : { made: found, again: true };
  };

  async function page(path: string, envelope: string, query: Readonly<Record<string, string>>): Promise<Page | ProviderError> {
    const answer = await exchange('GET', `${path}?${new URLSearchParams(query).toString()}`);
    if (isRefusal(answer)) return answer.error;
    return { rows: list(answer[envelope]), linked: asObject(answer['linked']) ?? {}, after: text(asObject(asObject(answer['meta'])?.['cursors'])?.['after']) };
  }

  const all: GocardlessClient['all'] = async (path, envelope, query, pages = 20) => {
    const rows: Json[] = [];
    let after: string | null = null;
    for (let at = 0; at < pages; at += 1) {
      const got: Page | ProviderError = await page(path, envelope, { limit: '500', ...query, ...(after === null ? {} : { after }) });
      if (isError(got)) return got;
      rows.push(...got.rows);
      after = got.after;
      if (after === null || got.rows.length === 0) break;
    }
    return rows;
  };

  // ─── the account ─────────────────────────────────────────────────────────

  const creditor: GocardlessClient['creditor'] = async () => {
    const rows = await all(PATHS.creditors, 'creditors', { limit: '50' }, 1);
    if (isError(rows)) return rows;
    // Newest first: the account's own is the first it ever had.
    const own = rows.at(-1);
    const ref = text(own?.['id']);
    if (own === undefined || ref === null) return providerError('UNAVAILABLE', 'GoCardless did not say whose account this is.');
    return { id: ref, refunds: own['can_create_refunds'] === true, several: rows.length > 1 };
  };

  const check: GocardlessClient['check'] = async () => {
    const own = await creditor();
    if (isError(own)) return own;
    // A token that may only read is told apart by asking it to end a page that does not exist: nothing can come of it.
    const write = await call('POST', PATHS.requestCancel('BRQ000ADMINIUMCHECK'), 'billing_requests', {});
    const readOnly = isRefusal(write) && write.status === 403;
    return {
      ok: true,
      accountId: own.id.slice(0, 255),
      livemode: live,
      missing: [...(readOnly ? ['Read-write access (make the access token again with it)'] : []), ...(own.refunds ? [] : ['Refunds (switch them on in GoCardless: a member who withdraws must get their money back)'])],
    };
  };

  const ready: GocardlessClient['ready'] = async () => {
    const own = await creditor();
    if (isError(own)) return own;
    if (!own.refunds) return providerError('PERMISSION_MISSING', REFUNDS_OFF);
    return { creditor: own.several ? own.id : null };
  };

  // ─── refunds ─────────────────────────────────────────────────────────────

  function refundOf(body: Json, paymentRef?: string): RefundState | ProviderError {
    const ref = text(body['id']);
    const minor = readMinor(body['amount']);
    const currency = text(body['currency'])?.toUpperCase() ?? null;
    const status = REFUND_STATUSES[text(body['status']) ?? 'created'];
    const payment = linkOf(body, 'payment') ?? paymentRef ?? null;
    if (ref === null || minor === null || currency === null || status === undefined || payment === null) return providerError('UNAVAILABLE', 'GoCardless sent a refund Adminium cannot read.');
    return {
      ok: true,
      ref,
      paymentRef: payment,
      status,
      amount: decimalOf(minor),
      currency,
      failureMessage: status === 'failed' ? 'The refund did not reach the payer’s bank account, and the money came back to you.' : status === 'cancelled' ? 'The refund was cancelled in GoCardless.' : null,
    };
  }

  /** Why GoCardless refused a refund, in words that say what to do. */
  async function whyNoRefund(refused: Refusal): Promise<ProviderError> {
    const { reasons, error, status, refundIn } = refused;
    const said = (message: string): ProviderError => providerError('REFUND_REFUSED', message);
    if (error.retryable || status === 401 || status === 0) return error;
    if (reasons.includes('available_refund_amount_insufficient')) return said('Your GoCardless balance is lower than this refund. Try again once more payments have come in, or give the money back by bank transfer.');
    if (reasons.includes('number_of_refunds_exceeded')) return said(`GoCardless refunds one payment ${String(REFUNDS_MAX)} times at most.`);
    if (reasons.includes('refund_is_unreachable')) return said('The payer’s bank account cannot be reached any more. Give the money back by bank transfer.');
    if (reasons.includes('refund_payment_invalid_state')) return said('GoCardless has not collected this payment, or it came back, so there is nothing to refund.');
    if (refundIn !== null) return said(`GoCardless refunds a payment once ${String(REFUND_WAIT_DAYS)} days have passed since it was charged. Try again from ${dayText(now() + refundIn * DAY_MS)}.`);
    const own = await creditor();
    if (!isError(own) && !own.refunds) return said(REFUNDS_OFF);
    return said(error.providerMessage);
  }

  const refund: GocardlessClient['refund'] = async (input) => {
    const money = toMinor(input.amount, input.currency);
    if (isError(money)) return money;
    const amount = Number(money.minor);
    const payment = await request('GET', PATHS.payment(input.paymentRef), 'payments');
    if (isError(payment)) return payment;
    const taken = readMinor(payment['amount']);
    const back = readMinor(payment['amount_refunded']) ?? 0;
    if (taken === null || text(payment['currency'])?.toUpperCase() !== money.currency) return providerError('REFUND_REFUSED', 'A refund is made in the currency that was paid.');
    // Asked before with the same key (an answer that got lost): the refund it made, found by its mark, before anything is judged again.
    const mark = createHash('sha256').update(input.idempotencyKey).digest('hex');
    const before = await all(PATHS.refunds, 'refunds', { payment: input.paymentRef }, 1);
    if (isError(before)) return before;
    const same = before.find((one) => metaOf(one, META.owner) === mark);
    if (same !== undefined) return refundOf(same, input.paymentRef);
    if (back + amount > taken) return providerError('REFUND_REFUSED', 'This is more than is left of the payment.');
    const made = await create(PATHS.refunds, 'refunds', { amount, total_amount_confirmation: back + amount, links: { payment: input.paymentRef }, metadata: { [META.owner]: mark } }, `refund:${input.idempotencyKey}`);
    return isRefusal(made) ? whyNoRefund(made) : refundOf(made.made, input.paymentRef);
  };

  const refundStatus: GocardlessClient['refundStatus'] = async (ref) => {
    const body = await request('GET', PATHS.refund(ref), 'refunds');
    return isError(body) ? body : refundOf(body);
  };

  // ─── events ──────────────────────────────────────────────────────────────

  const verified: GocardlessClient['verified'] = async (delivery) => {
    if (secret === '') return providerError('SIGNATURE_INVALID', `No webhook secret is saved for ${context.mode} payments.`);
    if (!signatureMatches(delivery.rawBody, delivery.headers[SIGNATURE_HEADER], secret)) return providerError('SIGNATURE_INVALID', 'The signature does not match this webhook endpoint.');
    let events: Json[] = [];
    try {
      events = list(asObject(JSON.parse(delivery.rawBody))?.['events']);
    } catch {
      return providerError('INVALID_REQUEST', 'The delivery is not JSON.');
    }
    return events.length === 0 ? providerError('INVALID_REQUEST', 'The delivery holds no event.') : events;
  };

  /**
   * Events are listed newest first, a kind at a time. An event may appear in
   * the list later than its own time says, so each look starts some minutes
   * before the newest event told, and the cursor names the ones told since
   * then: `<from>|<told at from>|<names>`. When they are too many to name, it
   * starts later, up to that newest moment itself; of one moment with more
   * events than that, the last id told says how far it was read. A first call
   * goes back three days. Where one call cannot read them all, it reads a
   * shorter time instead: the cursor never moves past an event not read.
   */
  const NAME = 6;
  const nameOf = (id: string): string => createHash('sha256').update(id).digest('base64url').slice(0, NAME);
  /** Where the next look starts, after the ones told so far. */
  const cursorAfter = (told: readonly { id: string; at: number }[], since: number): string => {
    const newest = told.at(-1)!;
    const first = told.at(-1 - EVENTS_NAMED)?.at ?? -Infinity;
    if (first === newest.at) return `${new Date(newest.at).toISOString()}|${newest.id}|`;
    const from = Math.max(newest.at - EVENT_AGAIN_MS, first + 1, since);
    return `${new Date(from).toISOString()}||${told.filter((one) => one.at >= from).map((one) => nameOf(one.id)).join('')}`;
  };
  const missed: GocardlessClient['missed'] = async (cursor, kinds, read) => {
    const [since, upTo = '', names = ''] = cursor === null ? [new Date(now() - 3 * DAY_MS).toISOString()] : cursor.split('|', 3);
    const sinceMs = Date.parse(since ?? '');
    if (Number.isNaN(sinceMs)) return providerError('INVALID_REQUEST', 'The sweep cursor is not a time.');
    const named = new Set(names.match(new RegExp(`.{${String(NAME)}}`, 'g')) ?? []);
    const isTold = (one: { id: string; at: number }): boolean => (upTo !== '' && one.at === sinceMs && one.id <= upTo) || named.has(nameOf(one.id));
    /** Every event of the wanted kinds from the cursor to `until`; null when there are more than one call reads. */
    const window = async (until: number): Promise<{ event: Json; linked: Json | null; id: string; at: number }[] | null | ProviderError> => {
      const found: { event: Json; linked: Json | null; id: string; at: number }[] = [];
      for (const kind of kinds) {
        let after: string | null = null;
        let pages = 0;
        do {
          if (pages === EVENT_PAGES) return null;
          const got: Page | ProviderError = await page(PATHS.events, 'events', {
            resource_type: kind.type,
            'created_at[gte]': new Date(sinceMs).toISOString(),
            'created_at[lte]': new Date(until).toISOString(),
            limit: String(EVENTS_PAGE),
            ...(kind.include === undefined ? {} : { include: kind.include }),
            ...(after === null ? {} : { after }),
          });
          if (isError(got)) return got;
          const included = list(got.linked[kind.type]);
          for (const event of got.rows) {
            const id = text(event['id']);
            const at = momentOf(event['created_at']);
            if (id === null || at === null || at < sinceMs) continue;
            const about = kind.include === undefined ? null : linkOf(event, kind.include);
            found.push({ event, linked: included.find((one) => about !== null && one['id'] === about) ?? null, id, at });
          }
          after = got.rows.length === 0 ? null : got.after;
          pages += 1;
        } while (after !== null);
      }
      return found;
    };
    // An event still being written is left for the next look.
    const end = Math.max(sinceMs, now() - EVENT_DELAY_MS);
    let until = end;
    let found = await window(until);
    for (let tries = 0; found === null && tries < 6; tries += 1) {
      until = sinceMs + Math.floor((until - sinceMs) / 8);
      found = await window(until);
    }
    if (found === null) return providerError('UNAVAILABLE', 'More events wait at GoCardless than one look can read.', true);
    if (isError(found)) return found;
    const order = (a: { id: string; at: number }, b: { id: string; at: number }): number => a.at - b.at || (a.id === b.id ? 0 : a.id < b.id ? -1 : 1);
    found.sort(order);
    const untold = found.filter((one) => !isTold(one));
    const kept = untold.slice(0, 200);
    const events = [];
    for (const one of kept) {
      const told = await read(one.event, one.linked);
      if (isError(told)) {
        // GoCardless went away half way: what was read stands, and the rest is read next time.
        if (told.retryable) return told;
        continue;
      }
      if (told !== null) events.push(told);
    }
    const newest = kept.at(-1);
    let next = cursor;
    if (newest !== undefined) {
      // One that appeared late moves nothing back: what was told after it stays told.
      next = cursorAfter(found.filter((one) => isTold(one) || order(one, newest) <= 0), sinceMs);
    } else if (until < end) {
      // A shorter window with nothing new in it: the next look starts where it stopped.
      next = `${new Date(until + 1).toISOString()}||`;
    }
    return { ok: true, events, cursor: next, more: kept.length < untold.length || until < end };
  };

  let again: Promise<Json[] | ProviderError> | null = null;
  const retried: GocardlessClient['retried'] = async (ref) => {
    again ??= all(PATHS.events, 'events', { resource_type: 'payments', action: 'resubmission_requested', 'created_at[gte]': new Date(now() - RETRIED_WITHIN_MS).toISOString() });
    const events = await again;
    if (!isError(events)) return events.some((one) => linkOf(one, 'payment') === ref);
    again = null;
    return events;
  };

  function payUrl(flow: Json): string | ProviderError {
    const url = text(flow['authorisation_url']);
    let host = '';
    try {
      const parsed = new URL(url ?? '');
      host = parsed.protocol === 'https:' ? parsed.host : '';
    } catch {
      host = '';
    }
    return url !== null && host === hosts.pay ? url : providerError('UNAVAILABLE', `GoCardless sent a page outside ${hosts.pay}.`);
  }

  return { live, hosts, now, call, request, create, all, creditor, check, ready, refund, refundStatus, verified, missed, retried, payUrl };
}
