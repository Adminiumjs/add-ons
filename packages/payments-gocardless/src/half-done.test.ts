/**
 * WORK OF SEVERAL CALLS, WITH EACH OF THEM FAILING ONCE. Every action here is
 * run again and again, a different one of its calls failing each time: once
 * refused by a GoCardless that is away, once done with its answer lost. The
 * same action is then asked for again, as the engine does, or never again and
 * the membership only looked at, at once and every day. Whatever was taken months later must be what
 * is taken when nothing fails, or (never asked again) what is taken when the
 * action was not asked for at all: never something in between.
 */
import { describe, expect, it } from 'vitest';

import type { PaymentHttpClient, ProviderError, SignupInput } from '@adminium/add-on-host/contracts';

import { createGocardlessSubscriptions } from './subscriptions.ts';
import { DAY_MS } from './terms.ts';
import { createFakeGocardless, type FakeGocardless } from './testing/fake-gocardless.ts';
import { createGocardlessProvider } from './transport.ts';

const credentials = { access_token: 'made-up-token-for-members', webhook_secret: 'made-up-secret-for-members' };
type Currency = 'EUR' | 'GBP';
type Fault = 'refused' | 'lost';

/** A GoCardless of its own, with a clock, and a client one call of which can go wrong. */
function world(currency: Currency) {
  let clock = Date.parse('2027-01-05T09:00:00.000Z');
  const now = () => clock;
  const gc: FakeGocardless = createFakeGocardless({ now, token: credentials.access_token, secret: credentials.webhook_secret });
  let calls = 0;
  let wrong: { at: number; how: Fault } | null = null;
  const http: PaymentHttpClient = async (url, init) => {
    calls += 1;
    if (wrong?.at !== calls) return gc.http(url, init);
    if (wrong.how === 'refused') return { status: 503, headers: { get: () => null }, text: async () => '{"error":{"message":"Away","errors":[]}}' };
    await gc.http(url, init);
    throw new Error('the answer was lost');
  };
  const context = { http, credentials, mode: 'test' as const };
  const members = () => createGocardlessSubscriptions(context, { now });
  const ok = <T>(answer: T | ProviderError): T => {
    if ((answer as ProviderError).ok === false) throw new Error(`${(answer as ProviderError).code}: ${(answer as ProviderError).providerMessage}`);
    return answer as T;
  };
  const price = async (amount: string, maxCycles: number | null = null, interval: 'week' | 'month' = 'month') =>
    ok(await members().ensurePrice({ productKey: 'members', planKey: '1', name: 'Unlimited', amount, currency, interval, intervalCount: 1, maxCycles, idempotencyKey: 'p' })).priceRef;
  const input = async (more: Partial<SignupInput> = {}): Promise<SignupInput> => ({ priceRef: await price('49.00'), quantity: 1, customerRef: null, customerEmail: 'mia@example.test', locale: 'de-DE', firstChargeAt: null, joiningFee: null, successUrl: 'https://club.example.test/done', cancelUrl: 'https://club.example.test/join', membershipId: 'mbr_1', idempotencyKey: 'mbs:mbr_1', ...more });
  const page = async (more: Partial<SignupInput> = {}): Promise<string> => {
    const { signupRef } = ok(await members().startSignup(await input(more)));
    gc.finish(signupRef);
    return signupRef;
  };
  const until = (day: string) => {
    clock = Date.parse(`${day}T09:00:00.000Z`);
    gc.catchUp();
  };
  return {
    gc,
    now,
    ok,
    members,
    payments: () => createGocardlessProvider(context, { now }),
    price,
    input,
    page,
    until,
    member: async (more: Partial<SignupInput> = {}) => ok(await members().signupStatus(await page(more))).subscriptionRef!,
    /** A look a day, as an engine takes one. */
    async live(ref: string | null, to: string) {
      while (clock < Date.parse(`${to}T09:00:00.000Z`)) {
        clock += DAY_MS;
        gc.catchUp();
        if (ref === null) continue;
        ok(await members().status(ref));
        ok(await members().periods(ref, { since: null, cursor: null }));
      }
    },
    async counted<T>(work: () => Promise<T>): Promise<number> {
      calls = 0;
      await work();
      return calls;
    },
    async failing<T>(at: number, how: Fault, work: () => Promise<T>): Promise<T> {
      calls = 0;
      wrong = { at, how };
      try {
        return await work();
      } finally {
        wrong = null;
      }
    },
    /** The money that moved, or still will. */
    taken: () => gc.rows('payments').filter((one) => one['status'] !== 'cancelled').map((one) => `${String(one['charge_date'])} ${String(one['amount'])}`).sort(),
  };
}
type World = ReturnType<typeof world>;

