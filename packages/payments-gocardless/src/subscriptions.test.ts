/**
 * What the shared suite cannot say about memberships by bank debit: the
 * subscription made once from the mandate, a first day asked for, the days a
 * debit is on its way, money that goes back after it was paid, an end asked
 * for, and one delivery that holds many events.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { ProviderError, SignupInput, SubscriptionMissedEvents, SubscriptionPeriod, SubscriptionProvider } from '@adminium/add-on-host/contracts';

import { createGocardlessSubscriptions } from './subscriptions.ts';
import { DAY_MS, dayText, notesOf, priceRefOf, termsOf } from './terms.ts';
import { createFakeGocardless, type FakeGocardless, type FakeOptions } from './testing/fake-gocardless.ts';
import { createGocardlessProvider } from './transport.ts';
import { SIGNUP_LIFETIME_MS } from './wire.ts';

const credentials = { access_token: 'made-up-token-for-members', webhook_secret: 'made-up-secret-for-members' };
/** A Tuesday. */
const START = Date.parse('2027-01-05T09:00:00.000Z');
let clock = START;
const now = () => clock;
let gocardless: FakeGocardless;

const fake = (more: Partial<FakeOptions> = {}) => (gocardless = createFakeGocardless({ now, token: credentials.access_token, secret: credentials.webhook_secret, ...more }));
const half = (): SubscriptionProvider => createGocardlessSubscriptions({ http: gocardless.http, credentials, mode: 'test' }, { now });
const payments = () => createGocardlessProvider({ http: gocardless.http, credentials, mode: 'test' }, { now });
const go = (days: number) => {
  clock += days * DAY_MS;
};
const until = (day: string) => {
  clock = Date.parse(`${day}T09:00:00.000Z`);
};

function ok<T>(answer: T | ProviderError): T {
  if ((answer as ProviderError).ok === false) throw new Error(`refused: ${(answer as ProviderError).code} ${(answer as ProviderError).providerMessage}`);
  return answer as T;
}
const code = (answer: unknown) => ((answer as ProviderError).ok === false ? (answer as ProviderError).code : 'answered');

const price = async (amount = '49.00', maxCycles: number | null = null, interval: 'week' | 'month' = 'month') =>
  ok(await half().ensurePrice({ productKey: 'fitness:members', planKey: '3', name: 'Unlimited · Monatsbeitrag', amount, currency: 'EUR', interval, intervalCount: 1, maxCycles, idempotencyKey: `p-${amount}` })).priceRef;
const input = async (over: Partial<SignupInput> = {}): Promise<SignupInput> => ({
  priceRef: await price(),
  quantity: 1,
  customerRef: null,
  customerEmail: 'mia@example.test',
  locale: 'de-DE',
  firstChargeAt: null,
  joiningFee: null,
  successUrl: 'https://club.example.test/join/done',
  cancelUrl: 'https://club.example.test/join',
  membershipId: 'mbr_7Hq2Lm9Xr4',
  idempotencyKey: 'mbs:mbr_7Hq2Lm9Xr4',
  ...over,
});
/** Signs up and sets the mandate up: the subscription's ref. */
async function member(over: Parameters<typeof input>[0] = {}): Promise<string> {
  const started = ok(await half().startSignup(await input(over)));
  gocardless.finish(started.signupRef);
  return ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
}
const periods = async (ref: string): Promise<readonly SubscriptionPeriod[]> => ok(await half().periods(ref, { since: null, cursor: null })).periods;
const status = async (ref: string) => ok(await half().status(ref));
const sent = (method: string, path: RegExp) => gocardless.requests.filter((one) => one.method === method && path.test(one.path));
/** What the business does to a payment in GoCardless itself. */
const byHand = async (ref: string, action: 'cancel' | 'retry') => {
  const answer = await gocardless.http(`https://api-sandbox.gocardless.com/payments/${ref}/actions/${action}`, { method: 'POST', headers: { authorization: `Bearer ${credentials.access_token}`, 'GoCardless-Version': '2015-07-06' }, body: '{"payments":{}}' });
  expect(answer.status).toBe(200);
};
const day = (at: number | null) => (at === null ? null : dayText(at));

beforeEach(() => {
  clock = START;
  fake();
});

