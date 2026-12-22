/**
 * What the shared suite cannot say about one payment by bank debit: that a
 * page makes one debit and never a second, what a refund is refused for and in
 * which words, and that the access token goes to one host and nowhere else.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { CheckoutInput, PaymentProvider, ProviderError } from '@adminium/add-on-host/contracts';

import { createGocardlessSubscriptions } from './subscriptions.ts';
import { DAY_MS } from './terms.ts';
import { createFakeGocardless, type FakeGocardless, type FakeOptions } from './testing/fake-gocardless.ts';
import { createGocardlessProvider } from './transport.ts';
import { SCHEMES } from './wire.ts';

const credentials = { access_token: 'made-up-token-for-payments', webhook_secret: 'made-up-secret-for-payments' };
const START = Date.parse('2027-01-05T09:00:00.000Z');
let clock = START;
const now = () => clock;
let gocardless: FakeGocardless;
const fake = (more: Partial<FakeOptions> = {}) => (gocardless = createFakeGocardless({ now, token: credentials.access_token, secret: credentials.webhook_secret, ...more }));
const half = (over: Partial<typeof credentials> = {}, mode: 'test' | 'live' = 'test'): PaymentProvider => createGocardlessProvider({ http: gocardless.http, credentials: { ...credentials, ...over }, mode }, { now });

function ok<T>(answer: T | ProviderError): T {
  if ((answer as ProviderError).ok === false) throw new Error(`refused: ${(answer as ProviderError).code} ${(answer as ProviderError).providerMessage}`);
  return answer as T;
}
const words = (answer: unknown) => ((answer as ProviderError).ok === false ? `${(answer as ProviderError).code}: ${(answer as ProviderError).providerMessage}` : 'answered');

const input = (over: Partial<CheckoutInput> = {}): CheckoutInput => ({
  payable: { reference: 'OR-1042', description: 'Pack of ten', amount: '120.00', currency: 'EUR', customerEmail: 'mia@example.test', locale: 'de-DE' },
  methods: ['direct_debit'],
  successUrl: 'https://pay.example.test/pay/return',
  cancelUrl: 'https://pay.example.test/pay/cancel',
  attemptId: 'pat_01',
  idempotencyKey: 'pat_01',
  ...over,
});
/** A page set up and its debit asked for: the page and the payment. */
async function taken(over: Partial<CheckoutInput> = {}) {
  const { ref } = ok(await half().createCheckout(input(over)));
  gocardless.finish(ref);
  return { ref, payment: ok(await half().complete(ref, 'pat_01:capture:0')).paymentRef! };
}
const refund = (paymentRef: string, amount = '120.00', key = 'refund-1') => half().refund({ paymentRef, amount, currency: 'EUR', reason: 'requested_by_customer', idempotencyKey: key });

beforeEach(() => {
  clock = START;
  fake();
});

