/**
 * An amount that a reader did not take, as Stripe answers it: refused, answered
 * too late, and what is said when taking it back does not work either.
 */
import { describe, expect, it } from 'vitest';

import type { PaymentHttpClient } from '@adminium/add-on-host/contracts';

import { createStripeTerminal } from './terminal.ts';

type Json = Record<string, unknown>;
const refused = (status: number, code: string): [number, Json] => [status, { error: { type: 'invalid_request_error', code, message: `Refused: ${code}.` } }];
const intent = (status: string, more: Json = {}): Json => ({ id: 'pi_1', object: 'payment_intent', livemode: false, currency: 'eur', amount: 1200, status, ...more });
const TAKEN = intent('succeeded', { amount_received: 1200, latest_charge: { payment_method_details: { card_present: { brand: 'visa', last4: '4242' } } } });

/** One amount handed to `tmr_1`: how the hand-over and the cancel are answered, and what the charge reads as after that. Null: no answer. */
function sent(answers: { handed: [number, Json]; cancelled?: [number, Json] | null; then?: Json | null; reader?: Json }) {
  const asked: string[] = [];
  const http: PaymentHttpClient = async (url, init) => {
    const { pathname } = new URL(url);
    asked.push(`${init?.method ?? 'GET'} ${pathname}`);
    const answer = ((): [number, Json] | null => {
      if (pathname.endsWith('/process_payment_intent')) return answers.handed;
      if (pathname.endsWith('/cancel')) return answers.cancelled === undefined ? [200, intent('canceled')] : answers.cancelled;
      if (pathname === '/v1/payment_intents') return [200, intent('requires_payment_method')];
      if (pathname.startsWith('/v1/payment_intents/')) return answers.then == null ? null : [200, answers.then];
      return [200, { id: 'tmr_1', object: 'terminal.reader', livemode: false, status: 'online', ...answers.reader }];
    })();
    if (answer === null) throw new Error('timed out');
    return { status: answer[0], headers: { get: () => 'application/json' }, text: async () => JSON.stringify(answer[1]) };
  };
  const terminal = createStripeTerminal({ http, credentials: { secret_key: 'rk_test_unitcase000001' }, mode: 'test' });
  return { asked, state: terminal.sendToReader({ readerId: 'tmr_1', amount: '12.00', currency: 'EUR', attemptId: 'att_1', idempotencyKey: 'att_1:send', tipping: false }) };
}

describe('an amount the reader did not take', () => {
  const TIMEOUT = refused(400, 'terminal_reader_timeout');
  const NO = refused(400, 'payment_intent_unexpected_state');

  it('is cancelled, and the reader’s refusal is the answer', async () => {
    const { asked, state } = sent({ handed: TIMEOUT });
    expect(await state).toMatchObject({ ok: false, code: 'READER_OFFLINE' });
    expect(asked).toEqual(['POST /v1/payment_intents', 'POST /v1/terminal/readers/tmr_1/process_payment_intent', 'POST /v1/payment_intents/pi_1/cancel']);
  });

  it('is a payment where the card was taken before the cancel', async () => {
    expect(await sent({ handed: TIMEOUT, cancelled: NO, then: TAKEN }).state).toMatchObject({ ok: true, ref: 'pi_1:tmr_1', status: 'succeeded', amount: '12.00', paymentRef: 'pi_1', last4: '4242' });
    expect(await sent({ handed: refused(400, 'terminal_reader_busy'), cancelled: NO, then: TAKEN }).state).toMatchObject({ ok: true, status: 'succeeded' });
  });

  it('is followed where it stands on the reader all the same', async () => {
    const reader = { action: { status: 'in_progress', process_payment_intent: { payment_intent: 'pi_1' } } };
    expect(await sent({ handed: TIMEOUT, cancelled: null, then: intent('requires_payment_method'), reader }).state).toMatchObject({ ok: true, ref: 'pi_1:tmr_1', status: 'on_reader', paymentRef: null });
  });

  it('is refused where the lost cancel had worked, and where another payment is on the reader', async () => {
    expect(await sent({ handed: TIMEOUT, cancelled: null, then: intent('canceled') }).state).toMatchObject({ ok: false, code: 'READER_OFFLINE' });
    expect(await sent({ handed: refused(400, 'terminal_reader_busy'), cancelled: null, then: intent('requires_payment_method') }).state).toMatchObject({ ok: false, code: 'READER_BUSY' });
  });

  it('is not known where nothing is answered any more, so it is asked for again', async () => {
    expect(await sent({ handed: TIMEOUT, cancelled: null, then: null }).state).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
  });
});

describe('an amount taken back from the reader', () => {
  /** What the charge reads as, one after the other, the last for good; how the two cancels are answered. Null: no answer. */
  function takenBack(reads: readonly (Json | null)[], answers: { off?: [number, Json] | null; cancelled?: [number, Json] | null } = {}) {
    let at = 0;
    const asked: string[] = [];
    const http: PaymentHttpClient = async (url, init) => {
      const { pathname } = new URL(url);
      if (init?.method === 'POST') asked.push(pathname);
      const answer = ((): [number, Json] | null => {
        if (pathname.endsWith('/cancel_action')) return answers.off === undefined ? [200, { id: 'tmr_1', object: 'terminal.reader', livemode: false, status: 'online' }] : answers.off;
        if (pathname.endsWith('/cancel')) return answers.cancelled === undefined ? [200, intent('canceled')] : answers.cancelled;
        if (!pathname.startsWith('/v1/payment_intents/')) return [200, { id: 'tmr_1', object: 'terminal.reader', livemode: false, status: 'online' }];
        const one = reads[Math.min(at, reads.length - 1)]!;
        at += 1;
        return one === null ? null : [200, one];
      })();
      if (answer === null) throw new Error('timed out');
      return { status: answer[0], headers: { get: () => 'application/json' }, text: async () => JSON.stringify(answer[1]) };
    };
    const terminal = createStripeTerminal({ http, credentials: { secret_key: 'rk_test_unitcase000001' }, mode: 'test' });
    return { asked, state: terminal.cancelOnReader('pi_1:tmr_1') };
  }
  const WAITS = intent('requires_payment_method');

  it('is cancelled where the cancel had worked and only its answer was lost', async () => {
    const { asked, state } = takenBack([WAITS, WAITS, intent('canceled')], { cancelled: null });
    expect(await state).toMatchObject({ ok: true, status: 'cancelled', paymentRef: null });
    expect(asked).toEqual(['/v1/terminal/readers/tmr_1/cancel_action', '/v1/payment_intents/pi_1/cancel']);
  });

  it('is a payment where the card was quicker than the cancel, whichever of the two got no answer', async () => {
    const paid = { ok: true, status: 'succeeded', amount: '12.00', paymentRef: 'pi_1' };
    expect(await takenBack([WAITS, WAITS, TAKEN], { cancelled: null }).state).toMatchObject(paid);
    expect(await takenBack([WAITS, TAKEN], { off: refused(400, 'terminal_reader_timeout') }).state).toMatchObject(paid);
  });

  it('is not known while it still waits, or nothing is answered: never said to be cancelled', async () => {
    expect(await takenBack([WAITS], { cancelled: null }).state).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    expect(await takenBack([WAITS, WAITS, null], { cancelled: null }).state).toMatchObject({ ok: false, code: 'UNAVAILABLE', retryable: true });
    expect(await takenBack([WAITS], { off: refused(400, 'terminal_reader_timeout') }).state).toMatchObject({ ok: false, code: 'READER_OFFLINE' });
  });
});