describe('a price that is its own reference', () => {
  it('reads back as it was made, whatever the name', () => {
    const terms = { minor: 4900, currency: 'EUR', every: 'month', count: 3, cycles: 12, mark: '0123456789abcdef', name: 'Yoga & Pilates — Größe L · 瑜伽' } as const;
    expect(termsOf(priceRefOf(terms))).toEqual(terms);
    expect(priceRefOf({ ...terms, name: '瑜'.repeat(200) }).length).toBeLessThanOrEqual(255);
  });

  it('is nobody else’s text', () => {
    for (const text of ['', 'price_123', 'gc1.0.EUR.month.1.0.0123456789abcdef.', 'gc1.4900.EUR.day.1.0.0123456789abcdef.', null]) expect(termsOf(text)).toBeNull();
  });

  it('refuses what no debit can do', async () => {
    const ask = (over: object) => half().ensurePrice({ productKey: 'a', planKey: 'b', name: 'x', amount: '10.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: 'k', ...over });
    expect(code(await ask({ interval: 'day' }))).toBe('INVALID_REQUEST');
    expect(code(await ask({ interval: 'year', intervalCount: 2 }))).toBe('INVALID_REQUEST');
    expect(code(await ask({ currency: 'USD' }))).toBe('CURRENCY_UNSUPPORTED');
    expect(await ask({ amount: '0.99' })).toMatchObject({ code: 'INVALID_REQUEST', providerMessage: 'GoCardless collects 1.00 EUR or more at a time.' });
    expect(gocardless.requests).toEqual([]);
  });
});

describe('signing up', () => {
  it('asks for a mandate in the scheme of the currency, and sends GoCardless no name of anybody', async () => {
    const started = ok(await half().startSignup(await input()));
    expect(new URL(started.url).host).toBe('pay-sandbox.gocardless.com');
    expect(sent('POST', /billing_requests$/)[0]!.body).toMatchObject({ billing_requests: { mandate_request: { currency: 'EUR', scheme: 'sepa_core', description: 'Unlimited · Monatsbeitrag · 49.00 EUR' }, metadata: { adminium_ref: 'mbr_7Hq2Lm9Xr4' } } });
    expect(sent('POST', /flows$/)[0]!.body).toMatchObject({ billing_request_flows: { prefilled_customer: { email: 'mia@example.test' }, language: 'de' } });
  });

  it('is refused while refunds are off, before anything is made', async () => {
    fake({ refunds: false });
    const answer = await half().startSignup(await input());
    expect(answer).toMatchObject({ ok: false, code: 'PERMISSION_MISSING' });
    expect((answer as ProviderError).providerMessage).toContain('Refunds are switched off in your GoCardless account');
    expect(sent('POST', /./)).toEqual([]);
    expect(ok(await half().checkCredentials()).missing).toEqual([expect.stringMatching(/^Refunds \(/)]);
  });

  it('makes the subscription when the mandate is there, once, whoever asks and however late', async () => {
    const started = ok(await half().startSignup(await input()));
    expect(ok(await half().signupStatus(started.signupRef))).toMatchObject({ status: 'open', subscriptionRef: null });
    gocardless.finish(started.signupRef);
    const first = ok(await half().signupStatus(started.signupRef));
    expect(first).toMatchObject({ status: 'completed', membershipId: 'mbr_7Hq2Lm9Xr4' });
    const both = await Promise.all([half().signupStatus(started.signupRef), half().signupStatus(started.signupRef)]);
    expect(both.map((one) => ok(one).subscriptionRef)).toEqual([first.subscriptionRef, first.subscriptionRef]);
    // GoCardless forgets a key after a month: the mandate still says what was made of it.
    go(40);
    gocardless.forgetKeys();
    expect(ok(await half().signupStatus(started.signupRef)).subscriptionRef).toBe(first.subscriptionRef);
    expect(gocardless.rows('subscriptions')).toHaveLength(1);
  });

  it('two that ask at the same moment make one', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef);
    const both = await Promise.all([half().signupStatus(started.signupRef), half().signupStatus(started.signupRef), half().signupStatus(started.signupRef)]);
    expect(new Set(both.map((one) => ok(one).subscriptionRef)).size).toBe(1);
    expect(gocardless.rows('subscriptions')).toHaveLength(1);
    expect(gocardless.rows('payments').filter((one) => one['amount'] === 2000)).toHaveLength(1);
  });

  it.each([0, 1, 9])('is finished though the joining fee could not be asked for, and asks for it once, looked at %i days later', async (days) => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef);
    gocardless.fail(1, 500, /POST \/payments$/);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    go(days);
    for (let i = 0; i < 3; i += 1) await status(ref);
    expect(gocardless.rows('subscriptions')).toHaveLength(1);
    const fee = (await periods(ref)).filter((one) => one.kind === 'fee');
    expect(fee).toMatchObject([{ amount: '20.00', joiningFee: '20.00', state: 'open' }]);
    expect(fee[0]!.start).toBe(fee[0]!.end);
    // With the first debit, or on the first day it still can be.
    expect(day(fee[0]!.start)).toBe({ 0: '2027-01-07', 1: '2027-01-08', 9: '2027-01-18' }[days]);
  });

  it('says that the joining fee is missing where GoCardless refuses it, and the membership stands', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef);
    gocardless.fail(1, 422, /POST \/payments$/);
    const signup = ok(await half().signupStatus(started.signupRef));
    expect(signup.status).toBe('completed');
    const ref = signup.subscriptionRef!;
    expect((await status(ref)).status).not.toBe('ended');
    const [fee] = await periods(ref);
    expect(fee).toMatchObject({ kind: 'fee', state: 'failed', amount: '20.00', currency: 'EUR', chargeRef: null, paidAt: null });
    expect(fee!.failureMessage).toContain('joining fee');
    // It is collected another way now, so nothing asks for it later.
    go(30);
    await status(ref);
    expect(gocardless.rows('payments').some((one) => one['amount'] === 2000)).toBe(false);
    expect((await periods(ref))[0]).toMatchObject({ kind: 'fee', state: 'failed' });
  });

  it('answers the same open sign-up again with a page of its own, and a new one for other terms', async () => {
    const first = ok(await half().startSignup(await input()));
    const again = ok(await half().startSignup(await input({ knownRef: first.signupRef })));
    expect(again.signupRef).toBe(first.signupRef);
    expect(again.url).not.toBe(first.url);
    const other = ok(await half().startSignup(await input({ quantity: 2 })));
    expect(other.signupRef).not.toBe(first.signupRef);
    // The page that was replaced is ended: nobody can finish both.
    expect(gocardless.row('billing_requests', first.signupRef)['status']).toBe('cancelled');
    expect(ok(await half().startSignup(await input({ quantity: 2 }))).signupRef).toBe(other.signupRef);
  });

  it('ends a page nobody finished in seven days, so that nobody can later', async () => {
    const started = ok(await half().startSignup(await input()));
    expect(started.expiresAt).toBe(START + SIGNUP_LIFETIME_MS);
    clock = started.expiresAt! + 1;
    expect(ok(await half().signupStatus(started.signupRef)).status).toBe('expired');
    expect(gocardless.row('billing_requests', started.signupRef)['status']).toBe('cancelled');
  });
});

describe('a member who did not ask to start early', () => {
  const FIRST = Date.parse('2027-01-20T00:00:00.000Z');

  it('is charged first on their start date: the subscription starts that day, and the joining fee with it', async () => {
    const ref = await member({ firstChargeAt: FIRST, firstChargeFor: 'start', joiningFee: '20.00' });
    expect(gocardless.row('subscriptions', ref)['start_date']).toBe('2027-01-20');
    expect(gocardless.rows('payments')).toMatchObject([{ amount: 2000, charge_date: '2027-01-20' }]);
    const state = await status(ref);
    expect(state).toMatchObject({ status: 'delayed', firstChargeAt: FIRST, currentPeriodStart: null, currentPeriodEnd: null });
    until('2027-01-19');
    expect((await status(ref)).status).toBe('delayed');
    expect((await periods(ref)).filter((one) => one.state === 'paid')).toEqual([]);
    until('2027-01-22');
    expect(await status(ref)).toMatchObject({ status: 'active', firstChargeAt: null });
    expect((await periods(ref)).map((one) => [one.kind, one.state, day(one.start), day(one.end)])).toEqual([['fee', 'paid', '2027-01-20', '2027-01-20'], ['period', 'paid', '2027-01-20', '2027-02-20']]);
  });

  it('a start late in the evening of its day is still that day; an end of free days is never charged before its moment', async () => {
    const evening = Date.parse('2027-01-20T06:00:00.000Z');
    expect(gocardless.row('subscriptions', await member({ firstChargeAt: evening, firstChargeFor: 'start' }))['start_date']).toBe('2027-01-20');
    fake();
    expect(gocardless.row('subscriptions', await member({ firstChargeAt: evening }))['start_date']).toBe('2027-01-21');
  });

  it('is charged as soon as the mandate allows when the page is finished after that day', async () => {
    const started = ok(await half().startSignup(await input({ firstChargeAt: START + 3 * DAY_MS, firstChargeFor: 'start' })));
    go(3);
    gocardless.finish(started.signupRef);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    const mandate = gocardless.rows('mandates')[0]!;
    expect(gocardless.row('subscriptions', ref)['start_date']).toBe(mandate['next_possible_charge_date']);
  });

  it('says nothing of a trial to anybody', async () => {
    await member({ firstChargeAt: FIRST, firstChargeFor: 'start' });
    expect(JSON.stringify(gocardless.requests.map((one) => one.body))).not.toMatch(/trial/i);
  });

  it('ends before it began: nothing is ever taken, the joining fee included', async () => {
    const ref = await member({ firstChargeAt: FIRST, firstChargeFor: 'start', joiningFee: '20.00' });
    expect(ok(await half().cancel(ref, { at: 'period_end' }))).toMatchObject({ status: 'delayed', cancelAtPeriodEnd: true });
    until('2027-01-21');
    expect(await status(ref)).toMatchObject({ status: 'ended' });
    until('2027-04-01');
    gocardless.catchUp();
    expect(gocardless.rows('payments').filter((one) => one['status'] !== 'cancelled')).toEqual([]);
  });
});

