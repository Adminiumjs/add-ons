/**
 * What the shared suite cannot say about PayPal subscriptions in particular:
 * a sign-up asked for again, a page that lapses, the joining fee, a period
 * read from its charges and retries, a suspend after failures, the events,
 * and what the payment half does with a membership's sale.
 */
import { X509Certificate } from 'node:crypto';

import { beforeEach, describe, expect, it } from 'vitest';

import type { ProviderError, SignupInput, SubscriptionProvider } from '@adminium/add-on-host/contracts';

import { createPaypalSubscriptions } from './subscriptions.ts';
import { testChain } from './testing/certs.ts';
import { createFakePaypal, type FakePaypal } from './testing/fake-paypal.ts';
import { createPaypalProvider, forgetPaypalCaches } from './transport.ts';
import { PAUSE_NOTE, SIGNUP_LIFETIME_MS, SUBSCRIPTION_EVENTS } from './wire.ts';

const chain = testChain();
const trust = { anchors: [new X509Certificate(chain.rootPem)], intermediates: [] };
const credentials = { client_id: 'AmembersClientId0001', client_secret: 'EmembersClientSecret01', webhook_id: '5KL97305E7308035H' };
const START = Date.parse(new X509Certificate(chain.chainPem).validFrom) + 3_600_000;
const DAY = 24 * 60 * 60 * 1000;
let clock = START;
const now = () => clock;
let paypal: FakePaypal;

const half = (over: Partial<Parameters<typeof createFakePaypal>[0]> = {}): SubscriptionProvider => {
  if (Object.keys(over).length > 0) paypal = createFakePaypal({ now, clientId: credentials.client_id, clientSecret: credentials.client_secret, certPem: chain.chainPem, signingKeyPem: chain.leafKeyPem, ...over });
  return createPaypalSubscriptions({ http: paypal.http, credentials, mode: 'test' }, { now, trust });
};

function ok<T>(answer: T | ProviderError): T {
  if ((answer as ProviderError).ok === false) throw new Error(`refused: ${(answer as ProviderError).code} ${(answer as ProviderError).providerMessage}`);
  return answer as T;
}

const code = (answer: unknown) => ((answer as ProviderError).ok === false ? (answer as ProviderError).code : 'answered');

async function price(amount = '12.00', extra: { name?: string; maxCycles?: number | null; interval?: 'month' | 'year'; intervalCount?: number } = {}) {
  return ok(
    await half().ensurePrice({ productKey: 'members', planKey: 'gold', name: extra.name ?? 'Gold', amount, currency: 'EUR', interval: extra.interval ?? 'month', intervalCount: extra.intervalCount ?? 1, maxCycles: extra.maxCycles ?? null, idempotencyKey: `price-${amount}-${extra.name ?? 'Gold'}-${extra.maxCycles ?? 'open'}` }),
  );
}

async function signupInput(over: Partial<SignupInput> = {}): Promise<SignupInput> {
  return {
    priceRef: (await price()).priceRef,
    quantity: 1,
    customerRef: null,
    customerEmail: 'mia@example.test',
    locale: 'de-DE',
    firstChargeAt: null,
    joiningFee: null,
    successUrl: 'https://club.example.test/join/done',
    cancelUrl: 'https://club.example.test/join',
    membershipId: 'mbr_7Hq2Lm9Xr4',
    idempotencyKey: 'mbr_7Hq2Lm9Xr4:signup',
    ...over,
  };
}

async function member(over: Partial<SignupInput> = {}) {
  const started = ok(await half().startSignup(await signupInput(over)));
  paypal.billing.completeSignup(started.signupRef, 'succeeds');
  return started.signupRef;
}

const sent = (path: string) => paypal.requests.filter((one) => one.path.split('?')[0] === path);

beforeEach(() => {
  forgetPaypalCaches();
  clock = START;
  paypal = createFakePaypal({ now, clientId: credentials.client_id, clientSecret: credentials.client_secret, certPem: chain.chainPem, signingKeyPem: chain.leafKeyPem });
});

describe('the credentials', () => {
  it('names Subscriptions as missing when the app may not use them', async () => {
    expect(ok(await half({ denySubscriptions: true }).checkCredentials())).toMatchObject({ livemode: false, missing: ['Subscriptions'] });
  });
});

