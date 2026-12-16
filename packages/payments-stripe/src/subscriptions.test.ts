/**
 * The memberships half's own readings of Stripe, beyond what the shared suite
 * checks: the shapes a sandbox showed (the period on the line, a cancel set as
 * a date that is the period's end, the pause that moves the period's end), what
 * goes to Stripe on a sign-up, and the permissions a key is asked for.
 */
import { describe, expect, it } from 'vitest';

import type { SubscriptionProvider } from '@adminium/add-on-host/contracts';

import { createStripeSubscriptions } from './subscriptions.ts';
import { createFakeStripe } from './testing/fake-stripe.ts';
import { signStripeWebhook } from './signature.ts';

const credentials = { secret_key: 'rk_test_memberships0001', webhook_secret: 'whsec_memberships00000001' };
const DAY = 86_400_000;

function setup(missing: readonly string[] = []) {
  let clock = Date.UTC(2027, 0, 10, 9, 0, 0);
  const now = () => clock;
  const stripe = createFakeStripe({ now, missing });
  const half = (): SubscriptionProvider => createStripeSubscriptions({ http: stripe.http, credentials, mode: 'test' }, { now });
  let n = 0;
  async function join(extra: { firstChargeAt?: number | null; joiningFee?: string | null } = {}) {
    n += 1;
    const membershipId = `mbr_${n}`;
    const price = await half().ensurePrice({ productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: `p${n}` });
    if (!price.ok) throw new Error(price.code);
    const customer = await half().ensureCustomer({ membershipId, email: 'm@example.test', locale: 'de-DE', knownRef: null, idempotencyKey: `c${n}` });
    if (!customer.ok) throw new Error(customer.code);
    const signup = await half().startSignup({
      priceRef: price.priceRef,
      quantity: 1,
      customerRef: customer.customerRef,
      customerEmail: 'm@example.test',
      locale: 'de-DE',
      firstChargeAt: extra.firstChargeAt ?? null,
      joiningFee: extra.joiningFee ?? null,
      successUrl: 'https://club.example.test/done',
      cancelUrl: 'https://club.example.test/join',
      membershipId,
      idempotencyKey: `s${n}`,
    });
    if (!signup.ok) throw new Error(signup.code);
    stripe.billing.completeSignup(signup.signupRef, 'succeeds');
    const state = await half().signupStatus(signup.signupRef);
    if (!state.ok || state.subscriptionRef === null) throw new Error('no subscription');
    return { membershipId, signupRef: signup.signupRef, subscriptionRef: state.subscriptionRef, priceRef: price.priceRef };
  }
  return { stripe, half, join, advance: (ms: number) => (clock += ms), now };
}

describe('a sign-up sent to Stripe', () => {
  it('is Checkout in subscription mode with the membership id alone, no codes, and flexible billing', async () => {
    const { stripe, join } = setup();
    await join();
    const sent = stripe.requests.find((one) => one.method === 'POST' && one.path === '/v1/checkout/sessions')!.params;
    expect(sent).toMatchObject({
      mode: 'subscription',
      client_reference_id: 'mbr_1',
      metadata: { membership: 'mbr_1' },
      subscription_data: { metadata: { membership: 'mbr_1' }, billing_mode: { type: 'flexible' } },
      allow_promotion_codes: 'false',
      locale: 'de',
    });
    expect(JSON.stringify(sent)).not.toContain('adjustable_quantity');
    expect(stripe.requests.find((one) => one.path === '/v1/customers')!.params).toEqual({ email: 'm@example.test', metadata: { membership: 'mbr_1' }, preferred_locales: ['de'] });
  });

  it('charges a joining fee with the first period, and on its own before a delayed first charge', async () => {
    const { half, join, now } = setup();
    const withFirst = await join({ joiningFee: '25.00' });
    const first = await half().periods(withFirst.subscriptionRef, { since: null, cursor: null });
    expect(first.ok && first.periods).toMatchObject([{ kind: 'period', amount: '37.00', joiningFee: '25.00', state: 'paid' }]);
    const delayed = await join({ joiningFee: '25.00', firstChargeAt: now() + 5 * DAY });
    const fee = await half().periods(delayed.subscriptionRef, { since: null, cursor: null });
    expect(fee.ok && fee.periods).toHaveLength(1);
    const only = fee.ok ? fee.periods[0]! : null;
    expect(only).toMatchObject({ kind: 'fee', amount: '25.00', joiningFee: null });
    expect(only!.end).toBe(only!.start);
  });

  it('is refused as TOO_SOON under 48 hours, before anything is sent', async () => {
    const { stripe, half, now } = setup();
    const before = stripe.requests.length;
    const answer = await half().startSignup({
      priceRef: 'price_x',
      quantity: 1,
      customerRef: null,
      customerEmail: 'm@example.test',
      locale: null,
      firstChargeAt: now() + 47 * 3_600_000,
      joiningFee: null,
      successUrl: 'https://club.example.test/done',
      cancelUrl: 'https://club.example.test/join',
      membershipId: 'mbr_x',
      idempotencyKey: 'k',
    });
    expect(answer).toMatchObject({ ok: false, code: 'TOO_SOON' });
    expect(stripe.requests.length).toBe(before);
  });
});

