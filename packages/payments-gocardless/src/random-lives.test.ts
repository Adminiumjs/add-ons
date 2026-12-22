/**
 * MEMBERSHIPS THAT LIVE AT RANDOM: ends, pauses and prices asked for and taken
 * back on any day, by one or by three at a time, with calls that fail or whose
 * answers are lost. Whatever happened, nobody pays twice for the same time or
 * more often than agreed, and nothing waits to be debited that was stopped.
 * The numbers are drawn from a seed, so a life that fails can be lived again:
 * put its seed alone into `SEEDS`.
 */
import { describe, expect, it } from 'vitest';

import type { PaymentHttpClient, ProviderError, SubscriptionProvider } from '@adminium/add-on-host/contracts';

import { createGocardlessSubscriptions } from './subscriptions.ts';
import { DAY_MS, dayMs, later } from './terms.ts';
import { createFakeGocardless } from './testing/fake-gocardless.ts';

const SEEDS = Array.from({ length: 40 }, (_one, at) => at + 1);
const STEPS = 40;
const credentials = { access_token: 'made-up-token-for-members', webhook_secret: 'made-up-secret-for-members' };
const FEE = 2000;

function drawn(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** What went wrong in one life, with its story; null when nothing did. */
async function live(seed: number, { faults, race }: { faults: boolean; race: boolean }): Promise<{ wrong: string[]; story: string[] } | null> {
  const draw = drawn(seed);
  const upTo = (most: number) => Math.floor(draw() * most);
  const pick = <T>(from: readonly T[]): T => from[upTo(from.length)]!;
  let clock = Date.parse('2027-01-05T09:00:00.000Z') + upTo(60) * DAY_MS;
  const now = () => clock;
  const gocardless = createFakeGocardless({ now, token: credentials.access_token, secret: credentials.webhook_secret });
  let rough = false;
  const http: PaymentHttpClient = async (url, init) => {
    if (rough && race) for (let turns = upTo(6); turns > 0; turns -= 1) await null;
    if (!rough || !faults || draw() >= 0.06) return gocardless.http(url, init);
    if (draw() < 0.5) return { status: 503, headers: { get: () => null }, text: async () => '{"error":{"message":"Away","errors":[]}}' };
    await gocardless.http(url, init);
    throw new Error('the answer was lost');
  };
  const members = (): SubscriptionProvider => createGocardlessSubscriptions({ http, credentials, mode: 'test' }, { now });
  const ok = <T>(answer: T | ProviderError): T => {
    if ((answer as ProviderError).ok === false) throw new Error(`seed ${String(seed)}: ${JSON.stringify(answer)}`);
    return answer as T;
  };
  const passes = (days: number) => {
    for (let day = 0; day < days; day += 1) {
      clock += DAY_MS;
      gocardless.catchUp();
    }
  };

  const currency = pick(['EUR', 'GBP'] as const);
  const interval = pick(['week', 'month', 'month'] as const);
  const cycles = pick([null, null, 1, 2, 3, 6]);
  const joiningFee = pick([null, '20.00']);
  const price = async (amount: string) => ok(await members().ensurePrice({ productKey: 'a', planKey: '1', name: 'Unlimited', amount, currency, interval, intervalCount: 1, maxCycles: cycles, idempotencyKey: 'p' })).priceRef;
  const firstChargeAt = pick([null, null, clock + (3 + upTo(25)) * DAY_MS]);
  const { signupRef } = ok(
    await members().startSignup({ priceRef: await price('49.00'), quantity: 1, customerRef: null, customerEmail: 'mia@example.test', locale: 'de-DE', firstChargeAt, joiningFee, successUrl: 'https://club.example.test/done', cancelUrl: 'https://club.example.test/join', membershipId: 'mbr_1', idempotencyKey: 'k' }),
  );
  gocardless.finish(signupRef);
  const story = [`seed ${String(seed)}: ${currency} each ${interval}, ${String(cycles)} payments, fee ${String(joiningFee)}`];
  rough = true;
  let ref: string | null = null;
  for (let tries = 0; tries < 60 && ref === null; tries += 1) {
    const answers = await Promise.all(Array.from({ length: race ? 3 : 1 }, () => members().signupStatus(signupRef)));
    ref = answers.map((one) => (one.ok ? one.subscriptionRef : null)).find((one) => one !== null) ?? null;
    if (draw() < 0.3) passes(1);
  }
  if (ref === null) throw new Error(`seed ${String(seed)}: nobody signed up`);
  const member = ref;

  let stopped = false;
  const deeds: Readonly<Record<string, () => Promise<unknown>>> = {
    look: () => members().status(member),
    end: () => members().cancel(member, { at: 'period_end' }),
    'end on a day': () => members().cancel(member, { at: clock + (1 + upTo(40)) * DAY_MS }),
    'end now': async () => {
      if (draw() < 0.75) return members().status(member);
      const answer = await members().cancel(member, { at: 'now' });
      if (answer.ok || answer.code === 'SUBSCRIPTION_ENDED') stopped = true;
      return answer;
    },
    undo: () => members().undoCancel(member),
    pause: () => members().pause(member),
    resume: () => members().resume(member, { at: 'renewal', idempotencyKey: 'r' }),
    price: async () => members().changePrice(member, { priceRef: await price(pick(['49.00', '59.00', '39.00'])), quantity: 1, when: 'renewal', returnUrl: '', idempotencyKey: 'c' }),
  };
  const names = ['look', 'look', ...Object.keys(deeds)];

  for (let step = 0; step < STEPS; step += 1) {
    passes(pick([0, 0, 1, 1, 2, 3, 7, 7, 20, ...(draw() < 0.1 ? [90, 400] : [])]));
    if (draw() < 0.2) gocardless.forgetKeys();
    const chosen = Array.from({ length: race ? pick([1, 2, 3]) : 1 }, () => pick(names));
    const answers = await Promise.all(chosen.map((name) => deeds[name]!()));
    story.push(`${new Date(clock).toISOString().slice(0, 10)} ${chosen.map((name, at) => `${name}: ${(answers[at] as ProviderError).ok === false ? (answers[at] as ProviderError).code : 'ok'}`).join(', ')}`);

    // Looked at twice with nothing failing, as the days that follow would.
    rough = false;
    ok(await members().status(member));
    const state = ok(await members().status(member));
    const { periods } = ok(await members().periods(member, { since: null, cursor: null }));
    rough = true;
    const start = dayMs(gocardless.row('subscriptions', member)['start_date'])!;
    const timeOf = (payment: Record<string, unknown>): number => {
      const note = (payment['metadata'] as Record<string, string>)['adminium_notes'];
      const day = note?.startsWith('for:') === true ? dayMs(note.slice(4))! : dayMs(payment['charge_date'])!;
      let time = 0;
      while (later(start, interval, time + 1) <= day) time += 1;
      return time;
    };
    const taken = gocardless.rows('payments').filter((one) => one['status'] !== 'cancelled');
    const debits = taken.filter((one) => one['amount'] !== FEE);
    const times = debits.map(timeOf);
    // One paused in GoCardless itself keeps the debit that was made: only a pause asked for here stops it.
    const paused = [gocardless.row('subscriptions', member), ...gocardless.rows('mandates')].some((one) => state.status === 'paused' && (one['metadata'] as Record<string, string>)['adminium_notes']?.includes('"p":true') === true);
    const waiting = periods.filter((one) => one.state === 'open');
    const wrong = [
      ...(taken.length - debits.length > 1 ? ['two joining fees'] : []),
      ...(new Set(times).size < times.length ? [`paid twice for one time: ${times.join()}`] : []),
      ...(cycles !== null && times.length > cycles ? [`more than ${String(cycles)} payments`] : []),
      ...(gocardless.rows('subscriptions').length > 1 ? ['two subscriptions'] : []),
      ...((stopped || state.status === 'ended') && waiting.length > 0 ? ['a debit waits after the end'] : []),
      ...((paused || state.cancelAtPeriodEnd) && waiting.some((one) => one.kind === 'period') ? ['a debit waits that was stopped'] : []),
    ];
    if (wrong.length > 0) return { wrong, story };
    if (state.status === 'ended' && draw() < 0.3) break;
  }
  return null;
}

describe('memberships that live at random', () => {
  it.each([
    { faults: false, race: false },
    { faults: true, race: false },
    { faults: false, race: true },
    { faults: true, race: true },
  ])('are never charged twice: %o', { timeout: 60_000 }, async (how) => {
    for (const seed of SEEDS) expect(await live(seed, how)).toBeNull();
  });
});