describe('prices', () => {
  it('makes the product once, under an id of its own, and finds a price by its terms', async () => {
    const first = await price();
    const again = await price();
    expect(again).toEqual(first);
    expect(first.productRef).toMatch(/^ADM-[A-Z2-7]{18}$/);
    expect(sent('/v1/catalogs/products')).toHaveLength(1);
    expect(sent('/v1/billing/plans').filter((one) => one.method === 'POST')).toHaveLength(1);
    const made = sent('/v1/billing/plans').find((one) => one.method === 'POST')!.body as Record<string, unknown>;
    expect(made).toMatchObject({
      product_id: first.productRef,
      name: 'Gold',
      status: 'ACTIVE',
      quantity_supported: true,
      payment_preferences: { auto_bill_outstanding: false, setup_fee_failure_action: 'CANCEL', payment_failure_threshold: 2 },
      billing_cycles: [{ frequency: { interval_unit: 'MONTH', interval_count: 1 }, tenure_type: 'REGULAR', sequence: 1, total_cycles: 0, pricing_scheme: { fixed_price: { value: '12.00', currency_code: 'EUR' } } }],
    });
  });

  it('renames a price whose name changed, and keeps its ref', async () => {
    const first = await price();
    const renamed = await price('12.00', { name: 'Gold members' });
    expect(renamed.priceRef).toBe(first.priceRef);
    expect(paypal.requests.filter((one) => one.method === 'PATCH').map((one) => one.body)).toEqual([[{ op: 'replace', path: '/name', value: 'Gold members' }]]);
  });

  it('caps a price at its periods, and refuses an interval PayPal does not take', async () => {
    const capped = await price('12.00', { maxCycles: 3 });
    expect(capped.cyclesEnforced).toBe(true);
    const made = sent('/v1/billing/plans').filter((one) => one.method === 'POST').at(-1)!.body as { billing_cycles: { total_cycles: number }[] };
    expect(made.billing_cycles[0]!.total_cycles).toBe(3);
    expect(code(await half().ensurePrice({ productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'month', intervalCount: 13, maxCycles: null, idempotencyKey: 'k13' }))).toBe('INVALID_REQUEST');
    expect(code(await half().ensurePrice({ productKey: 'members', planKey: 'gold', name: 'Gold', amount: '12.00', currency: 'EUR', interval: 'year', intervalCount: 2, maxCycles: null, idempotencyKey: 'k2y' }))).toBe('INVALID_REQUEST');
  });
});