describe('a sign-up asked for again', () => {
  it('answers the first page when the same key comes back later, though its closing time has moved', async () => {
    const { half, advance } = setup();
    const price = await half().ensurePrice({ productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'month', intervalCount: 1, maxCycles: null, idempotencyKey: 'p' });
    const customer = await half().ensureCustomer({ membershipId: 'mbr_again', email: 'm@example.test', locale: null, knownRef: null, idempotencyKey: 'c' });
    if (!price.ok || !customer.ok) throw new Error('setup');
    const input = {
      priceRef: price.priceRef,
      quantity: 1,
      customerRef: customer.customerRef,
      customerEmail: 'm@example.test',
      locale: null,
      firstChargeAt: null,
      joiningFee: null,
      successUrl: 'https://club.example.test/done',
      cancelUrl: 'https://club.example.test/join',
      membershipId: 'mbr_again',
      idempotencyKey: 'mbs:mbr_again',
    };
    const first = await half().startSignup(input);
    advance(90_000);
    const again = await half().startSignup(input);
    expect(again.ok && first.ok && again.signupRef).toBe(first.ok ? first.signupRef : null);
  });
});

describe('a subscription read from Stripe', () => {
  it('reads a cancel set as a date that is the period end as ending at the period end', async () => {
    const { stripe, half, join } = setup();
    const member = await join();
    const before = await half().status(member.subscriptionRef);
    if (!before.ok) throw new Error(before.code);
    // `cancel_at: 'min_period_end'` in the dashboard: the date set, the flag left false.
    stripe.billing.tamper(member.subscriptionRef, (raw) => {
      raw['cancel_at'] = before.currentPeriodEnd! / 1000;
      raw['cancel_at_period_end'] = false;
    });
    expect(await half().status(member.subscriptionRef)).toMatchObject({ cancelAtPeriodEnd: true, cancelAt: null, status: 'active' });
  });

  it('flags a coupon, a second item and a membership id it never set', async () => {
    const { stripe, half, join } = setup();
    const member = await join();
    stripe.billing.tamper(member.subscriptionRef, (raw) => {
      raw['discounts'] = ['di_1'];
      const items = raw['items'] as { data: unknown[] };
      items.data.push(items.data[0]);
    });
    expect(await half().status(member.subscriptionRef)).toMatchObject({ discounted: true, foreign: true, membershipId: 'mbr_1' });
  });

  it('reads each period from its own line, never the invoice’s period, and a declined renewal with its reason', async () => {
    const { stripe, half, join } = setup();
    const member = await join();
    stripe.billing.renew(member.subscriptionRef, 'succeeds');
    stripe.billing.renew(member.subscriptionRef, 'fails');
    const answer = await half().periods(member.subscriptionRef, { since: null, cursor: null });
    if (!answer.ok) throw new Error(answer.code);
    const [one, two, three] = answer.periods;
    expect(two!.start).toBe(one!.end);
    expect(three!.start).toBe(two!.end);
    expect(three).toMatchObject({ state: 'failed', failureMessage: 'Your card was declined.' });
    expect(three!.chargeRef).toMatch(/^pi_/);
    expect(await half().status(member.subscriptionRef)).toMatchObject({ status: 'past_due', failedAttempts: 1 });
  });
});

describe('a pause', () => {
  it('keeps the paid end while Stripe has paused, and is taken back with the billing day kept', async () => {
    const { stripe, half, join, advance } = setup();
    const member = await join();
    const before = await half().status(member.subscriptionRef);
    if (!before.ok) throw new Error(before.code);
    advance(3 * DAY);
    const paused = await half().pause(member.subscriptionRef);
    expect(paused).toMatchObject({ status: 'paused', pausedBy: 'request', currentPeriodEnd: before.currentPeriodEnd });
    const pause = stripe.requests.find((one) => one.path.endsWith('/pause'))!;
    expect(pause.params).toEqual({ bill_for: { unused_time_from: { type: 'none' }, outstanding_usage_through: { type: 'none' } } });
    const back = await half().resume(member.subscriptionRef, { idempotencyKey: 'r1', at: 'renewal' });
    expect(back).toMatchObject({ status: 'active', currentPeriodEnd: before.currentPeriodEnd });
    expect(stripe.requests.find((one) => one.path.endsWith('/resume'))!.params).toEqual({ billing_cycle_anchor: { type: 'unchanged' }, proration_behavior: 'none' });
  });

  it('cannot be taken back at the renewal once the paid period has ended', async () => {
    const { half, join, advance } = setup();
    const member = await join();
    await half().pause(member.subscriptionRef);
    advance(40 * DAY);
    expect(await half().resume(member.subscriptionRef, { idempotencyKey: 'r2', at: 'renewal' })).toMatchObject({ ok: false, code: 'INVALID_REQUEST' });
    const now = await half().resume(member.subscriptionRef, { idempotencyKey: 'r3' });
    expect(now).toMatchObject({ status: 'active' });
  });
});