describe('a debit on its way', () => {
  it('is open, then processing, then paid, and the member is active and not delayed while they wait', async () => {
    const ref = await member();
    // The first day a new mandate allows is two working days on: the 7th.
    expect(await status(ref)).toMatchObject({ status: 'active', firstChargeAt: null, currentPeriodStart: null, delayedMethod: true, quantity: 1, unitAmount: '49.00', foreign: false });
    expect((await periods(ref)).map((one) => one.state)).toEqual(['open']);
    until('2027-01-06');
    expect(await periods(ref)).toMatchObject([{ state: 'processing', paidAt: null, paidWith: { method: 'direct_debit', label: 'SEPA Direct Debit', delayed: true } }]);
    until('2027-01-14');
    const [paid] = await periods(ref);
    expect(paid).toMatchObject({ state: 'paid', amount: '49.00' });
    expect([day(paid!.start), day(paid!.end), day(paid!.paidAt)]).toEqual(['2027-01-07', '2027-02-07', '2027-01-07']);
    // The next debit is what the time runs to: the 7th is a Sunday.
    expect(day((await status(ref)).currentPeriodEnd)).toBe('2027-02-08');
  });

  it('a debit the bank does not pay is past due, and a later one that is paid ends that', async () => {
    const ref = await member();
    until('2027-01-14');
    gocardless.bank(ref, 'failed');
    until('2027-02-15');
    expect(await status(ref)).toMatchObject({ status: 'past_due', failedAttempts: 1 });
    expect((await periods(ref)).at(-1)).toMatchObject({ state: 'failed', chargeRef: null, failureMessage: 'The member’s bank did not pay this debit.' });
    gocardless.bank(ref, 'confirmed');
    until('2027-03-15');
    expect(await status(ref)).toMatchObject({ status: 'active', failedAttempts: 0 });
  });

  it('a mandate cancelled at the bank ends the membership, with the day it happened', async () => {
    const ref = await member();
    until('2027-01-14');
    gocardless.cancelMandate((gocardless.row('subscriptions', ref)['links'] as Record<string, string>)['mandate']!);
    const at = clock;
    go(5);
    expect(await status(ref)).toMatchObject({ status: 'ended', endedAt: at });
    expect(code(await half().pause(ref))).toBe('SUBSCRIPTION_ENDED');
  });

  it('a set number of payments runs to the end of the last one, though GoCardless calls it finished sooner', async () => {
    const ref = await member({ priceRef: await price('49.00', 2) });
    // Its last payment is made, and GoCardless takes no more changes, but still calls it active.
    until('2027-02-05');
    expect(gocardless.row('subscriptions', ref)).toMatchObject({ status: 'active', upcoming_payments: [] });
    const state = await status(ref);
    expect([state.status, day(state.cancelAt)]).toEqual(['active', '2027-03-08']);
    expect(ok(await half().cancel(ref, { at: 'period_end' }))).toMatchObject({ status: 'active' });
    until('2027-02-09');
    expect(gocardless.row('subscriptions', ref)['status']).toBe('finished');
    until('2027-02-20');
    expect((await periods(ref)).map((one) => one.state)).toEqual(['paid', 'paid']);
    expect((await status(ref)).status).toBe('active');
    until('2027-03-12');
    const over = await status(ref);
    expect([over.status, day(over.endedAt)]).toEqual(['ended', '2027-03-08']);
  });

  it.each([false, true])('one whose last payment is made can still be ended at once (called finished: %s)', async (finished) => {
    const ref = await member({ priceRef: await price('49.00', 1) });
    until(finished ? '2027-01-14' : '2027-01-05');
    expect(gocardless.row('subscriptions', ref)['status']).toBe(finished ? 'finished' : 'active');
    expect(ok(await half().cancel(ref, { at: 'now' })).status).toBe('ended');
    go(1);
    expect((await status(ref)).status).toBe('ended');
  });

  it('a subscription changed by hand in GoCardless is told apart', async () => {
    const ref = await member({ quantity: 2 });
    await gocardless.http(`https://api-sandbox.gocardless.com/subscriptions/${ref}`, { method: 'PUT', headers: { authorization: `Bearer ${credentials.access_token}`, 'GoCardless-Version': '2015-07-06' }, body: JSON.stringify({ subscriptions: { amount: 9701 } }) });
    expect(await status(ref)).toMatchObject({ foreign: true, unitAmount: null });
  });
});