describe('sign-ups', () => {
  it('answers the page asked for before while it is open, and makes a new one once the terms or the day have passed', async () => {
    const input = await signupInput();
    const first = ok(await half().startSignup(input));
    expect(first.url).toMatch(/^https:\/\/www\.sandbox\.paypal\.com\//);
    expect(first.expiresAt).toBe(START + SIGNUP_LIFETIME_MS);
    expect(ok(await half().startSignup({ ...input, knownRef: first.signupRef }))).toEqual(first);
    // Without the ref PayPal makes a second subscription, as it does on every create.
    const blind = ok(await half().startSignup(input));
    expect(blind.signupRef).not.toBe(first.signupRef);
    const more = ok(await half().startSignup({ ...input, quantity: 2, knownRef: first.signupRef }));
    expect(more.signupRef).not.toBe(first.signupRef);
    clock = START + SIGNUP_LIFETIME_MS + 1000;
    expect(ok(await half().signupStatus(first.signupRef)).status).toBe('expired');
    const later = ok(await half().startSignup({ ...input, knownRef: first.signupRef }));
    expect(later.signupRef).not.toBe(first.signupRef);
  });

  it('cannot end a page nobody approved, and answers a lapsed one as expired', async () => {
    const started = ok(await half().startSignup(await signupInput()));
    expect(code(await half().endSignup(started.signupRef))).toBe('NOT_SUPPORTED');
    clock += SIGNUP_LIFETIME_MS + 1000;
    expect(ok(await half().endSignup(started.signupRef)).status).toBe('expired');
  });

  it('sends the membership id, the address, the locale and a delayed first charge, and asks PayPal for no address', async () => {
    const at = START + 5 * DAY;
    await half().startSignup(await signupInput({ firstChargeAt: at }));
    expect(sent('/v1/billing/subscriptions')[0]!.body).toEqual({
      plan_id: expect.stringMatching(/^P-/),
      quantity: '1',
      custom_id: 'mbr_7Hq2Lm9Xr4',
      subscriber: { email_address: 'mia@example.test' },
      start_time: new Date(at).toISOString().replace('.000Z', 'Z'),
      application_context: { locale: 'de-DE', shipping_preference: 'NO_SHIPPING', user_action: 'SUBSCRIBE_NOW', return_url: 'https://club.example.test/join/done', cancel_url: 'https://club.example.test/join' },
    });
  });

  it('charges a joining fee as its own period, then the first period', async () => {
    const ref = await member({ joiningFee: '25.00' });
    expect((sent('/v1/billing/subscriptions')[0]!.body as Record<string, unknown>)['plan']).toEqual({ payment_preferences: { setup_fee: { value: '25.00', currency_code: 'EUR' } } });
    const periods = ok(await half().periods(ref, { since: null, cursor: null })).periods;
    expect(periods.map((one) => [one.kind, one.state, one.amount, one.joiningFee])).toEqual([
      ['fee', 'paid', '25.00', '25.00'],
      ['period', 'paid', '12.00', null],
    ]);
    expect(periods[0]!.start).toBe(periods[0]!.end);
  });
});

describe('a subscription read from its charges', () => {
  it('keeps one period across a failed attempt and its paid retry, named by the first attempt', async () => {
    const ref = await member();
    clock += 31 * DAY;
    paypal.billing.renew(ref, 'fails');
    const failed = ok(await half().status(ref));
    expect(failed).toMatchObject({ status: 'past_due', failedAttempts: 1 });
    const firstAttempt = ok(await half().periods(ref, { since: null, cursor: null })).periods.at(-1)!;
    expect(firstAttempt).toMatchObject({ state: 'failed', chargeRef: null });
    clock += 5 * DAY;
    paypal.billing.renew(ref, 'succeeds');
    const periods = ok(await half().periods(ref, { since: null, cursor: null })).periods;
    expect(periods).toHaveLength(2);
    expect(periods[1]).toMatchObject({ periodRef: firstAttempt.periodRef, state: 'paid', paidAt: clock });
    expect(periods[1]!.chargeRef).not.toBeNull();
    expect(ok(await half().status(ref))).toMatchObject({ status: 'active' });
  });

  it('reads a suspend after failed periods as lapsed, and will not take it back', async () => {
    const ref = await member();
    clock += 31 * DAY;
    paypal.billing.renew(ref, 'fails');
    clock += 31 * DAY;
    paypal.billing.renew(ref, 'fails');
    paypal.billing.suspendForFailures(ref);
    expect(ok(await half().status(ref))).toMatchObject({ status: 'lapsed', pausedBy: null });
    expect(code(await half().resume(ref, { idempotencyKey: 'r', at: 'renewal' }))).toBe('INVALID_REQUEST');
  });

  it('pauses with its own note, and takes the pause back only while the paid period runs', async () => {
    const ref = await member();
    expect(ok(await half().pause(ref))).toMatchObject({ status: 'paused', pausedBy: 'request' });
    expect(paypal.requests.find((one) => one.path.endsWith('/suspend'))!.body).toEqual({ reason: PAUSE_NOTE });
    clock += 40 * DAY;
    expect(code(await half().resume(ref, { idempotencyKey: 'r', at: 'renewal' }))).toBe('INVALID_REQUEST');
    expect(code(await half().resume(ref, { idempotencyKey: 'r' }))).toBe('NOT_SUPPORTED');
  });

  it('reads the price PayPal charges, so a price changed at PayPal shows', async () => {
    const ref = await member({ quantity: 3 });
    expect(ok(await half().status(ref))).toMatchObject({ unitAmount: '12.00', quantity: 3, currency: 'EUR', foreign: false, customerRef: null });
  });

  it('answers a ref PayPal could never have made as unknown', async () => {
    expect(code(await half().status('I-DOESNOTEXIST00'))).toBe('NOT_FOUND');
    expect(code(await half().status('I-AAAAAAAAAAAA'))).toBe('NOT_FOUND');
  });
});

describe('refunds', () => {
  it('refunds a sale through v1, and a capture through v2, whichever half is asked', async () => {
    const ref = await member();
    const sale = ok(await half().periods(ref, { since: null, cursor: null })).periods[0]!.chargeRef!;
    const payments = createPaypalProvider({ http: paypal.http, credentials, mode: 'test' }, { now, trust });
    const refunded = ok(await payments.refund({ paymentRef: sale, amount: '2.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: 'rf-sale' }));
    expect(refunded).toMatchObject({ paymentRef: sale, amount: '2.00', status: 'succeeded' });
    expect(ok(await half().refundStatus(refunded.ref))).toEqual(refunded);
    expect(ok(await payments.refundStatus(refunded.ref))).toEqual(refunded);
    expect(code(await half().refund({ paymentRef: sale, amount: '11.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: 'rf-over' }))).toBe('REFUND_REFUSED');
  });
});

describe('events', () => {
  async function read(eventId: string) {
    return ok(await half().readEvent(paypal.deliveryFor(eventId, credentials.webhook_id)));
  }

  it('names the subscription, its membership and the charge, and leaves a refund to the payment half', async () => {
    const ref = await member();
    const sale = ok(await half().periods(ref, { since: null, cursor: null })).periods[0]!.chargeRef!;
    const events = paypal.events();
    const activated = events.find((one) => one.type === 'BILLING.SUBSCRIPTION.ACTIVATED')!;
    expect(await read(activated.id)).toMatchObject({ kind: 'signup', signupRef: ref, subscriptionRef: ref, membershipId: 'mbr_7Hq2Lm9Xr4', livemode: false });
    const charged = events.find((one) => one.type === 'PAYMENT.SALE.COMPLETED')!;
    expect(await read(charged.id)).toMatchObject({ kind: 'period', subscriptionRef: ref, chargeRef: sale, membershipId: 'mbr_7Hq2Lm9Xr4' });
    await half().refund({ paymentRef: sale, amount: '1.00', currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: 'rf-event' });
    const refunded = paypal.events().find((one) => one.type === 'PAYMENT.SALE.REFUNDED')!;
    expect(await read(refunded.id)).toMatchObject({ kind: 'refund', subscriptionRef: null, chargeRef: sale });
    const payments = createPaypalProvider({ http: paypal.http, credentials, mode: 'test' }, { now, trust });
    expect(ok(await payments.verifyWebhook(paypal.deliveryFor(refunded.id, credentials.webhook_id)))).toMatchObject({ kind: 'refund', paymentRef: sale });
  });

  it('counts a first charge refused as a decline, and a dispute by the sale it is about', async () => {
    const started = ok(await half().startSignup(await signupInput({ firstChargeAt: START + 3 * DAY })));
    paypal.billing.completeSignup(started.signupRef, 'succeeds');
    clock += 3 * DAY;
    paypal.billing.renew(started.signupRef, 'fails');
    const failed = paypal.events().find((one) => one.type === 'BILLING.SUBSCRIPTION.PAYMENT.FAILED')!;
    expect(await read(failed.id)).toMatchObject({ kind: 'period', declined: true, subscriptionRef: started.signupRef });
    const disputed = paypal.raise('CUSTOMER.DISPUTE.CREATED', 'dispute', { dispute_id: 'PP-D-1', create_time: new Date(clock).toISOString(), dispute_amount: { currency_code: 'EUR', value: '12.00' }, disputed_transactions: [{ seller_transaction_id: '0000000000000SALE' }] });
    expect(await read(disputed)).toMatchObject({ kind: 'dispute', chargeRef: '0000000000000SALE', dispute: { status: 'open', amount: '12.00', currency: 'EUR' } });
  });

  it('lists only its own event types', async () => {
    await member();
    paypal.raise('CHECKOUT.ORDER.APPROVED', 'checkout-order', { id: 'ORDER1' });
    const listed = ok(await half().listMissedEvents(null)).events;
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((one) => (SUBSCRIPTION_EVENTS as readonly string[]).includes(one.type))).toBe(true);
  });
});
