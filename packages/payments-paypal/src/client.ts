/**
 * ONE PAYPAL REST CLIENT, SHARED BY THE TWO HALVES.
 *
 * The payment half (`transport.ts`, Orders v2) and the memberships half
 * (`subscriptions.ts`, Subscriptions v1) talk to the same host with the same
 * client id and secret, read the same webhook and the same events list. What
 * they share is here: the access token, the request and how a refusal reads,
 * the webhook signature, the events list read by time, refunds and disputes.
 *
 * The token and the webhook certificates are kept between calls inside this
 * process only. A token never leaves this file: it is not returned, logged or
 * put in a message.
 */

import { createHash } from 'node:crypto';

import { providerError, type PaymentHttpResponse, type PaymentProviderContext, type ProviderError, type RefundInput, type RefundState, type RefundStatus, type WebhookDelivery } from '@adminium/add-on-host/contracts';

import { paypalValue, readValue } from './currency.ts';
import { checkChain, signatureMatches, signedMessage, systemTrust, type CertTrust } from './signature.ts';
import { CERT_HOSTS, CERT_SUBJECTS, PAYPAL_HOSTS, PAYPAL_PATHS, SIMULATOR_WEBHOOK_ID, SUBSCRIPTION_PATHS, WEBHOOK_HEADERS, type PaypalHosts } from './wire.ts';

export type Json = Record<string, unknown>;

/**
 * How a dispute stands, as the engine's contract carries it from the release
 * after 0.3.32 (`PaymentEvent.dispute`). Declared here, with the same shape,
 * so this add-on still builds against the published 0.3.32 contracts, which
 * lack it; against the newer ones the two declarations are the same field.
 */
export interface DisputeOutcome {
  readonly status: 'open' | 'won' | 'lost' | 'closed';
  /** The amount in dispute (or, once lost, given back), as a decimal in major units ("120.00"). */
  readonly amount: string | null;
  readonly currency: string | null;
  /** When the dispute opened (epoch ms), so a refund that settled it is counted once even if the close is heard first. */
  readonly openedAt?: number | null;
}

/**
 * Access tokens, by mode and a hash of the client id and secret (so a
 * replaced secret is a new entry).
 */
const tokens = new Map<string, { token: string; until: number }>();

/** Webhook certificates by URL, for a day. */
const certificates = new Map<string, { pem: string; until: number }>();
const CERT_CACHE_MS = 24 * 60 * 60 * 1000;

/** Forgets every cached token and certificate. Tests call it between cases. */
export function forgetPaypalCaches(): void {
  tokens.clear();
  certificates.clear();
}

export function isError(value: unknown): value is ProviderError {
  return typeof value === 'object' && value !== null && (value as { ok?: unknown }).ok === false;
}

export function asObject(value: unknown): Json | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null;
}

export function list(value: unknown): Json[] {
  return Array.isArray(value) ? value.map(asObject).filter((one): one is Json => one !== null) : [];
}