describe('one page, one debit', () => {
  it('asks the bank for nothing until the engine completes it', async () => {
    const { ref, url } = ok(await half().createCheckout(input()));
    expect(new URL(url).host).toBe('pay-sandbox.gocardless.com');
    gocardless.finish(ref);
    expect(ok(await half().status(ref))).toMatchObject({ status: 'pending', amount: null });
    expect(gocardless.rows('payments')).toEqual([]);
    expect(ok(await half().complete(ref, 'pat_01:capture:0'))).toMatchObject({ status: 'processing', amount: '120.00', currency: 'EUR', attemptId: 'pat_01', paidWith: { method: 'direct_debit', label: 'SEPA Direct Debit', delayed: true } });
  });

  it('never debits twice: another key, a second caller, a forgotten key, a debit that failed', async () => {
    const { ref, payment } = await taken();
    await Promise.all([half().complete(ref, 'pat_01:capture:1'), half().complete(ref, 'pat_01:capture:2')]);
    gocardless.forgetKeys();
    await half().complete(ref, 'pat_01:capture:3');
    gocardless.move(payment, 'failed');
    expect(ok(await half().complete(ref, 'pat_01:capture:4'))).toMatchObject({ status: 'failed', amount: null, failureMessage: 'The payer’s bank did not pay this debit.' });
    expect(gocardless.rows('payments')).toHaveLength(1);
  });

  it('is paid days later, on the day it was taken', async () => {
    const { ref, payment } = await taken();
    clock += 10 * DAY_MS;
    expect(ok(await half().status(ref))).toMatchObject({ status: 'succeeded', paymentRef: payment, amount: '120.00', settledAt: Date.parse('2027-01-07T00:00:00.000Z') });
  });

  it('a page a day old is over, and one set up but never collected is not collected after two', async () => {
    const { ref } = ok(await half().createCheckout(input()));
    clock += DAY_MS + 1;
    expect(ok(await half().status(ref)).status).toBe('expired');
    clock = START;
    const late = ok(await half().createCheckout(input({ idempotencyKey: 'pat_02' })));
    gocardless.finish(late.ref);
    clock += 2 * DAY_MS + 1;
    expect(ok(await half().complete(late.ref, 'k')).status).toBe('expired');
    expect(gocardless.rows('payments')).toEqual([]);
  });

  it('ending a page that was set up lets its mandate go', async () => {
    const { ref } = ok(await half().createCheckout(input()));
    gocardless.finish(ref);
    expect(ok(await half().expire(ref)).status).toBe('expired');
    expect(gocardless.rows('mandates')).toMatchObject([{ status: 'cancelled' }]);
    clock += 1000;
    expect(words(await half().complete(ref, 'k'))).not.toBe('answered');
    expect(gocardless.rows('payments')).toEqual([]);
  });

  it('is refused while refunds are off, and in a currency it does not collect', async () => {
    expect(words(await half().createCheckout(input({ payable: { ...input().payable, currency: 'USD' } })))).toBe('CURRENCY_UNSUPPORTED: Bank debits are taken in EUR and GBP here, not in USD.');
    expect(ok(await half().methodsFor({ country: 'US', currency: 'USD', amount: '10.00' })).methods).toEqual([]);
    fake({ refunds: false });
    expect(words(await half().createCheckout(input()))).toMatch(/^PERMISSION_MISSING: Refunds are switched off/);
    expect(gocardless.requests.every((one) => one.method === 'GET')).toBe(true);
  });

  it('names its page in the news of its payment', async () => {
    const { ref, payment } = await taken();
    const event = ok(await half().verifyWebhook(gocardless.deliver([gocardless.move(payment, 'confirmed')])));
    expect(event).toMatchObject({ kind: 'checkout', checkoutRef: ref, paymentRef: payment, livemode: false });
  });
});

describe('a refund', () => {
  it('says why it cannot be made, and what to do', async () => {
    const { payment } = await taken();
    expect(words(await refund(payment))).toBe('REFUND_REFUSED: GoCardless has not collected this payment, or it came back, so there is nothing to refund.');
    clock = Date.parse('2027-01-10T09:00:00.000Z');
    gocardless.settings.refundWait = true;
    expect(words(await refund(payment))).toBe('REFUND_REFUSED: GoCardless refunds a payment once 7 days have passed since it was charged. Try again from 2027-01-14.');
    clock = Date.parse('2027-01-14T09:00:00.000Z');
    gocardless.settings.refunds = false;
    expect(words(await refund(payment))).toMatch(/^REFUND_REFUSED: Refunds are switched off in your GoCardless account\./);
    gocardless.settings.refunds = true;
    gocardless.settings.balance = 100;
    expect(words(await refund(payment))).toMatch(/^REFUND_REFUSED: Your GoCardless balance is lower than this refund\./);
    gocardless.settings.balance = Infinity;
    expect(words(await refund(payment))).toBe('answered');
    expect(words(await refund(payment, '0.01', 'refund-2'))).toBe('REFUND_REFUSED: This is more than is left of the payment.');
  });

  it('asked again after its answer was lost is the same refund, whole or in part', async () => {
    const { payment } = await taken();
    clock += 10 * DAY_MS;
    const first = ok(await refund(payment, '120.00'));
    gocardless.forgetKeys();
    expect(ok(await refund(payment, '120.00')).ref).toBe(first.ref);
    expect(gocardless.rows('refunds')).toHaveLength(1);
    expect(first).toMatchObject({ status: 'pending', amount: '120.00', paymentRef: payment });
  });

  it('is done when it is paid, and failed when the bank sends it back', async () => {
    const { payment } = await taken();
    clock += 10 * DAY_MS;
    const { ref } = ok(await refund(payment));
    const event = ok(await half().verifyWebhook(gocardless.deliver([gocardless.moveRefund(ref, 'paid', 'paid')])));
    expect(event).toMatchObject({ kind: 'refund', refundRef: ref, paymentRef: payment });
    expect(ok(await half().refundStatus(ref)).status).toBe('succeeded');
    gocardless.moveRefund(ref, 'funds_returned', 'funds_returned');
    expect(ok(await half().refundStatus(ref))).toMatchObject({ status: 'failed', failureMessage: expect.stringContaining('came back to you') as string });
  });

  it('that GoCardless could not answer may be tried again', async () => {
    const { payment } = await taken();
    clock += 10 * DAY_MS;
    gocardless.fail(1, 502, /POST \/refunds/);
    expect(await refund(payment)).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    expect(words(await refund(payment))).toBe('answered');
  });
});