describe('an end asked for', () => {
  it('at the end of the paid period: no later debit is made, one already made is stopped, and then it is over', async () => {
    const ref = await member();
    until('2027-02-04');
    // The February debit is made and has not gone to the bank.
    expect((await periods(ref)).map((one) => one.state)).toEqual(['paid', 'open']);
    const state = ok(await half().cancel(ref, { at: 'period_end' }));
    expect(state).toMatchObject({ status: 'active', cancelAtPeriodEnd: true, cancelAt: null });
    expect((await periods(ref)).map((one) => one.state)).toEqual(['paid', 'void']);
    until('2027-02-08');
    expect(await status(ref)).toMatchObject({ status: 'ended' });
    expect(gocardless.row('subscriptions', ref)['status']).toBe('cancelled');
    until('2027-06-01');
    gocardless.catchUp();
    expect(gocardless.rows('payments').filter((one) => one['status'] === 'confirmed')).toHaveLength(1);
  });

  it('a debit that has gone to the bank is collected, and the member keeps the month it pays for', async () => {
    const ref = await member();
    until('2027-02-06');
    expect((await periods(ref)).at(-1)!.state).toBe('processing');
    expect(ok(await half().cancel(ref, { at: 'period_end' })).cancelAtPeriodEnd).toBe(true);
    until('2027-02-15');
    expect(await status(ref)).toMatchObject({ status: 'active', cancelAtPeriodEnd: true });
    until('2027-03-12');
    expect((await status(ref)).status).toBe('ended');
    expect(gocardless.rows('payments').filter((one) => one['status'] === 'confirmed')).toHaveLength(2);
  });

  it('on a day: it goes on being charged to that day and not after', async () => {
    const ref = await member();
    until('2027-01-14');
    const end = Date.parse('2027-04-07T00:00:00.000Z');
    expect(ok(await half().cancel(ref, { at: end }))).toMatchObject({ status: 'active', cancelAt: end, cancelAtPeriodEnd: false });
    expect(gocardless.row('subscriptions', ref)['status']).toBe('active');
    for (const at of ['2027-02-14', '2027-03-14', '2027-04-02', '2027-04-06']) {
      until(at);
      expect((await status(ref)).status, at).toBe('active');
    }
    until('2027-04-08');
    expect((await status(ref)).status).toBe('ended');
    expect(gocardless.rows('payments').filter((one) => one['status'] === 'confirmed').map((one) => one['charge_date'])).toEqual(['2027-01-07', '2027-02-08', '2027-03-08']);
  });

  it('is taken back while the paid time runs, and the debits go on', async () => {
    const ref = await member();
    until('2027-01-20');
    await half().cancel(ref, { at: 'period_end' });
    expect(gocardless.row('subscriptions', ref)['status']).toBe('paused');
    expect(ok(await half().undoCancel(ref))).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    until('2027-02-20');
    expect((await periods(ref)).map((one) => one.state)).toEqual(['paid', 'paid']);
  });

  it('is kept by the next read when GoCardless went away half way through', async () => {
    const ref = await member();
    until('2027-01-20');
    gocardless.fail(1, 503, /pause$/);
    expect(code(await half().cancel(ref, { at: 'period_end' }))).toBe('UNAVAILABLE');
    expect(gocardless.row('subscriptions', ref)['status']).toBe('active');
    expect(await status(ref)).toMatchObject({ status: 'active', cancelAtPeriodEnd: true });
    expect(gocardless.row('subscriptions', ref)['status']).toBe('paused');
  });

  it('now: nothing more goes to the bank', async () => {
    const ref = await member({ joiningFee: '20.00' });
    expect((await periods(ref)).map((one) => one.state)).toEqual(['open', 'open']);
    expect(ok(await half().cancel(ref, { at: 'now' })).status).toBe('ended');
    until('2027-03-01');
    gocardless.catchUp();
    expect(gocardless.rows('payments').map((one) => one['status'])).toEqual(['cancelled', 'cancelled']);
  });
});

describe('a pause', () => {
  it('is staff’s to give: the half does not say it can end one by itself', () => {
    expect(half().resumesAtOnce).toBeUndefined();
    expect(half().changesAtOnce).toBe(false);
    expect(half().priceChangeLeadDays).toBe(14);
  });

  it('stops the debit that is made and not sent, and is taken back only while paid time runs', async () => {
    const ref = await member();
    until('2027-02-04');
    expect(ok(await half().pause(ref))).toMatchObject({ status: 'paused', pausedBy: 'request' });
    expect((await periods(ref)).map((one) => one.state)).toEqual(['paid', 'void']);
    until('2027-02-20');
    expect(code(await half().resume(ref, { at: 'renewal', idempotencyKey: 'r' }))).toBe('INVALID_REQUEST');
    expect(code(await half().resume(ref, { idempotencyKey: 'r' }))).toBe('NOT_SUPPORTED');
  });
});

describe('an account two people sign for', () => {
  it('waits for the second one, and its joining fee is asked for once though it cannot be written down', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef, 'second signature');
    const { status: signed, subscriptionRef } = ok(await half().signupStatus(started.signupRef));
    expect(signed).toBe('completed');
    expect(ok(await half().signupStatus(started.signupRef)).subscriptionRef).toBe(subscriptionRef);
    expect(await status(subscriptionRef!)).toMatchObject({ status: 'pending' });
    expect(await periods(subscriptionRef!)).toMatchObject([{ kind: 'fee', state: 'open', amount: '20.00' }]);
    gocardless.approve((gocardless.row('subscriptions', subscriptionRef!)['links'] as Record<string, string>)['mandate']!);
    expect(await status(subscriptionRef!)).toMatchObject({ status: 'active' });
    expect((await periods(subscriptionRef!)).map((one) => one.kind)).toEqual(['fee', 'period']);
  });

  it('is over at once when it is ended before that', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef, 'second signature');
    const { subscriptionRef } = ok(await half().signupStatus(started.signupRef));
    expect(ok(await half().cancel(subscriptionRef!, { at: 'period_end' })).status).toBe('ended');
    expect((await periods(subscriptionRef!)).map((one) => one.state)).toEqual(['void']);
  });
});

describe('the page', () => {
  it('lets nobody change the currency, and is asked for in a language it speaks', async () => {
    for (const [locale, language] of [['de-DE', 'de'], ['nl', 'nl'], ['no-NO', 'nb'], ['ar', undefined], ['ja-JP', undefined]] as const) {
      ok(await half().startSignup(await input({ locale, membershipId: `m-${locale}`, idempotencyKey: `m-${locale}` })));
      const asked = sent('POST', /billing_request_flows$/).at(-1)!.body!['billing_request_flows'] as Record<string, unknown>;
      expect([asked['lock_currency'], asked['language']]).toEqual([true, language]);
    }
  });

  it('is not opened for an Adminium that has no name to come back to', async () => {
    for (const back of ['http://192.0.2.4:4600/join', 'http://[2001:db8::1]/join']) expect(code(await half().startSignup(await input({ cancelUrl: back })))).toBe('INVALID_REQUEST');
    expect(sent('POST', /billing_requests$/)).toHaveLength(0);
    ok(await half().startSignup(await input({ successUrl: 'http://localhost:4600/join' })));
  });

  it('is not opened for a joining fee too small to collect', async () => {
    expect(code(await half().startSignup(await input({ joiningFee: '0.50' })))).toBe('INVALID_REQUEST');
    expect(ok(await half().startSignup(await input({ joiningFee: '0' }))).signupRef).toMatch(/^BRQ/);
  });
});