describe('a resume asked for now', () => {
  it('takes the pause back while the paid days still run: Stripe would start a period it never charges', async () => {
    const { stripe, half, join } = setup();
    const member = await join();
    const before = await half().status(member.subscriptionRef);
    await half().pause(member.subscriptionRef);
    const back = await half().resume(member.subscriptionRef, { idempotencyKey: 'rn' });
    expect(back).toMatchObject({ status: 'active', currentPeriodEnd: before.ok ? before.currentPeriodEnd : -1 });
    expect(stripe.requests.find((one) => one.path.endsWith('/resume'))!.params).toMatchObject({ billing_cycle_anchor: { type: 'unchanged' } });
  });

  it('stays paused when the card declines the fresh period, which is listed as failed', async () => {
    const { stripe, half, join, advance } = setup();
    const member = await join();
    await half().pause(member.subscriptionRef);
    stripe.billing.declineCard(member.subscriptionRef);
    advance(40 * DAY);
    const answer = await half().resume(member.subscriptionRef, { idempotencyKey: 'rf' });
    expect(answer).toMatchObject({ status: 'paused' });
    const periods = await half().periods(member.subscriptionRef, { since: null, cursor: null });
    expect(periods.ok && periods.periods.at(-1)).toMatchObject({ state: 'failed' });
  });
});

describe('the key', () => {
  it('names each memberships permission it lacks, in the words of the Stripe form', async () => {
    const { half } = setup(['Subscriptions: write', 'Customer portal: write']);
    expect(await half().checkCredentials()).toMatchObject({ ok: true, missing: ['Subscriptions: write', 'Customer portal: write'] });
  });

  it('refuses a secret key before any call', async () => {
    const stripe = createFakeStripe();
    const answer = await createStripeSubscriptions({ http: stripe.http, credentials: { ...credentials, secret_key: 'sk_test_abcdefghijklmnop' }, mode: 'test' }).status('sub_1');
    expect(answer).toMatchObject({ ok: false, code: 'CREDENTIALS_REFUSED' });
    expect(stripe.requests).toHaveLength(0);
  });
});

describe('the card page', () => {
  it('is made once with the card and invoices only, found again, and warns of what the default allows', async () => {
    const { stripe, half } = setup();
    // The account's default, made in the dashboard before: it lets members cancel.
    await stripe.http('https://api.stripe.com/v1/billing_portal/configurations', {
      method: 'POST',
      headers: { authorization: `Bearer ${credentials.secret_key}`, 'content-type': 'application/x-www-form-urlencoded' },
      body: 'features[subscription_cancel][enabled]=true&features[payment_method_update][enabled]=true',
    });
    const first = await half().ensurePortal({ knownRef: null, idempotencyKey: 'po1' });
    expect(first).toMatchObject({ ok: true, defaultWarnings: ['cancel'] });
    const again = await half().ensurePortal({ knownRef: null, idempotencyKey: 'po2' });
    expect(again.ok && first.ok && again.configurationRef).toBe(first.ok ? first.configurationRef : null);
    const made = stripe.requests.filter((one) => one.method === 'POST' && one.path === '/v1/billing_portal/configurations').at(-1)!;
    expect(made.params['features']).toEqual({
      payment_method_update: { enabled: 'true' },
      invoice_history: { enabled: 'true' },
      customer_update: { enabled: 'false' },
      subscription_cancel: { enabled: 'false' },
      subscription_update: { enabled: 'false' },
    });
  });
});

describe('an event', () => {
  async function deliver(half: SubscriptionProvider, event: object, at: number) {
    const rawBody = JSON.stringify(event);
    return half.readEvent({ rawBody, headers: { 'stripe-signature': await signStripeWebhook(rawBody, credentials.webhook_secret, Math.floor(at / 1000)) } });
  }

  it('names a period, its subscription and membership; a one-off checkout is not its business', async () => {
    const { half, now } = setup();
    const invoice = {
      id: 'evt_1',
      type: 'invoice.payment_failed',
      created: now() / 1000,
      livemode: false,
      data: { object: { id: 'in_1', billing_reason: 'subscription_create', parent: { subscription_details: { subscription: 'sub_1', metadata: { membership: 'mbr_9' } } } } },
    };
    expect(await deliver(half(), invoice, now())).toMatchObject({ kind: 'period', periodRef: 'in_1', subscriptionRef: 'sub_1', membershipId: 'mbr_9', declined: true });
    const oneOff = { id: 'evt_2', type: 'checkout.session.completed', created: now() / 1000, livemode: false, data: { object: { id: 'cs_1', mode: 'payment' } } };
    expect(await deliver(half(), oneOff, now())).toMatchObject({ kind: 'other', signupRef: null });
    const failedCard = { id: 'evt_3', type: 'setup_intent.setup_failed', created: now() / 1000, livemode: false, data: { object: { id: 'seti_1' } } };
    expect(await deliver(half(), failedCard, now())).toMatchObject({ kind: 'other', declined: true });
  });
});