export function text(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

export function link(body: Json | null, rel: string): string | null {
  return text(list(body?.['links']).find((one) => one['rel'] === rel)?.['href']);
}

/** The last segment of a link's path: the id of what an "up" link names. */
export function lastSegment(href: string | null): string | null {
  if (href === null) return null;
  const segment = href.split('?')[0]!.split('/').filter(Boolean).at(-1);
  return segment === undefined || segment === '' ? null : decodeURIComponent(segment);
}

/** An amount object (`{ value, currency_code }`) read as a decimal and its currency, or both null. */
export function moneyOf(value: unknown): { amount: string | null; currency: string | null } {
  const money = asObject(value);
  const currency = text(money?.['currency_code'])?.toUpperCase() ?? null;
  const amount = readValue(money?.['value'], currency);
  return amount === null ? { amount: null, currency: null } : { amount, currency };
}

/** An RFC 3339 time PayPal sends (`create_time`) as epoch ms, or null. */
export function timeOf(value: unknown): number | null {
  const at = Date.parse(text(value) ?? '');
  return Number.isNaN(at) || at <= 0 ? null : at;
}

/** A time as PayPal takes it in a query or a body: whole seconds, UTC. */
export function wireTime(ms: number): string {
  return new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');
}

/**
 * How a resolved dispute ended for the seller, by `dispute_outcome.outcome_code`
 * (PayPal Disputes API v1, `customer_disputes_v1.json`, read 2026-10-22).
 * `ACCEPTED` and `DENIED` are deprecated there but may still arrive.
 * `RESOLVED_WITH_PAYOUT` (PayPal paid one side out itself) and
 * `NONE` (closed with no decision) say nothing certain about the money: they,
 * and any code not listed, read as closed.
 */
const DISPUTE_OUTCOMES: Readonly<Record<string, DisputeOutcome['status']>> = {
  RESOLVED_BUYER_FAVOUR: 'lost',
  ACCEPTED: 'lost',
  RESOLVED_SELLER_FAVOUR: 'won',
  CANCELED_BY_BUYER: 'won',
  DENIED: 'won',
};

/** How a `CUSTOMER.DISPUTE.*` event leaves the dispute, and when it opened (the dispute's own `create_time`). */
export function disputeOf(type: string, resource: Json): DisputeOutcome {
  const openedAt = timeOf(resource['create_time']);
  if (type !== 'CUSTOMER.DISPUTE.RESOLVED') return { status: 'open', ...moneyOf(resource['dispute_amount']), openedAt };
  const outcome = asObject(resource['dispute_outcome']);
  const status = DISPUTE_OUTCOMES[text(outcome?.['outcome_code']) ?? ''] ?? 'closed';
  // Lost: what went back to the customer, when PayPal says; else the amount disputed.
  const refunded = status === 'lost' ? moneyOf(outcome?.['amount_refunded']) : { amount: null, currency: null };
  return { status, ...(refunded.amount !== null ? refunded : moneyOf(resource['dispute_amount'])), openedAt };
}

/** The money a dispute event is about: the seller's transaction (a capture or a sale). */
export function disputedPayment(resource: Json): string | null {
  return text(list(resource['disputed_transactions'])[0]?.['seller_transaction_id']);
}

/**
 * A sale given back (`PAYMENT.SALE.REVERSED`) or a capture (`PAYMENT.CAPTURE.REVERSED`): news of an open dispute,
 * never its outcome (PayPal reverses when a chargeback is FILED, before the bank decides; the outcome is
 * CUSTOMER.DISPUTE.RESOLVED's). The resource is the payment itself, or a refund-shaped reversal that names it (an
 * "up" link, or `sale_id`) with a negative amount and its own create time.
 */
export function reversalOf(resource: Json, at: number): { paymentRef: string | null; dispute: DisputeOutcome } {
  const up = link(resource, 'up');
  const named = text(resource['sale_id']) ?? lastSegment(up);
  const paymentRef = named ?? text(resource['id']);
  const amount = asObject(resource['amount']);
  // A v1 sale writes `{ total, currency }`; a v2 capture `{ value, currency_code }`.
  const value = text(amount?.['value']) ?? text(amount?.['total']);
  const currency = text(amount?.['currency_code']) ?? text(amount?.['currency']);
  const openedAt = (named === null ? timeOf(resource['update_time']) : timeOf(resource['create_time'])) ?? at;
  const money = value === null || currency === null ? { amount: null, currency: null } : moneyOf({ value: value.replace(/^-/, ''), currency_code: currency });
  return { paymentRef, dispute: { status: 'open', ...money, openedAt } };
}

const V2_REFUND_STATUSES: Readonly<Record<string, RefundStatus>> = {
  COMPLETED: 'succeeded',
  PENDING: 'pending',
  FAILED: 'failed',
  CANCELLED: 'cancelled',
};

/** A v1 refund's `state` (`/v1/payments/refund`), in lower case as v1 writes it. */
const V1_REFUND_STATES: Readonly<Record<string, RefundStatus>> = {
  completed: 'succeeded',
  pending: 'pending',
  failed: 'failed',
  cancelled: 'cancelled',
};

function refundFailure(status: RefundStatus): string | null {
  return status === 'failed' ? 'PayPal could not make the refund.' : status === 'cancelled' ? 'The refund was cancelled at PayPal.' : null;
}

/** A refund in either API's words: v2 (`status`, `amount.value`, an "up" link to the capture) or v1 (`state`, `amount.total`, `sale_id`). */
export function refundOf(body: Json, paymentRef?: string): RefundState | ProviderError {
  const ref = text(body['id']);
  const money = asObject(body['amount']);
  const v1 = text(body['state']) !== null;
  const currency = (v1 ? text(money?.['currency']) : text(money?.['currency_code']))?.toUpperCase() ?? null;
  const amount = readValue(v1 ? money?.['total'] : money?.['value'], currency);
  const status = v1 ? V1_REFUND_STATES[(text(body['state']) ?? '').toLowerCase()] : V2_REFUND_STATUSES[text(body['status']) ?? ''];
  const payment = paymentRef ?? (v1 ? text(body['sale_id']) : lastSegment(link(body, 'up')));
  if (ref === null || currency === null || amount === null || status === undefined || payment === null) {
    return providerError('UNAVAILABLE', 'PayPal sent a refund Adminium cannot read.');
  }
  return { ok: true, ref, paymentRef: payment, status, amount, currency, failureMessage: refundFailure(status) };
}

/** An event in the sweep's cursor: enough of its fingerprint to know it again, so a busy second fits in one. */
const eventMark = (id: string): string => createHash('sha256').update(id).digest('base64url').slice(0, 8);

/** Pages of the events list one sweep call reads: 100 events each, newest first. */
const EVENT_PAGES_PER_CALL = 20;

/**
 * The path of PayPal's "next" page link, only when it is the same list again (same path, its own query). The
 * request helper adds the mode's own API host, so a link naming any other host or path is not followed.
 */
export function nextPath(href: string | null, path: string): string | null {
  if (href === null) return null;
  try {
    const url = new URL(href, 'https://api-m.paypal.com');
    return url.pathname === path ? `${url.pathname}${url.search}` : null;
  } catch {
    return null;
  }
}

export type Method = 'GET' | 'POST' | 'PATCH';

export interface PaypalClient {
  readonly live: boolean;
  readonly hosts: PaypalHosts;
  readonly now: () => number;
  /** A hash of the mode, client id and secret: names this account without saying anything of it. */
  readonly accountKey: string;
  scrub(message: string): string;
  token(): Promise<string | ProviderError>;
  /** PayPal's answer as it came, any status, or a refusal when PayPal could not be reached or asked. */
  exchange(method: Method, path: string, payload?: unknown, requestId?: string): Promise<{ status: number; body: Json | null } | ProviderError>;
  /** A 2xx answer's body, or the refusal it was. */
  request(method: Method, path: string, payload?: unknown, requestId?: string): Promise<Json | { empty: true } | ProviderError>;
  refusal(status: number, body: Json | null, refunding: boolean): ProviderError;
  /** The event of a delivery whose signature verifies, as PayPal sent it. */
  verified(delivery: WebhookDelivery): Promise<Json | ProviderError>;
  /** Events of the wanted types newer than the cursor, read the way `listMissedEvents` describes. */
  missedEvents<T extends { eventId: string; occurredAt: number }>(cursor: string | null, wanted: ReadonlySet<string>, read: (event: Json) => T | ProviderError): Promise<{ ok: true; events: T[]; cursor: string | null; more: boolean } | ProviderError>;
  /**
   * A refund of a capture (v2) or a sale (v1), tried in the given order: the payment half takes captures and the
   * memberships half sales, and each may be asked about the other's money.
   */
  refundMoney(input: RefundInput, first: 'capture' | 'sale'): Promise<RefundState | ProviderError>;
  readRefund(ref: string, first: 'capture' | 'sale'): Promise<RefundState | ProviderError>;
}

export interface PaypalClientOptions {
  now: () => number;
  trust?: CertTrust;
}

export function createPaypalClient(context: PaymentProviderContext, options: PaypalClientOptions): PaypalClient {
  const now = options.now;
  const hosts = PAYPAL_HOSTS[context.mode];
  const live = context.mode === 'live';
  const clientId = context.credentials['client_id'] ?? '';
  const clientSecret = context.credentials['client_secret'] ?? '';
  const cacheKey = `${context.mode}:${createHash('sha256').update(`${clientId}\u0000${clientSecret}`).digest('hex')}`;

  function scrub(message: string): string {
    let out = message.replace(/Bearer\s+\S+/gi, 'Bearer [a token]').replace(/\bA21AA[A-Za-z0-9_-]+/g, '[a token]');
    const cached = tokens.get(cacheKey)?.token;
    for (const value of [...Object.values(context.credentials), ...(cached === undefined ? [] : [cached])]) {
      if (value.length >= 6) out = out.split(value).join('[a saved secret]');
    }
    return out.slice(0, 2000);
  }

  function refusal(status: number, body: Json | null, refunding: boolean): ProviderError {
    const details = list(body?.['details']);
    const issue = text(details[0]?.['issue']);
    const words = [
      text(body?.['message']) ?? text(body?.['error_description']) ?? `PayPal answered ${status}.`,
      issue === null ? null : `${issue}: ${text(details[0]?.['description']) ?? ''}`.trim(),
    ]
      .filter((one) => one !== null)
      .join(' ');
    const message = scrub(words);
    const name = text(body?.['name']);
    if (status === 401) return providerError('CREDENTIALS_REFUSED', message);
    if (status === 403) return providerError('PERMISSION_MISSING', message);
    if (status === 404 || name === 'RESOURCE_NOT_FOUND') return providerError('NOT_FOUND', message);
    if (status === 429) return providerError('RATE_LIMITED', message, true);
    if (status === 409 || status >= 500) return providerError('UNAVAILABLE', message, true);
    if (issue !== null && /CURRENCY/.test(issue)) return providerError('CURRENCY_UNSUPPORTED', message);
    if (refunding && status === 422) return providerError('REFUND_REFUSED', message);
    return providerError('INVALID_REQUEST', message);
  }

  async function send(method: Method, path: string, headers: Record<string, string>, body?: string): Promise<{ status: number; body: Json | null } | ProviderError> {
    let response: PaymentHttpResponse;
    try {
      response = await context.http(`${hosts.api}${path}`, { method, headers, ...(body === undefined ? {} : { body }) });
    } catch {
      return providerError('UNAVAILABLE', 'PayPal could not be reached.', true);
    }
    const raw = await response.text();
    let parsed: Json | null = null;
    if (raw !== '') {
      try {
        parsed = asObject(JSON.parse(raw));
      } catch {
        return providerError('UNAVAILABLE', 'PayPal answered with something that is not JSON.', true);
      }
    }
    return { status: response.status, body: parsed };
  }

  async function token(): Promise<string | ProviderError> {
    if (clientId === '' || clientSecret === '') {
      return providerError('CREDENTIALS_REFUSED', `No client ID and secret are saved for ${context.mode} payments.`);
    }
    const cached = tokens.get(cacheKey);
    if (cached !== undefined && cached.until > now()) return cached.token;
    const answer = await send(
      'POST',
      PAYPAL_PATHS.token,
      {
        authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      'grant_type=client_credentials',
    );
    if (isError(answer)) return answer;
    if (answer.status === 401 || answer.status === 400) {
      return providerError('CREDENTIALS_REFUSED', `PayPal refused this client ID and secret for ${context.mode} payments.`);
    }
    if (answer.status < 200 || answer.status >= 300) return refusal(answer.status, answer.body, false);
    const value = text(answer.body?.['access_token']);
    const lifetime = answer.body?.['expires_in'];
    if (value === null) return providerError('UNAVAILABLE', 'PayPal sent no access token.', true);
    const seconds = typeof lifetime === 'number' ? lifetime : 300;
    tokens.set(cacheKey, { token: value, until: now() + Math.max(0, seconds - 60) * 1000 });
    return value;
  }

  async function exchange(method: Method, path: string, payload?: unknown, requestId?: string): Promise<{ status: number; body: Json | null } | ProviderError> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const bearer = await token();
      if (isError(bearer)) return bearer;
      const headers: Record<string, string> = { authorization: `Bearer ${bearer}`, prefer: 'return=representation' };
      if (payload !== undefined) headers['content-type'] = 'application/json';
      if (requestId !== undefined) headers['paypal-request-id'] = requestId;
      const answer = await send(method, path, headers, payload === undefined ? undefined : JSON.stringify(payload));
      if (isError(answer)) return answer;
      // A token PayPal ended early: drop it and try once with a new one.
      if (answer.status === 401 && attempt === 0) {
        tokens.delete(cacheKey);
        continue;
      }
      return answer;
    }
    return providerError('CREDENTIALS_REFUSED', `PayPal refused this client ID and secret for ${context.mode} payments.`);
  }

  async function request(method: Method, path: string, payload?: unknown, requestId?: string): Promise<Json | { empty: true } | ProviderError> {
    const answer = await exchange(method, path, payload, requestId);
    if (isError(answer)) return answer;
    if (answer.status === 401) return providerError('CREDENTIALS_REFUSED', `PayPal refused this client ID and secret for ${context.mode} payments.`);
    if (answer.status < 200 || answer.status >= 300) return refusal(answer.status, answer.body, path.endsWith('/refund'));
    return answer.body ?? { empty: true };
  }

  async function certificate(url: string): Promise<string | ProviderError> {
    const cached = certificates.get(url);
    if (cached !== undefined && cached.until > now()) return cached.pem;
    let response: PaymentHttpResponse;
    try {
      response = await context.http(url, { method: 'GET' });
    } catch {
      return providerError('UNAVAILABLE', 'The signing certificate could not be fetched from PayPal.', true);
    }
    if (response.status !== 200) return providerError('SIGNATURE_INVALID', 'PayPal did not send the signing certificate.');
    const pem = await response.text();
    if (certificates.size >= 20) certificates.clear();
    certificates.set(url, { pem, until: now() + CERT_CACHE_MS });
    return pem;
  }

  async function verified(delivery: WebhookDelivery): Promise<Json | ProviderError> {
    const webhookId = context.credentials['webhook_id'] ?? '';
    if (webhookId === '') return providerError('SIGNATURE_INVALID', `No webhook ID is saved for ${context.mode} payments.`);
    const header = (name: string) => delivery.headers[name] ?? '';
    const id = header(WEBHOOK_HEADERS.id);
    const time = header(WEBHOOK_HEADERS.time);
    const signature = header(WEBHOOK_HEADERS.signature);
    const certUrl = header(WEBHOOK_HEADERS.certUrl);
    if (id === '' || time === '' || signature === '' || certUrl === '') return providerError('SIGNATURE_INVALID', 'The delivery carries no PayPal signature.');
    if (header(WEBHOOK_HEADERS.algorithm) !== 'SHA256withRSA') return providerError('SIGNATURE_INVALID', 'The delivery is signed with a method Adminium does not take.');
    let address: URL;
    try {
      address = new URL(certUrl);
    } catch {
      return providerError('SIGNATURE_INVALID', 'The certificate address cannot be read.');
    }
    if (address.protocol !== 'https:' || address.port !== '' || address.username !== '' || !CERT_HOSTS[context.mode].includes(address.hostname)) {
      return providerError('SIGNATURE_INVALID', `The certificate address is not a PayPal ${context.mode} address.`);
    }
    const pem = await certificate(address.href);
    if (isError(pem)) return pem;
    const leaf = checkChain(pem, now(), options.trust ?? systemTrust(), CERT_SUBJECTS[context.mode]);
    if (typeof leaf === 'string') return providerError('SIGNATURE_INVALID', leaf);
    const signedFor = [webhookId, ...(live ? [] : [SIMULATOR_WEBHOOK_ID])];
    if (!signedFor.some((one) => signatureMatches(signedMessage(id, time, one, delivery.rawBody), signature, leaf))) {
      return providerError('SIGNATURE_INVALID', 'The signature does not match this webhook.');
    }
    let event: Json | null;
    try {
      event = asObject(JSON.parse(delivery.rawBody));
    } catch {
      event = null;
    }
    return event ?? providerError('INVALID_REQUEST', 'The event is not JSON.');
  }

  /**
   * PayPal lists events by time, not by a cursor, and cannot filter by type
   * or delivery. The cursor is the newest event time read so far plus the ids
   * at exactly that time (as marks; a cursor of an earlier version holds them
   * whole), so a page that ends on a shared second repeats nothing. A first
   * sweep starts three days back, PayPal's retry window.
   */
  async function missedEvents<T extends { eventId: string; occurredAt: number }>(
    cursor: string | null,
    wanted: ReadonlySet<string>,
    read: (event: Json) => T | ProviderError,
  ): Promise<{ ok: true; events: T[]; cursor: string | null; more: boolean } | ProviderError> {
    const [since, seenText] = cursor === null ? [new Date(now() - 3 * 24 * 60 * 60 * 1000).toISOString(), ''] : cursor.split('|', 2);
    const seen = new Set((seenText ?? '').split(',').filter((one) => one !== ''));
    const sinceMs = Date.parse(since ?? '');
    if (Number.isNaN(sinceMs)) return providerError('INVALID_REQUEST', 'The sweep cursor is not a time.');
    // Whole seconds: the sandbox refuses a time with milliseconds (400 "Invalid data provided", measured 2026-12-16).
    const query = new URLSearchParams({ page_size: '100', start_time: wireTime(sinceMs), end_time: wireTime(now() + 999) });
    // PayPal lists newest first, a page at a time: read every page of the window before sorting, or the older pages
    // are skipped when the cursor moves to the newest event read. Bounded, so one call stays small.
    const raw: Json[] = [];
    let path: string | null = `${PAYPAL_PATHS.events}?${query.toString()}`;
    let pages = 0;
    while (path !== null && pages < EVENT_PAGES_PER_CALL) {
      const body = await request('GET', path);
      if (isError(body)) return body;
      pages += 1;
      if ('empty' in body) break;
      raw.push(...list(body['events']));
      path = nextPath(link(body, 'next'), PAYPAL_PATHS.events);
    }
    const unread = path !== null;
    const events: T[] = [];
    for (const one of raw) {
      if (!wanted.has(text(one['event_type']) ?? '')) continue;
      const event = read(one);
      if (isError(event) || event.occurredAt < sinceMs || (event.occurredAt === sinceMs && (seen.has(eventMark(event.eventId)) || seen.has(event.eventId)))) continue;
      events.push(event);
    }
    events.sort((a, b) => a.occurredAt - b.occurredAt || (a.eventId < b.eventId ? -1 : 1));
    const kept = events.slice(0, 500);
    const newest = kept.at(-1);
    let next = cursor;
    if (newest !== undefined) {
      const atNewest = kept.filter((one) => one.occurredAt === newest.occurredAt).map((one) => eventMark(one.eventId));
      const carried = newest.occurredAt === sinceMs ? [...seen] : [];
      next = `${new Date(newest.occurredAt).toISOString()}|${[...new Set([...carried, ...atNewest])].join(',')}`.slice(0, 1024);
    }
    return { ok: true, events: kept, cursor: next, more: unread || kept.length < events.length };
  }

  /**
   * A v1 sale refund refused for what the sale allows (more than is left, refunded already, too old) is a 400 with
   * a name of its own, not a 422 as in v2: everything but a malformed request reads as a refused refund.
   */
  async function refundSale(input: RefundInput, money: { value: string; currency: string }): Promise<RefundState | ProviderError> {
    const answer = await exchange('POST', SUBSCRIPTION_PATHS.saleRefund(input.paymentRef), { amount: { total: money.value, currency: money.currency } }, input.idempotencyKey);
    if (isError(answer)) return answer;
    if (answer.status >= 200 && answer.status < 300) return answer.body === null ? providerError('UNAVAILABLE', 'PayPal made the refund but sent nothing back.') : refundOf(answer.body, input.paymentRef);
    const name = text(answer.body?.['name']);
    if ((answer.status === 400 || answer.status === 422) && name !== 'VALIDATION_ERROR' && name !== 'MALFORMED_REQUEST' && !/CURRENCY/.test(name ?? '')) {
      return providerError('REFUND_REFUSED', scrub(text(answer.body?.['message']) ?? 'PayPal refused the refund.'));
    }
    return refusal(answer.status, answer.body, true);
  }

  async function refundCapture(input: RefundInput, money: { value: string; currency: string }): Promise<RefundState | ProviderError> {
    const body = await request('POST', PAYPAL_PATHS.refundCapture(input.paymentRef), { amount: { currency_code: money.currency, value: money.value } }, input.idempotencyKey);
    if (isError(body)) return body;
    if ('empty' in body) return providerError('UNAVAILABLE', 'PayPal made the refund but sent nothing back.');
    return refundOf(body, input.paymentRef);
  }

  async function refundMoney(input: RefundInput, first: 'capture' | 'sale'): Promise<RefundState | ProviderError> {
    const money = paypalValue(input.amount, input.currency);
    if (isError(money)) return money;
    const order = first === 'capture' ? [refundCapture, refundSale] : [refundSale, refundCapture];
    const answer = await order[0]!(input, money);
    // A sale is not a capture, nor the other way round: PayPal answers the wrong API with a 404.
    return isError(answer) && answer.code === 'NOT_FOUND' ? order[1]!(input, money) : answer;
  }

  async function readRefund(ref: string, first: 'capture' | 'sale'): Promise<RefundState | ProviderError> {
    const paths = first === 'capture' ? [PAYPAL_PATHS.refund(ref), SUBSCRIPTION_PATHS.saleRefundRead(ref)] : [SUBSCRIPTION_PATHS.saleRefundRead(ref), PAYPAL_PATHS.refund(ref)];
    let answer: Json | { empty: true } | ProviderError = providerError('NOT_FOUND', 'No such refund.');
    for (const path of paths) {
      answer = await request('GET', path);
      if (!isError(answer) || answer.code !== 'NOT_FOUND') break;
    }
    if (isError(answer)) return answer;
    if ('empty' in answer) return providerError('UNAVAILABLE', 'PayPal sent an empty refund.');
    return refundOf(answer);
  }

  return { live, hosts, now, accountKey: cacheKey.slice(-24), scrub, token, exchange, request, refusal, verified, missedEvents, refundMoney, readRefund };
}