describe('a debit the bank refuses before its day', () => {
  it.each(['failed', 'charged_back'] as const)('is a missed payment at once (%s)', async (how) => {
    const started = ok(await half().startSignup(await input()));
    gocardless.finish(started.signupRef);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    const [first] = await periods(ref);
    expect([first!.state, first!.start! > clock]).toEqual(['open', true]);
    gocardless.move(first!.periodRef, how);
    expect(await status(ref)).toMatchObject({ status: 'past_due', failedAttempts: 1, currentPeriodStart: null });
  });
});

describe('a debit that was made, stopped, and is wanted after all', () => {
  const live = async (ref: string) => (await periods(ref)).filter((one) => one.state !== 'void').map((one) => [one.kind, one.amount, day(one.start)]);

  it('is asked for again with the joining fee when a cancel is taken back, once', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    const before = await live(ref);
    expect(before.map((one) => one[0])).toEqual(['fee', 'period']);
    ok(await half().cancel(ref, { at: 'period_end' }));
    expect(await live(ref)).toEqual([]);
    ok(await half().undoCancel(ref));
    expect(await live(ref)).toEqual(before);
    ok(await half().undoCancel(ref));
    expect(await live(ref)).toEqual(before);
    // Its payment is one of the subscription's: it pays for its time, and can be stopped again.
    ok(await half().cancel(ref, { at: 'period_end' }));
    expect(await live(ref)).toEqual([]);
    ok(await half().undoCancel(ref));
    until('2027-01-14');
    expect(await status(ref)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    expect((await periods(ref)).filter((one) => one.state === 'paid')).toHaveLength(2);
  });

  it('is asked for again when a pause ends before the period it was for', async () => {
    const ref = await member();
    until('2027-02-04');
    const before = await live(ref);
    expect(before).toHaveLength(2);
    ok(await half().pause(ref));
    expect(await live(ref)).toHaveLength(1);
    ok(await half().resume(ref, { at: 'renewal', idempotencyKey: 'r1' } as never));
    expect(await live(ref)).toEqual(before);
    until('2027-03-20');
    expect((await live(ref)).map((one) => one[2])).toEqual(['2027-01-07', '2027-02-08', '2027-03-08']);
  });

  it('is not asked for twice where GoCardless makes it itself', async () => {
    const ref = await member();
    until('2027-01-20');
    ok(await half().cancel(ref, { at: 'period_end' }));
    ok(await half().undoCancel(ref));
    expect(await live(ref)).toHaveLength(1);
    until('2027-02-20');
    expect(await live(ref)).toHaveLength(2);
  });
});

describe('a subscription that is paused', () => {
  it('takes no change at GoCardless: an end is taken back by starting it first, and one cut short there keeps its end', async () => {
    const ref = await member();
    until('2027-01-20');
    await half().cancel(ref, { at: 'period_end' });
    gocardless.fail(1, 503, /PUT .subscriptions/);
    expect(code(await half().undoCancel(ref))).toBe('UNAVAILABLE');
    expect(await status(ref)).toMatchObject({ cancelAtPeriodEnd: true });
    expect(gocardless.row('subscriptions', ref)['status']).toBe('paused');
    expect(ok(await half().undoCancel(ref))).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
  });

  it('is paused again after another price, whether or not that was taken', async () => {
    const ref = await member();
    until('2027-01-20');
    await half().pause(ref);
    const change = { priceRef: await price('59.00'), quantity: 1, when: 'renewal', returnUrl: '', idempotencyKey: 'c1' } as const;
    gocardless.fail(1, 503, /PUT .subscriptions/);
    expect(code(await half().changePrice(ref, change))).toBe('UNAVAILABLE');
    expect(gocardless.row('subscriptions', ref)).toMatchObject({ status: 'paused', amount: 4900 });
    expect(ok(await half().changePrice(ref, change)).subscription).toMatchObject({ status: 'paused', unitAmount: '59.00' });
    expect(gocardless.row('subscriptions', ref)).toMatchObject({ status: 'paused', amount: 5900 });
  });

  it('can be told to end with the time that is paid', async () => {
    const ref = await member();
    until('2027-01-20');
    await half().pause(ref);
    expect(ok(await half().cancel(ref, { at: 'period_end' }))).toMatchObject({ status: 'active', cancelAtPeriodEnd: true });
    expect(gocardless.row('subscriptions', ref)['status']).toBe('paused');
    until('2027-02-20');
    expect((await status(ref)).status).toBe('ended');
    expect(gocardless.rows('payments')).toHaveLength(1);
  });
});

describe('another price', () => {
  it('is still the one it says once it has ended, though GoCardless shows the first amount again', async () => {
    const ref = await member();
    until('2027-01-20');
    const dearer = await price('59.00');
    await half().changePrice(ref, { priceRef: dearer, quantity: 1, when: 'renewal', returnUrl: '', idempotencyKey: 'c1' });
    expect(ok(await half().cancel(ref, { at: 'now' }))).toMatchObject({ status: 'ended', priceRef: dearer, unitAmount: '59.00', foreign: false });
    expect(gocardless.row('subscriptions', ref)['amount']).toBe(4900);
  });

  it('is taken from the next debit, for every place, and only with the same period', async () => {
    const ref = await member({ quantity: 2 });
    until('2027-01-20');
    const dearer = await price('59.00');
    const change = ok(await half().changePrice(ref, { priceRef: dearer, quantity: 2, when: 'renewal', returnUrl: 'https://club.example.test', idempotencyKey: 'c1' }));
    expect(change).toMatchObject({ approveUrl: null, differenceRef: null, subscription: { priceRef: dearer, unitAmount: '59.00', quantity: 2, foreign: false } });
    until('2027-02-20');
    expect((await periods(ref)).map((one) => one.amount)).toEqual(['98.00', '118.00']);
    const weekly = await price('15.00', null, 'week');
    expect(await half().changePrice(ref, { priceRef: weekly, quantity: 2, when: 'renewal', returnUrl: 'https://club.example.test', idempotencyKey: 'c2' })).toMatchObject({ ok: false, code: 'INVALID_REQUEST' });
  });
});

