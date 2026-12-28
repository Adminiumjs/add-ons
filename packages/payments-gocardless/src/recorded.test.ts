/**
 * THE FAKE AGAINST WHAT GOCARDLESS ANSWERED. `testing/recorded.json` holds the
 * answers of a sandbox account, with every id and name replaced. The fake may
 * leave a field out; it may not have one GoCardless has not, or one of another
 * kind, refuse with another reason, or tell of something for another cause.
 */
import { describe, expect, it } from 'vitest';

import { createFakeGocardless } from './testing/fake-gocardless.ts';
import recorded from './testing/recorded.json' with { type: 'json' };

type Json = Record<string, unknown>;
const DAY = 86_400_000;

function setUp() {
  let clock = Date.parse('2027-01-04T10:00:00.000Z');
  const gc = createFakeGocardless({ now: () => clock, token: 'sandbox_test', secret: 'whs', refundWait: true });
  const call = async (method: string, path: string, body?: Json, more: Record<string, string> = {}): Promise<{ status: number; body: Json }> => {
    const kind = path.split('/')[1]!;
    const headers: Record<string, string> = { authorization: 'Bearer sandbox_test', 'GoCardless-Version': '2015-07-06', ...more };
    const answer = await gc.http(`https://api-sandbox.gocardless.com${path}`, { method, headers, ...(body === undefined ? {} : { body: JSON.stringify({ [path.includes('/actions/') ? 'data' : kind]: body, ...(path.includes('/actions/') ? { [kind]: {} } : {}) }) }) });
    return { status: answer.status, body: JSON.parse(await answer.text()) as Json };
  };
  const made = async (path: string, body: Json): Promise<Json> => {
    const answer = await call('POST', path, body);
    if (answer.status !== 201) throw new Error(JSON.stringify(answer.body));
    return answer.body[path.slice(1)] as Json;
  };
  /** A payer's mandate, by its page. */
  const mandate = async (scheme = 'sepa_core', how: 'succeeds' | 'second signature' = 'succeeds'): Promise<string> => {
    const request = await made('/billing_requests', { mandate_request: { currency: scheme === 'bacs' ? 'GBP' : 'EUR', scheme } });
    gc.finish(request['id'] as string, how);
    return (gc.row('billing_requests', request['id'] as string)['links'] as Record<string, string>)['mandate_request_mandate']!;
  };
  const member = async (ref: string, more: Json = {}): Promise<string> => (await made('/subscriptions', { amount: 1000, currency: 'EUR', interval: 1, interval_unit: 'monthly', links: { mandate: ref }, ...more }))['id'] as string;
  return { gc, call, made, mandate, member, pass: (days: number) => (clock += days * DAY) };
}

const kindOf = (value: unknown): string => (value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value);

/** What the fake answers that GoCardless does not. */
function strange(kind: string, answer: Json): string[] {
  const samples = Object.entries(recorded.resources as Record<string, Json>).filter(([name]) => name.split(' ')[0] === kind).map(([, sample]) => sample);
  expect(samples.length, kind).toBeGreaterThan(0);
  return Object.entries(answer).flatMap(([field, value]) => {
    const kinds = samples.filter((sample) => field in sample).map((sample) => kindOf(sample[field]));
    if (kinds.length === 0) return [`${kind}.${field} is not a field`];
    return value === null || kinds.includes(kindOf(value)) || kinds.every((one) => one === 'null') ? [] : [`${kind}.${field} is ${kindOf(value)}, not ${kinds.join(' or ')}`];
  });
}