describe('the credentials', () => {
  it('names what the token or the account cannot do', async () => {
    expect(ok(await half().checkCredentials())).toEqual({ ok: true, accountId: 'CR0001', livemode: false, missing: [] });
    fake({ readOnly: true, refunds: false });
    expect(ok(await half().checkCredentials()).missing).toEqual([expect.stringMatching(/^Read-write access/), expect.stringMatching(/^Refunds/)]);
  });

  it('a token of the other mode is sent nowhere', async () => {
    expect(await half({ access_token: ['live', 'made-up'].join('_') }).checkCredentials()).toMatchObject({ ok: false, code: 'MODE_MISMATCH' });
    expect(await half({ access_token: ['sandbox', 'made-up'].join('_') }, 'live').checkCredentials()).toMatchObject({ ok: false, code: 'MODE_MISMATCH' });
    expect(await half({ access_token: '' }).checkCredentials()).toMatchObject({ ok: false, code: 'CREDENTIALS_REFUSED' });
    expect(gocardless.requests).toEqual([]);
  });

  it('a refused token says so and is never said back', async () => {
    const wrong = 'another-made-up-token-entirely';
    const answer = await half({ access_token: wrong }).checkCredentials();
    expect(answer).toMatchObject({ ok: false, code: 'CREDENTIALS_REFUSED' });
    expect(JSON.stringify(answer)).not.toContain(wrong);
  });

  it('go to the API host of their mode in one header, and into no address and no body', async () => {
    const { payment } = await taken();
    clock += 10 * DAY_MS;
    await refund(payment);
    const members = createGocardlessSubscriptions({ http: gocardless.http, credentials, mode: 'test' }, { now });
    await members.listMissedEvents(null);
    expect(gocardless.requests.length).toBeGreaterThan(10);
    for (const one of gocardless.requests) {
      expect(new URL(one.url).origin).toBe('https://api-sandbox.gocardless.com');
      expect(one.headers['authorization']).toBe(`Bearer ${credentials.access_token}`);
      const rest = JSON.stringify([one.url, one.body, Object.entries(one.headers).filter(([name]) => name !== 'authorization')]);
      for (const secret of Object.values(credentials)) expect(rest).not.toContain(secret);
    }
  });

  it('nothing sent ever holds a fee for Adminium or a bank account', async () => {
    const { payment } = await taken();
    clock += 10 * DAY_MS;
    await refund(payment);
    expect(JSON.stringify(gocardless.requests.map((one) => one.body))).not.toMatch(/app_fee|iban|account_number|bank_account/i);
    expect(Object.keys(SCHEMES)).toEqual(['EUR', 'GBP']);
  });
});