interface Scenario {
  name: string;
  /** The day the action is asked for on, by currency: when its debits are made and can still be stopped, or cannot be made in time. */
  before: (w: World, currency: Currency) => Promise<string>;
  act: (w: World, ref: string) => Promise<unknown>;
}

/** The next debit has been made and waits to go to the bank. */
const debitMade: Record<Currency, string> = { EUR: '2027-02-04', GBP: '2027-02-05' };
/** Too late for the next debit to be taken on its day. */
const tooLate: Record<Currency, string> = { EUR: '2027-02-05', GBP: '2027-02-08' };
const cancelAtEnd = (w: World, ref: string) => w.members().cancel(ref, { at: 'period_end' });
const cancelNow = (w: World, ref: string) => w.members().cancel(ref, { at: 'now' });
const undo = (w: World, ref: string) => w.members().undoCancel(ref);
const pause = (w: World, ref: string) => w.members().pause(ref);
const resume = (w: World, ref: string) => w.members().resume(ref, { at: 'renewal', idempotencyKey: 'r' });
const dearer = async (w: World, ref: string) => w.members().changePrice(ref, { priceRef: await w.price('59.00'), quantity: 1, when: 'renewal', returnUrl: '', idempotencyKey: 'c' });
const member = (more: Partial<SignupInput> = {}, day?: Record<Currency, string>) => async (w: World, currency: Currency): Promise<string> => {
  const ref = await w.member(more);
  if (day !== undefined) await w.live(ref, day[currency]);
  return ref;
};
const after = (before: Scenario['before'], act: Scenario['act'], day?: Record<Currency, string>): Scenario['before'] => async (w, currency) => {
  const ref = await before(w, currency);
  w.ok(await act(w, ref) as { ok: true } | ProviderError);
  if (day !== undefined) await w.live(ref, day[currency]);
  return ref;
};
/** Paused by the business in GoCardless itself: nothing is written down. */
const byHand: Scenario['act'] = async (w, ref) => {
  await w.gc.http(`https://api-sandbox.gocardless.com/subscriptions/${ref}/actions/pause`, { method: 'POST', headers: { authorization: `Bearer ${credentials.access_token}`, 'GoCardless-Version': '2015-07-06' }, body: '{"subscriptions":{}}' });
  return { ok: true };
};
const twoPayments = async (w: World, currency: Currency) => member({ priceRef: await w.price('49.00', 2) }, debitMade)(w, currency);
const midJanuary = { EUR: '2027-01-20', GBP: '2027-01-20' };