describe('the fake and the sandbox', () => {
  it('answers with fields GoCardless has, of the same kind', async () => {
    const { gc, call, made, mandate, member } = setUp();
    const request = await made('/billing_requests', { mandate_request: { currency: 'EUR', scheme: 'sepa_core' }, metadata: { adminium_ref: 'example' } });
    const flow = await made('/billing_request_flows', { redirect_uri: 'https://example.com/done', exit_uri: 'https://example.com/back', links: { billing_request: request['id'] as string } });
    const ref = await mandate();
    const sub = await member(ref);
    const payment = gc.rows('payments')[0]!;
    const creditor = ((await call('GET', '/creditors')).body['creditors'] as Json[])[0]!;
    expect([
      ...strange('billing_requests', gc.row('billing_requests', request['id'] as string)),
      ...strange('billing_request_flows', flow),
      ...strange('mandates', gc.row('mandates', ref)),
      ...strange('subscriptions', gc.row('subscriptions', sub)),
      ...strange('payments', payment),
      ...strange('creditors', creditor),
    ]).toEqual([]);
  });

  it('refuses what GoCardless refused, with its status, its kind and its reason', async () => {
    const { gc, call, made, mandate, member, pass } = setUp();
    const seen: string[] = [];
    const ask = async (method: string, path: string, body?: Json, more?: Record<string, string>): Promise<void> => {
      const answer = await call(method, path, body, more);
      const error = answer.body['error'] as { type: string; errors: { reason?: string; field?: string }[] };
      seen.push(`${method} ${path.split('?')[0]!.replace(/\/[A-Z]{2,3}\d+/, '/{id}')} ${String(answer.status)} ${error?.type} ${error?.errors.map((one) => one.reason ?? one.field).join()}`);
    };
    const known = recorded.errors.map(({ request, status, error }) => `${request} ${String(status)} ${error.type} ${error.errors.map((one: { reason?: string; field?: string }) => one.reason ?? one.field).join()}`);

    await ask('GET', '/creditors', undefined, { 'GoCardless-Version': '' });
    await ask('GET', '/creditors', undefined, { authorization: 'Bearer another' });
    const signup = await made('/billing_requests', { mandate_request: { currency: 'EUR', scheme: 'sepa_core' } });
    const flow = { redirect_uri: 'https://example.com/done', exit_uri: 'https://example.com/back', links: { billing_request: signup['id'] as string } };
    await ask('POST', '/billing_request_flows', { ...flow, language: 'pl' });
    gc.finish(signup['id'] as string);
    await ask('POST', '/billing_request_flows', flow);
    await ask('POST', `/billing_requests/${signup['id'] as string}/actions/cancel`, {});
    await ask('POST', '/billing_requests/BRQ99999999/actions/cancel', {});

    const ref = await mandate();
    const payment = { amount: 1000, currency: 'EUR', links: { mandate: ref } };
    await ask('POST', '/payments', payment, { 'Idempotency-Key': 'k'.repeat(129) });
    await ask('POST', '/payments', { ...payment, amount: 99 });
    await ask('POST', '/payments', { ...payment, charge_date: '2027-01-05' });
    await ask('POST', '/payments', { ...payment, metadata: { a: '1', b: '1', c: '1', d: '1' } });
    await ask('POST', '/subscriptions', { amount: 99, currency: 'EUR', interval_unit: 'monthly', links: { mandate: ref } });
    await ask('POST', '/subscriptions', { amount: 1000, currency: 'GBP', interval_unit: 'monthly', links: { mandate: ref } });
    await ask('POST', '/subscriptions', { amount: 1000, currency: 'EUR', interval_unit: 'monthly', start_date: '2027-01-05', links: { mandate: ref } });

    const sub = await member(ref);
    await ask('POST', `/subscriptions/${sub}/actions/resume`, {});
    await call('POST', `/subscriptions/${sub}/actions/pause`, {});
    await ask('POST', `/subscriptions/${sub}/actions/pause`, {});
    await ask('PUT', `/subscriptions/${sub}`, { amount: 1200 });
    const single = await member(ref, { count: 1 });
    await ask('POST', `/subscriptions/${single}/actions/pause`, {});
    await ask('PUT', `/subscriptions/${single}`, { amount: 1200 });
    const often = await member(ref);
    for (let n = 1; n <= 10; n += 1) await call('PUT', `/subscriptions/${often}`, { amount: 1000 + n });
    await ask('PUT', `/subscriptions/${often}`, { amount: 2000 });
    await call('POST', `/subscriptions/${often}/actions/cancel`, {});
    await ask('POST', `/subscriptions/${often}/actions/cancel`, {});

    const paid = (await made('/payments', payment))['id'] as string;
    gc.simulate('payment_confirmed', paid);
    await ask('POST', `/payments/${paid}/actions/cancel`, {});
    await ask('POST', '/refunds', { amount: 1000, total_amount_confirmation: 1000, links: { payment: paid } });
    pass(20);
    gc.settings.balance = 0;
    await ask('POST', '/refunds', { amount: 1000, total_amount_confirmation: 1000, links: { payment: paid } });
    await call('POST', `/mandates/${ref}/actions/cancel`, {});
    await ask('POST', `/mandates/${ref}/actions/cancel`, {});
    await ask('POST', '/payments', payment);
    await ask('POST', '/subscriptions', { amount: 1000, currency: 'EUR', interval_unit: 'monthly', links: { mandate: ref } });

    expect(seen.length).toBeGreaterThan(20);
    expect(seen.filter((one) => !known.includes(one))).toEqual([]);
  });

  it('tells of what happens the way GoCardless does', async () => {
    const { gc, call, made, mandate, member } = setUp();
    for (const name of ['payment_paid_out', 'payment_failed', 'payment_late_failure', 'payment_charged_back']) {
      const ref = await mandate();
      const payment = (await made('/payments', { amount: 1000, currency: 'EUR', links: { mandate: ref } }))['id'] as string;
      gc.simulate(name, payment);
    }
    for (const name of ['mandate_cancelled', 'mandate_expired', 'mandate_failed', 'mandate_transferred']) {
      const ref = await mandate('bacs');
      await member(ref, { currency: 'GBP' });
      gc.simulate(name, ref);
    }
    const signed = await mandate('bacs', 'second signature');
    await member(signed, { currency: 'GBP' });
    gc.approve(signed);
    const sub = await member(await mandate());
    await call('PUT', `/subscriptions/${sub}`, { amount: 1200 });
    for (const action of ['pause', 'resume', 'cancel']) await call('POST', `/subscriptions/${sub}/actions/${action}`, {});

    const words = (event: Json) => `${String(event['resource_type'])} ${String(event['action'])}: ${String((event['details'] as Json)['cause'])}`;
    const known = new Set(recorded.events.map((event) => words(event as unknown as Json)));
    const told = new Set(gc.events.map(words));
    expect(told.size).toBeGreaterThan(20);
    expect([...told].filter((one) => !known.has(one))).toEqual([]);
  });

  it('holds nothing of the account it was recorded on', () => {
    const text = JSON.stringify(recorded);
    // An id GoCardless made is longer than a replaced one and never says so.
    expect(text.match(/\b(?:BRQ|BRF|BA|CBD|CU|CR|EV|MD|MRQ|OR|PM|PO|SB|SU)[0-9][0-9A-Z]{8,}\b/g)!.filter((one) => !/0000EXAMPLE\d{4}$/.test(one))).toEqual([]);
    expect([...new Set(text.match(/[\w.+-]+@[\w.-]+/g))]).toEqual(['member@example.com']);
    expect(text).not.toMatch(/sandbox_[A-Za-z0-9]/);
  });
});