describe('money that went back after it was paid', () => {
  async function paid() {
    const ref = await member();
    until('2027-01-14');
    const [period] = await periods(ref);
    return { ref, charge: period!.chargeRef! };
  }

  it('a debit that fails after it was confirmed is a dispute that was lost, in both halves', async () => {
    const { ref, charge } = await paid();
    go(1);
    const delivery = gocardless.deliver([gocardless.move(charge, 'failed')]);
    const lost = { kind: 'dispute', dispute: { status: 'lost', amount: '49.00', currency: 'EUR', openedAt: clock } };
    expect(ok(await payments().verifyWebhook(delivery))).toMatchObject({ ...lost, paymentRef: charge });
    expect(ok(await half().readEvent(delivery))).toMatchObject({ ...lost, chargeRef: charge, subscriptionRef: ref });
    expect((await periods(ref))[0]).toMatchObject({ state: 'failed' });
    expect((await status(ref)).status).toBe('past_due');
  });

  it('one that never went through is no dispute', async () => {
    const ref = await member();
    gocardless.bank(ref, 'failed');
    until('2027-01-14');
    gocardless.catchUp();
    const event = gocardless.events.find((one) => one['action'] === 'failed')!;
    const read = ok(await payments().verifyWebhook(gocardless.deliver([event])));
    expect(read.kind).toBe('checkout');
    expect(read.dispute).toBeUndefined();
    expect(ok(await half().readEvent(gocardless.deliver([event]))).kind).toBe('period');
  });

  it('a bank that takes the money back, and gives it again', async () => {
    const { ref, charge } = await paid();
    go(20);
    expect(ok(await payments().verifyWebhook(gocardless.deliver([gocardless.move(charge, 'charged_back')]))).dispute).toMatchObject({ status: 'lost', amount: '49.00' });
    expect((await periods(ref))[0]).toMatchObject({ state: 'failed', failureMessage: 'The member’s bank took this debit back.' });
    expect(ok(await payments().verifyWebhook(gocardless.deliver([gocardless.move(charge, 'confirmed', 'chargeback_cancelled')]))).dispute).toMatchObject({ status: 'won' });
  });

  it('is not guessed at while GoCardless cannot be asked: the delivery is refused, so it comes again', async () => {
    const { charge } = await paid();
    const delivery = gocardless.deliver([gocardless.move(charge, 'failed')]);
    gocardless.fail(1, 500, /events/);
    expect(await payments().verifyWebhook(delivery)).toMatchObject({ ok: false, code: 'UNAVAILABLE' });
    expect(ok(await payments().verifyWebhook(delivery)).kind).toBe('dispute');
  });
});