const SCENARIOS: Scenario[] = [
  { name: 'cancel now, before the first debit', before: member({ joiningFee: '20.00' }), act: cancelNow },
  { name: 'cancel now, the next debit made', before: member({}, debitMade), act: cancelNow },
  { name: 'cancel now, during a pause', before: after(member({}, midJanuary), pause), act: cancelNow },
  { name: 'cancel now, the last debit made', before: twoPayments, act: cancelNow },
  { name: 'cancel at the end, before the first debit', before: member({ joiningFee: '20.00' }), act: cancelAtEnd },
  { name: 'cancel at the end, the next debit made', before: member({}, debitMade), act: cancelAtEnd },
  { name: 'cancel at the end, during a pause', before: after(member({}, midJanuary), pause), act: cancelAtEnd },
  { name: 'cancel at the end, the last debit made', before: twoPayments, act: cancelAtEnd },
  { name: 'cancel on a day', before: member({}, debitMade), act: (w, ref) => w.members().cancel(ref, { at: Date.parse('2027-03-20T00:00:00.000Z') }) },
  { name: 'a cancel taken back before the first debit', before: after(member({ joiningFee: '20.00' }), cancelAtEnd), act: undo },
  { name: 'a cancel taken back, the next debit stopped', before: after(member({}, debitMade), cancelAtEnd), act: undo },
  { name: 'a cancel taken back in the last days', before: after(member({}, midJanuary), cancelAtEnd, tooLate), act: undo },
  { name: 'a cancel taken back, the last debit stopped', before: after(twoPayments, cancelAtEnd), act: undo },
  { name: 'a pause, the next debit made', before: member({}, debitMade), act: pause },
  { name: 'a pause ended, the next debit stopped', before: after(member({}, debitMade), pause), act: resume },
  { name: 'a pause ended in the last days', before: after(member({}, midJanuary), pause, tooLate), act: resume },
  { name: 'a pause made in GoCardless ended in the last days', before: after(member({}, midJanuary), byHand, tooLate), act: resume },
  { name: 'another price', before: member({}, midJanuary), act: dearer },
  { name: 'another price during a pause', before: after(member({}, midJanuary), pause), act: dearer },
  { name: 'another price during a pause made in GoCardless', before: after(member({}, midJanuary), byHand), act: dearer },
  { name: 'another price for one that ends', before: after(member({}, midJanuary), cancelAtEnd), act: dearer },
  { name: 'a look when the end has come', before: async (w, currency) => { const ref = await after(member({}, midJanuary), cancelAtEnd)(w, currency); w.until('2027-02-20'); return ref; }, act: (w, ref) => w.members().status(ref) },
];
const LAST = '2027-04-20';

describe.each(['EUR', 'GBP'] as const)('a membership in %s, one call of the action failing', (currency) => {
  it.each(SCENARIOS)('$name', async ({ before, act }) => {
    /** The story from its start: what was taken by April, and how it stands. */
    const story = async (fault: { at: number; how: Fault } | null, again: boolean, asked = true) => {
      const w = world(currency);
      const ref = await before(w, currency);
      let calls = 0;
      if (asked && fault === null) calls = await w.counted(async () => w.ok((await act(w, ref)) as { ok: true } | ProviderError));
      if (fault !== null) {
        let answer = (await w.failing(fault.at, fault.how, () => act(w, ref))) as { ok: true } | ProviderError;
        if (answer.ok === false) {
          expect(answer).toMatchObject({ retryable: true });
          if (again) answer = (await act(w, ref)) as { ok: true } | ProviderError;
          // What an engine takes for done.
          if (again && answer.ok === false) expect(answer.code).toBe('SUBSCRIPTION_ENDED');
        }
      }
      w.ok(await w.members().status(ref));
      await w.live(ref, LAST);
      const state = w.ok(await w.members().status(ref));
      return { calls, now: { taken: w.taken(), status: state.status, atEnd: state.cancelAtPeriodEnd, amount: state.unitAmount } };
    };
    const whole = await story(null, true);
    const never = await story(null, true, false);
    expect(whole.calls).toBeGreaterThan(1);
    for (let at = 1; at <= whole.calls; at += 1) {
      for (const how of ['refused', 'lost'] as const) {
        expect((await story({ at, how }, true)).now, `call ${String(at)} ${how}, asked again`).toEqual(whole.now);
        const left = (await story({ at, how }, false)).now;
        // A debit asked for a day later is taken a day later.
        const loose = (one: typeof left) => ({ ...one, taken: one.taken.map((text) => text.replace(/^(\d{4}-\d{2})-\d{2}/, '$1')) });
        expect([loose(whole.now), loose(never.now)], `call ${String(at)} ${how}, never asked again`).toContainEqual(loose(left));
      }
    }
  });

  it.each([0, 1, 9])('signing up, looked at again %i days later', async (days) => {
    for (const firstChargeAt of [null, Date.parse('2027-01-25T00:00:00.000Z')]) {
      const more = { joiningFee: '20.00', firstChargeAt, firstChargeFor: 'start' as const };
      const story = async (at: number, how: Fault) => {
        const w = world(currency);
        const signup = await w.page(more);
        const calls = await w.counted(() => w.failing(at, how, () => w.members().signupStatus(signup)));
        for (let day = 0; day < days; day += 1) await w.live(null, new Date(w.now() + DAY_MS).toISOString().slice(0, 10));
        const done = w.ok(await w.members().signupStatus(signup));
        expect(done.status).toBe('completed');
        await w.live(done.subscriptionRef!, '2027-02-28');
        const amounts = w.taken().map((one) => one.split(' ')[1]);
        return { calls, fees: amounts.filter((one) => one === '2000').length, months: amounts.filter((one) => one === '4900').length > 0, subscriptions: w.gc.rows('subscriptions').length };
      };
      const { calls } = await story(0, 'refused');
      for (let at = 1; at <= calls; at += 1) for (const how of ['refused', 'lost'] as const) expect(await story(at, how), `call ${String(at)} ${how}`).toMatchObject({ fees: 1, months: true, subscriptions: 1 });
    }
  });
});