describe('a debit whose day has passed over', () => {
  /** A look a day. */
  const daily = async (to: string, ref: string) => {
    while (clock < Date.parse(`${to}T09:00:00.000Z`)) {
      go(1);
      gocardless.catchUp();
      await status(ref);
    }
  };
  const months = () => gocardless.rows('payments').filter((one) => one['status'] !== 'cancelled').map((one) => String(one['charge_date'])).sort();
  const monthly = async (currency: string, cycles: number | null = null) =>
    ok(await half().ensurePrice({ productKey: 'a', planKey: 'm', name: 'Month', amount: '49.00', currency, interval: 'month', intervalCount: 1, maxCycles: cycles, idempotencyKey: 'm' })).priceRef;

  it.each([
    ['EUR', '2027-02-03'],
    ['EUR', '2027-02-05'],
    ['GBP', '2027-02-05'],
    ['GBP', '2027-02-08'],
  ])('%s: a cancel or a pause taken back on %s loses no month and takes none twice', async (currency, back) => {
    for (const stop of ['cancel', 'pause'] as const) {
      clock = START;
      fake();
      const ref = await member({ priceRef: await monthly(currency) });
      await daily('2027-01-20', ref);
      ok(stop === 'cancel' ? await half().cancel(ref, { at: 'period_end' }) : await half().pause(ref));
      await daily(back, ref);
      ok(stop === 'cancel' ? await half().undoCancel(ref) : await half().resume(ref, { at: 'renewal', idempotencyKey: 'r' }));
      await daily('2027-04-20', ref);
      expect(months().map((one) => one.slice(0, 7))).toEqual(['2027-01', '2027-02', '2027-03', '2027-04']);
      expect(await status(ref)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    }
  });

  it('is asked for when a weekend moved the first debit, and the cancel is taken back on the last day', async () => {
    until('2027-01-28');
    const ref = await member({ firstChargeAt: Date.parse('2027-02-06T00:00:00.000Z'), firstChargeFor: 'start' });
    until('2027-02-20');
    ok(await half().cancel(ref, { at: 'period_end' }));
    until('2027-03-07');
    ok(await half().undoCancel(ref));
    until('2027-04-20');
    gocardless.catchUp();
    expect(months().map((one) => one.slice(0, 7))).toEqual(['2027-02', '2027-03', '2027-04']);
  });

  it('of a set number of payments, a pause changes neither how many are taken nor how many are owed', async () => {
    for (const [paused, resumed] of [['2027-01-20', '2027-02-05'], ['2027-02-04', '2027-02-04'], ['2027-02-04', '2027-02-05']] as const) {
      clock = START;
      fake();
      const ref = await member({ priceRef: await monthly('EUR', 3) });
      await daily(paused, ref);
      ok(await half().pause(ref));
      await daily(resumed, ref);
      ok(await half().resume(ref, { at: 'renewal', idempotencyKey: 'r' }));
      await daily('2027-09-20', ref);
      expect(months(), `${paused} to ${resumed}`).toHaveLength(3);
      expect((await status(ref)).status).toBe('ended');
    }
  });

  it.each([
    [3, '2027-03-03'],
    [3, '2027-03-04'],
    [3, '2027-03-05'],
    [2, '2027-02-04'],
    [2, '2027-02-05'],
  ])('of %i payments, a pause or a cancel taken back on %s takes every debit agreed, the last one made the moment it goes on too', async (cycles, back) => {
    for (const stop of ['pause', 'by hand', 'cancel'] as const) {
      for (const lookedAt of [false, true]) {
        for (const dearer of stop === 'cancel' ? [false] : [false, true]) {
          clock = START;
          fake();
          const ref = await member({ priceRef: await monthly('EUR', cycles) });
          await daily(cycles === 3 ? '2027-02-20' : '2027-01-20', ref);
          if (stop === 'cancel') ok(await half().cancel(ref, { at: 'period_end' }));
          else if (stop === 'pause') ok(await half().pause(ref));
          else await gocardless.http(`https://api-sandbox.gocardless.com/subscriptions/${ref}/actions/pause`, { method: 'POST', headers: { authorization: `Bearer ${credentials.access_token}`, 'GoCardless-Version': '2015-07-06' }, body: '{"subscriptions":{}}' });
          until(back);
          // Another price wakes it for a moment too: refused or not, the pause stands.
          if (dearer) {
            const priceRef = ok(await half().ensurePrice({ productKey: 'a', planKey: 'm', name: 'Month', amount: '59.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: cycles, idempotencyKey: 'm2' })).priceRef;
            await half().changePrice(ref, { priceRef, quantity: 1, when: 'renewal', returnUrl: '', idempotencyKey: 'c' });
            if (stop === 'pause') expect((await status(ref)).status).toBe('paused');
          }
          const go = () => (stop === 'cancel' ? half().undoCancel(ref) : half().resume(ref, { at: 'renewal', idempotencyKey: 'r' }));
          expect(ok(await go())).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
          if (lookedAt) ok(await go());
          await daily('2027-06-20', ref);
          // One whose day could no longer be reached is made at the end instead.
          expect(months(), `${stop}, ${lookedAt ? 'asked twice' : 'asked once'}, ${dearer ? 'dearer' : 'as it was'}`).toHaveLength(cycles);
        }
      }
    }
  });

  it('the last one of a set number, stopped and wanted after all, is taken', async () => {
    const ref = await member({ priceRef: await monthly('EUR', 2) });
    until('2027-02-04');
    ok(await half().cancel(ref, { at: 'period_end' }));
    ok(await half().undoCancel(ref));
    await daily('2027-02-20', ref);
    expect(months().map((one) => one.slice(0, 7))).toEqual(['2027-01', '2027-02']);
  });

  it.each(['EUR', 'GBP'])('%s: a weekly member who cancels and takes it back every week pays each week once', async (currency) => {
    const weekly = ok(await half().ensurePrice({ productKey: 'a', planKey: 'w', name: 'Week', amount: '10.00', currency, interval: 'week', intervalCount: 1, maxCycles: null, idempotencyKey: 'w' })).priceRef;
    const ref = await member({ priceRef: weekly });
    let turns = 0;
    for (let d = 0; d < 70; d += 1) {
      go(1);
      gocardless.catchUp();
      if (gocardless.rows('payments').some((one) => one['status'] === 'pending_submission') || d % 7 === 3) {
        ok(await half().cancel(ref, { at: 'period_end' }));
        ok(await half().undoCancel(ref));
        turns += 1;
      }
    }
    expect(turns).toBeGreaterThan(9);
    const first = Date.parse(months()[0]!);
    const weeks = months().map((one) => Math.floor((Date.parse(one) - first) / (7 * DAY_MS)));
    expect(weeks).toEqual(weeks.map((_one, at) => at));
    expect(weeks.length).toBeGreaterThanOrEqual(9);
  });

  it('a debit the business stopped in GoCardless itself is not asked for by a look', async () => {
    const ref = await member();
    until('2027-02-04');
    gocardless.catchUp();
    const waiting = gocardless.rows('payments').find((one) => one['status'] === 'pending_submission')!;
    await byHand(waiting['id'] as string, 'cancel');
    await daily('2027-02-20', ref);
    expect(months().map((one) => one.slice(0, 7))).toEqual(['2027-01']);
  });
});

describe('a joining fee nobody can ask for any more', () => {
  const asked = () => sent('POST', /\/payments$/).filter((one) => (one.body as { payments: { amount: number } }).payments.amount === 2000).length;
  it.each([null, 2, 1])('refused once it is not asked for again, of %s payments', async (cycles) => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00', priceRef: await price('49.00', cycles) })));
    gocardless.finish(started.signupRef);
    gocardless.fail(1, 422, /POST \/payments$/);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    gocardless.forgetKeys();
    // Refused in the sign-up, or by the look right after it: written down there.
    for (let i = 0; i < 25; i += 1) {
      await status(ref);
      go(1);
    }
    expect(asked()).toBe(1);
    expect((await periods(ref)).filter((one) => one.kind === 'fee')).toMatchObject([{ state: 'failed' }]);
  });

  it('is not asked for once all that was agreed is over', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00', priceRef: await price('49.00', 1) })));
    gocardless.finish(started.signupRef);
    gocardless.fail(1, 503, /POST \/payments$/);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    until('2030-06-03');
    expect((await status(ref)).status).toBe('ended');
    expect(asked()).toBe(1);
  });
});

describe('a mandate GoCardless replaced', () => {
  it('has the payments of the old one, so nothing is asked for a second time', async () => {
    const started = ok(await half().startSignup(await input({ joiningFee: '20.00' })));
    gocardless.finish(started.signupRef);
    const ref = ok(await half().signupStatus(started.signupRef)).subscriptionRef!;
    until('2027-02-20');
    const before = await periods(ref);
    expect(before).toHaveLength(3);
    const mandate = (gocardless.row('subscriptions', ref)['links'] as { mandate: string }).mandate;
    gocardless.replace(mandate);
    gocardless.forgetKeys();
    expect(await periods(ref)).toEqual(before);
    expect((await status(ref)).status).toBe('active');
    expect(ok(await half().signupStatus(started.signupRef)).subscriptionRef).toBe(ref);
    ok(await half().cancel(ref, { at: 'period_end' }));
    ok(await half().undoCancel(ref));
    expect(gocardless.rows('subscriptions')).toHaveLength(1);
    expect(gocardless.rows('payments')).toHaveLength(3);
    until('2027-03-20');
    expect(gocardless.rows('payments')).toHaveLength(4);
  });
});

describe('two at the same moment', () => {
  it('a look that pauses while a cancel is taken back does not keep the membership stopped', async () => {
    const ref = await member();
    until('2027-01-20');
    ok(await half().cancel(ref, { at: 'period_end' }));
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => (release = done));
    let reader: Promise<unknown> | null = null;
    const slow = createGocardlessSubscriptions(
      {
        http: async (url, init) => {
          if (init?.method === 'POST' && url.endsWith('/actions/pause')) await gate;
          return gocardless.http(url, init);
        },
        credentials,
        mode: 'test',
      },
      { now },
    );
    const undoer = createGocardlessSubscriptions(
      {
        http: async (url, init) => {
          const answer = await gocardless.http(url, init);
          if (init?.method === 'POST' && url.endsWith('/actions/resume') && reader === null) {
            reader = slow.status(ref);
            await new Promise((done) => setTimeout(done, 20));
          }
          return answer;
        },
        credentials,
        mode: 'test',
      },
      { now },
    );
    ok(await undoer.undoCancel(ref));
    release();
    await reader;
    expect(await status(ref)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    until('2027-03-20');
    gocardless.catchUp();
    expect(gocardless.rows('payments').filter((one) => one['status'] !== 'cancelled')).toHaveLength(3);
  });
});

describe('a debit that failed after it was paid', () => {
  it('and is asked for again and paid is a dispute lost, then won, and one paid at once is neither', async () => {
    const ref = await member();
    until('2027-01-14');
    const [one] = await periods(ref);
    gocardless.move(one!.periodRef, 'failed');
    const failedAt = clock;
    go(1);
    await byHand(one!.periodRef, 'retry');
    go(4);
    gocardless.move(one!.periodRef, 'confirmed');
    go(1);
    for (const reader of [half(), payments()]) {
      const events = (ok(await reader.listMissedEvents(new Date(START).toISOString() + '|')) as { events: readonly { type: string; dispute?: { status: string; openedAt: number } | null }[] }).events;
      const told = events.filter((event) => event.type === 'payments.failed' || event.type === 'payments.confirmed').map((event) => event.dispute?.status ?? null);
      expect(told).toEqual([null, 'lost', 'won']);
      expect(new Set(events.flatMap((event) => (event.dispute == null ? [] : [Math.floor(event.dispute.openedAt / 1000)])))).toEqual(new Set([Math.floor(failedAt / 1000)]));
    }
  });
});

describe('events the list shows late, or many at one moment', () => {
  const all = async (cursor: string | null): Promise<{ ids: string[]; cursor: string | null }> => {
    const ids: string[] = [];
    for (let i = 0; i < 20; i += 1) {
      const page: SubscriptionMissedEvents = ok(await half().listMissedEvents(cursor));
      ids.push(...page.events.map((one) => one.eventId));
      cursor = page.cursor;
      expect(cursor?.length ?? 0).toBeLessThanOrEqual(1024);
      if (!page.more) break;
    }
    return { ids, cursor };
  };

  it('tells one that appears after newer ones were told, and none twice', async () => {
    const ref = await member();
    until('2027-01-14');
    const [one] = await periods(ref);
    const late = gocardless.move(one!.periodRef, 'failed');
    gocardless.events.splice(gocardless.events.indexOf(late), 1);
    clock += 2000;
    await member({ membershipId: 'mbr_other', idempotencyKey: 'other' });
    clock += 5000;
    const first = await all(null);
    gocardless.events.push(late);
    go(1);
    const second = await all(first.cursor);
    expect(first.ids).not.toContain(late.id);
    expect(second.ids).toContain(late.id);
    expect(new Set([...first.ids, ...second.ids]).size).toBe(first.ids.length + second.ids.length);
    expect((await all(second.cursor)).ids).toEqual([]);
  });

  it.each([150, 250, 700])('tells all of %i at one moment, once', async (count) => {
    const ref = await member();
    until('2027-01-14');
    const [one] = await periods(ref);
    const from = clock;
    const made = Array.from({ length: count }, () => gocardless.move(one!.periodRef, 'confirmed', 'paid_out').id);
    clock += 60_000;
    const told = await all(`${new Date(from).toISOString()}|`);
    const mine = told.ids.filter((id) => made.includes(id));
    expect([...mine].sort()).toEqual([...made].sort());
    expect((await all(told.cursor)).ids).toEqual([]);
  });
});

describe('one delivery with many events', () => {
  it('answers the gravest, and the list holds them all', async () => {
    const mia = await member();
    const ben = await member({ membershipId: 'mbr_ben', idempotencyKey: 'mbs:ben' });
    until('2027-01-14');
    const charge = (await periods(ben))[0]!.chargeRef!;
    const ordinary = gocardless.events.filter((one) => ['confirmed', 'submitted', 'created'].includes(one['action'] as string));
    const batch = [...ordinary, gocardless.move(charge, 'charged_back')];
    expect(ok(await half().readEvent(gocardless.deliver(batch)))).toMatchObject({ type: 'payments.charged_back', subscriptionRef: ben });
    go(0.01);
    const seen: string[] = [];
    let cursor: string | null = new Date(START).toISOString() + '|';
    for (;;) {
      const page: SubscriptionMissedEvents = ok(await half().listMissedEvents(cursor));
      seen.push(...page.events.map((one) => `${one.type} ${one.subscriptionRef === mia ? 'mia' : one.subscriptionRef === ben ? 'ben' : one.membershipId ?? '-'}`));
      cursor = page.cursor;
      if (!page.more) break;
    }
    expect(seen).toContain('payments.confirmed mia');
    expect(seen).toContain('payments.charged_back ben');
    expect(seen).toContain('billing_requests.fulfilled mbr_ben');
    expect(ok(await half().listMissedEvents(cursor)).events).toEqual([]);
  });

  it('a list too long for one look is read a shorter time at a time, and nothing is skipped', async () => {
    const ref = await member();
    until('2027-01-14');
    gocardless.catchUp();
    const charge = (await periods(ref))[0]!.chargeRef!;
    const from = clock;
    for (let i = 0; i < 2600; i += 1) {
      clock = from + i * 60_000;
      gocardless.move(charge, 'confirmed', 'confirmed');
    }
    clock += 5000;
    const ids = new Set<string>();
    let cursor: string | null = `${new Date(from).toISOString()}|`;
    let looks = 0;
    for (; looks < 60; looks += 1) {
      const page: SubscriptionMissedEvents = ok(await half().listMissedEvents(cursor));
      for (const one of page.events) {
        expect(ids.has(one.eventId)).toBe(false);
        ids.add(one.eventId);
      }
      cursor = page.cursor;
      if (!page.more) break;
    }
    const told = gocardless.events.filter((one) => ['payments', 'subscriptions'].includes(one['resource_type'] as string) && Date.parse(one.created_at) >= from);
    expect([...ids].sort()).toEqual(told.map((one) => one.id).sort());
    expect(ids.size).toBeGreaterThanOrEqual(2600);
    expect(looks).toBeLessThan(40);
  });

  it('refuses another secret, an altered body, a short signature and none', async () => {
    await member();
    const event = gocardless.events.at(-1)!;
    const good = gocardless.deliver([event]);
    expect(code(await half().readEvent(good))).toBe('answered');
    expect(code(await half().readEvent(gocardless.deliver([event], 'another secret')))).toBe('SIGNATURE_INVALID');
    expect(code(await half().readEvent({ ...good, rawBody: `${good.rawBody} ` }))).toBe('SIGNATURE_INVALID');
    expect(code(await half().readEvent({ ...good, headers: { 'webhook-signature': good.headers['webhook-signature']!.slice(0, 32) } }))).toBe('SIGNATURE_INVALID');
    expect(code(await half().readEvent({ ...good, headers: {} }))).toBe('SIGNATURE_INVALID');
  });
});

describe('the notes a subscription carries', () => {
  it('read back, and nothing else reads as them', () => {
    expect(notesOf('{"q":2,"f":null,"j":2000,"r":"BRQ1","e":{"at":5,"paid":true}}')).toEqual({ q: 2, f: null, j: 2000, r: 'BRQ1', e: { at: 5, paid: true } });
    for (const text of [null, '', 'null', '[]', '{}', '{"q":0}', '{"q":"2"}']) expect(notesOf(text)).toBeNull();
  });
});