describe('a page, one call of the action failing', () => {
  const pages = { successUrl: 'https://club.example.test/done', cancelUrl: 'https://club.example.test/back' };
  const checkout = (w: World) => w.payments().createCheckout({ payable: { reference: 'ORD-1', description: 'Pack', amount: '30.00', currency: 'EUR', customerEmail: null, locale: 'de-DE' }, methods: ['direct_debit'], ...pages, attemptId: 'pat_1', idempotencyKey: 'pat_1' });
  const paid = async (w: World, day: string | null = null): Promise<string> => {
    const { ref } = w.ok(await checkout(w));
    w.gc.finish(ref);
    if (day !== null) {
      w.ok(await w.payments().complete(ref, 'k'));
      await w.live(null, day);
    }
    return ref;
  };
  const cases: { name: string; before: (w: World) => Promise<string>; act: (w: World, ref: string) => Promise<unknown> }[] = [
    { name: 'a sign-up started', before: async () => '', act: async (w) => w.members().startSignup(await w.input()) },
    { name: 'a sign-up started again for another price', before: async (w) => w.ok(await w.members().startSignup(await w.input())).signupRef, act: async (w) => w.members().startSignup(await w.input({ priceRef: await w.price('59.00') })) },
    { name: 'a sign-up ended', before: async (w) => w.ok(await w.members().startSignup(await w.input())).signupRef, act: (w, ref) => w.members().endSignup(ref) },
    { name: 'a page for one payment', before: async () => '', act: checkout },
    { name: 'the payment asked for', before: (w) => paid(w), act: (w, ref) => w.payments().complete(ref, String(w.now())) },
    { name: 'a page ended', before: async (w) => w.ok(await checkout(w)).ref, act: (w, ref) => w.payments().expire(ref) },
    { name: 'a page ended once its debit was set up', before: (w) => paid(w), act: (w, ref) => w.payments().expire(ref) },
    { name: 'a refund', before: (w) => paid(w, '2027-01-25'), act: async (w) => w.payments().refund({ paymentRef: w.gc.rows('payments')[0]!['id'] as string, amount: '30.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: 'same' }) },
  ];

  it.each(cases)('$name', async ({ before, act }) => {
    const story = async (at: number, how: Fault) => {
      const w = world('EUR');
      const ref = await before(w);
      let answer: unknown;
      const calls = await w.counted(async () => (answer = await w.failing(at, how, () => act(w, ref))));
      if ((answer as ProviderError).ok === false) {
        expect(answer).toMatchObject({ retryable: true });
        w.ok((await act(w, ref)) as { ok: true } | ProviderError);
      }
      const states = (kind: string) => w.gc.rows(kind).map((one) => `${String(one['status'])} ${String(one['amount'] ?? '')}`);
      return { calls, now: ['billing_requests', 'mandates', 'payments', 'refunds'].map(states) };
    };
    const whole = await story(0, 'refused');
    for (let at = 1; at <= whole.calls; at += 1) for (const how of ['refused', 'lost'] as const) expect((await story(at, how)).now, `call ${String(at)} ${how}`).toEqual(whole.now);
  });
});
