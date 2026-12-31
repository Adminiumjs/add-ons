/** A part of a gift card's sale refunded: the money comes off the card in the save that gives it back, once, and is put back when the refund does not go through. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, PACKAGE, REPO, until, type Caller, type Reply, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';
import { dice, liveOn, type CardWorld } from '../testing/card-life.ts';
import { shopBundle } from './shop.ts';

const START = Date.UTC(2026, 11, 1, 9);
const DAY = 86_400_000;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const LIVES = Number(process.env['CARD_LIVES'] ?? 40);
const text = (ref: string, maxLength: number): Row => ({ ref, type: 'text', maxLength, nullable: true });
const money = (ref: string): Row => ({ ref, type: 'money', scale: 'currency', default: 0 });
const into = (action: string): Row => ({ addOn: 'offers', ledger: 'value', action });

/** The counter also sells cards to be mailed, as a web shop does. `parts`: its refunds name an amount, which an Offers before this one does not know. */
const cardShop = (version: string, parts: boolean) =>
  shopBundle(true, version, (table, tables) => {
    // A visit paid by card and called off gives the card its money back.
    const payments = table('payments');
    payments.postings[0].reverse = { on: { column: 'state', in: ['back'], own: true } };
    payments.columns.push({ ref: 'state', type: 'enum', enum: ['kept', 'back'], default: 'kept' });
    const part = { into: into('recall'), only: { column: 'line_id', set: true }, map: { sale: 'line_id', amount: 'amount', reason: 'why' } };
    tables.push(
      // Undone is what a till does to a ticket: what it did is taken back, and nobody is asked whether it can be. Again: a cancelled sale that stands after all.
      { ref: 'sales', columns: [pk, { ref: 'state', type: 'enum', enum: ['paying', 'paid', 'cancelled', 'undone', 'again'], default: 'paying' }] },
      {
        ref: 'card_backs',
        postings: [{ id: 'card-back', into: into('refund'), post: { on: { create: true } }, reverse: { on: { column: 'state', in: ['failed'] } }, map: { amount: 'amount', against_table: { value: 'counter:payments' }, against_row: 'payment_id' } }],
        columns: [pk, { ref: 'payment_id', type: 'fk', references: 'payments' }, money('amount'), { ref: 'state', type: 'enum', enum: ['sent', 'failed'], default: 'sent' }],
      },
      {
        ref: 'gift_lines',
        postings: [
          { id: 'card-make', into: into('issue'), via: 'sale_id', reserve: { on: { create: true } }, post: { on: { column: 'state', in: ['paid'] } }, reverse: { on: { column: 'state', in: ['cancelled', 'undone'] } }, map: { card: 'card_id', amount: 'worth', to_name: 'to_name', to_email: 'to_email', language: 'language', send_on: 'send_on' } },
          { id: 'card-recall', into: into('recall'), via: 'sale_id', post: { on: { column: 'state', in: ['cancelled'] } }, reverse: { on: { column: 'state', in: ['again'] } }, map: { sale: { row: true } } },
        ],
        columns: [pk, { ref: 'sale_id', type: 'fk', references: 'sales' }, money('worth'), text('to_name', 80), text('to_email', 200), text('language', 12), { ref: 'send_on', type: 'date', nullable: true }, { ref: 'card_id', type: 'int', nullable: true, rules: { addOnLink: { addOn: 'offers', table: 'gift_cards' } } }],
      },
      {
        ref: 'gift_refunds',
        ...(parts ? {
              postings: [
                { id: 'card-part', ...part, post: { on: { create: true } }, reverse: { on: { column: 'state', in: ['failed'] } } },
                // One that had failed and goes through after all takes the sum again.
                { id: 'card-part-late', ...part, post: { on: { column: 'state', in: ['done'], from: ['failed'] } }, reverse: { on: { column: 'state', in: ['failed'], from: ['done'] } } },
              ],
            } : {}),
        columns: [pk, { ref: 'line_id', type: 'fk', references: 'gift_lines', nullable: true }, money('amount'), text('why', 200), { ref: 'state', type: 'enum', enum: ['sent', 'done', 'failed'], default: 'sent' }],
      },
    );
  });

/** What the counter does with its cards all day. */
function desk(w: World) {
  let guests = 0;
  const card = (id: unknown): Promise<Row> => w.row('offers_gift_cards', id);
  const history = async (id: unknown): Promise<Row[]> => (await w.rows('offers_card_ledger')).filter((row) => String(row['card_id']) === String(id));
  /** A card of so much, sold and paid: its sale, the line that sold it, and the card. */
  const sold = async (worth = '50.00', more: Row = {}): Promise<{ sale: Row; line: Row; card: Row; email: string }> => {
    guests += 1;
    const email = `mira.${String(guests)}@day-guests.dev`;
    const sale = await w.make('counter_sales', { state: 'paying' }, { gift_lines: [{ worth, to_name: 'Mira', to_email: email, language: 'en-US', ...more }] });
    const line = (await w.rows('counter_gift_lines')).find((row) => String(row['sale_id']) === String(sale['id']))!;
    await w.set('counter_sales', sale['id'], { state: 'paid' });
    const made = (await w.rows('offers_gift_cards')).find((row) => row['recipient_email'] === email)!;
    expect(made).toMatchObject({ status: 'active' });
    return { sale, line, card: made, email };
  };
  const refund = (line: Row, amount: string, caller: Caller = w.root, why: string | null = null): Promise<Reply<{ data: Row }>> => w.save('counter_gift_refunds', { line_id: line['id'], amount, why }, undefined, caller);
  const pays = async (id: unknown, ask: string, caller: Caller = w.root): Promise<Reply<{ data: Row }>> => {
    const order = await w.make('counter_orders', { note: '#1' }, { order_lines: [{ unit_price: '60.00', qty: 1 }] });
    return w.save('counter_payments', { order_id: order['id'], card_id: id, ask }, undefined, caller);
  };
  const holds = async (id: unknown): Promise<number> => {
    const [figure, rows] = [Number((await card(id))['balance']), (await history(id)).reduce((total, row) => total - Number(row['taken']), 0)];
    expect(rows).toBeCloseTo(figure, 4);
    return figure;
  };
  const kinds = async (id: unknown): Promise<string[]> => (await history(id)).map((row) => `${String(row['kind'])} ${Number(row['taken']).toFixed(2)}`);
  const refused = (reply: Reply<unknown>): [number, unknown, number] => [reply.status, reply.details['reason'], Number(reply.details['left'])];
  const mails = async (id: unknown): Promise<unknown[]> => (await w.rows('offers_messages')).filter((row) => String(row['card_id']) === String(id)).map((row) => row['kind']);
  const callOff = (paid: Row): Promise<Row> => w.set('counter_payments', paid['id'], { state: 'back' });
  const fails = (back: Row): Promise<Row> => w.set('counter_gift_refunds', back['id'], { state: 'failed' });
  /** Each of its mails, with what became of it. */
  const post = async (id: unknown): Promise<string[]> => (await w.rows('offers_messages')).filter((row) => String(row['card_id']) === String(id)).map((row) => `${String(row['kind'])} ${String(row['status'])}`);
  return { card, history, sold, refund, pays, holds, kinds, refused, mails, callOff, fails, post };
}

describe.skipIf(REPO === '').each(ENGINES)('a part of a card\'s sale refunded on %s', (engine) => {
  let w: World;
  let at = START;
  let d: ReturnType<typeof desk>;
  beforeAll(async () => {
    w = await openWorld({ engine, file: 14, now: START, app: cardShop('1.0.0', true), twoServers: true });
    d = desk(w);
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('comes off the card, which goes on with the rest; the books hear it as the app\'s', async () => {
    const one = await d.sold();
    const back = ok(await d.refund(one.line, '20.00')).data;
    expect(await d.holds(one.card['id'])).toBe(30);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'active', void_reason: null });
    expect((await d.history(one.card['id'])).at(-1)).toMatchObject({ kind: 'recall', source_table: 'counter:gift_refunds', source_row: String(back['id']), books_way: 'app' });
    expect(await d.mails(one.card['id'])).toEqual(['gift_card']);
    ok(await d.pays(one.card['id'], '10.00'));
    // More than is left is refused, and the refund is not there.
    const before = (await w.rows('counter_gift_refunds')).length;
    expect(d.refused(await d.refund(one.line, '20.01'))).toEqual([409, 'used-up', 20]);
    expect((await w.rows('counter_gift_refunds')).length).toBe(before);
    expect(await d.holds(one.card['id'])).toBe(20);
  });

  it('is taken once for a refund, whatever becomes of its row, and put back once when it did not go through', async () => {
    const one = await d.sold();
    const back = ok(await d.refund(one.line, '20.00')).data;
    await w.set('counter_gift_refunds', back['id'], { state: 'done' });
    await w.set('counter_gift_refunds', back['id'], { state: 'sent' });
    expect(await d.holds(one.card['id'])).toBe(30);
    for (const state of ['failed', 'failed', 'sent', 'failed']) await w.change('counter_gift_refunds', back['id'], { state });
    expect(await d.kinds(one.card['id'])).toEqual(['issue -50.00', 'recall 20.00', 'refund -20.00']);
    // And the next one has all of it to give back.
    ok(await d.refund(one.line, '50.00'));
    expect(await d.holds(one.card['id'])).toBe(0);
  });

  it('a card with nothing left on it is cancelled and its holder told; when the refund fails it is a card again, and they are sent it', async () => {
    const one = await d.sold();
    ok(await d.pays(one.card['id'], '18.60'));
    const back = ok(await d.refund(one.line, '31.40', w.root, 'Paid twice')).data;
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Paid twice' });
    expect(await d.mails(one.card['id'])).toEqual(['gift_card', 'gift_card_cancelled']);
    expect(d.refused(await d.pays(one.card['id'], '1.00'))[0]).toBe(409);
    await w.set('counter_gift_refunds', back['id'], { state: 'failed' });
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'active', void_reason: null });
    expect(await d.holds(one.card['id'])).toBeCloseTo(31.4, 4);
    expect(await d.mails(one.card['id'])).toEqual(['gift_card', 'gift_card_cancelled', 'gift_card_again']);
    ok(await d.pays(one.card['id'], '1.40'));
    // The next refund goes through: told again.
    ok(await d.refund(one.line, '30.00'));
    expect(await d.mails(one.card['id'])).toEqual(['gift_card', 'gift_card_cancelled', 'gift_card_again', 'gift_card_cancelled']);
  });

  it('a card that is one again can be cancelled by hand, and what is on it is closed out', async () => {
    const one = await d.sold();
    const back = ok(await d.refund(one.line, '50.00')).data;
    await w.set('counter_gift_refunds', back['id'], { state: 'failed' });
    await w.set('offers_gift_cards', one.card['id'], { status: 'void', void_reason: 'Lost' });
    expect(await d.holds(one.card['id'])).toBe(0);
    expect(await d.kinds(one.card['id'])).toEqual(['issue -50.00', 'recall 50.00', 'refund -50.00', 'void 50.00']);
    // Nobody makes a cancelled card one again by hand.
    expect((await w.change('offers_gift_cards', one.card['id'], { status: 'active' })).status).toBeGreaterThanOrEqual(400);
    // Not a cent of it was spent: the money may go back all the same, and the write-off is set right for it, a part at a time.
    ok(await d.refund(one.line, '20.00'));
    const rest = ok(await d.refund(one.line, '30.00')).data;
    expect((await d.kinds(one.card['id'])).slice(4)).toEqual(['write_off -20.00', 'recall 20.00', 'write_off -30.00', 'recall 30.00']);
    expect(d.refused(await d.refund(one.line, '0.01'))).toEqual([409, 'used-up', 0]);
    // It fails: written off again, the card closed as before, and the next one may try.
    await d.fails(rest);
    expect((await d.history(one.card['id'])).slice(-2).map((row) => [row['kind'], Number(row['taken']), Number(row['balance_after']), row['books_way'], row['note']])).toEqual([
      ['refund', -30, 30, 'app', 'The refund did not go through. The card stays closed.'],
      ['write_off', 30, 0, 'ended', 'The refund did not go through. The card stays closed.'],
    ]);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Lost' });
    expect(await d.holds(one.card['id'])).toBe(0);
    ok(await d.refund(one.line, '30.00'));
    expect(await d.holds(one.card['id'])).toBe(0);
    expect(await d.mails(one.card['id'])).toEqual(['gift_card', 'gift_card_cancelled', 'gift_card_again']);
  });

  it('one partly spent and cancelled by hand holds nothing to give back; a refund that fails after that leaves it cancelled', async () => {
    const one = await d.sold();
    const back = ok(await d.refund(one.line, '10.00')).data;
    ok(await d.pays(one.card['id'], '15.00'));
    await w.set('offers_gift_cards', one.card['id'], { status: 'void', void_reason: 'Lost' });
    expect(d.refused(await d.refund(one.line, '5.00'))).toEqual([409, 'used-up', 0]);
    await w.set('counter_gift_refunds', back['id'], { state: 'failed' });
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Lost' });
    expect(await d.holds(one.card['id'])).toBe(10);
  });

  /** A card made at the desk and sold on a till's ticket that names it. */
  const onTicket = async (worth: string): Promise<{ ticket: Row; card: Row }> => {
    const card = await w.make('offers_gift_cards', { kind: 'card' });
    const ticket = await w.make('counter_sales', { state: 'paying' }, { gift_lines: [{ worth, card_id: card['id'] }] });
    await w.set('counter_sales', ticket['id'], { state: 'paid' });
    expect(await d.holds(card['id'])).toBe(Number(worth));
    return { ticket, card };
  };
  const told = async (id: unknown, since: number): Promise<unknown[]> => (await d.history(id)).slice(since).map((row) => [row['kind'], Number(row['taken']), Number(row['balance_after']), row['books_way'], row['note']]);
  const UNDONE = 'Taken back after the card was closed.';

  it('a ticket undone takes off the card what it put there', async () => {
    const { ticket, card } = await onTicket('50.00');
    await w.set('counter_sales', ticket['id'], { state: 'undone' });
    expect(await d.kinds(card['id'])).toEqual(['issue -50.00', 'adjust 50.00']);
    expect(await d.holds(card['id'])).toBe(0);
  });

  it('…and after its card was cancelled by hand or ran out, out of what was written off with it: once, not twice', async () => {
    for (const ended of [{ status: 'void', void_reason: 'Lost' }, { status: 'expired' }]) {
      const { ticket, card } = await onTicket('50.00');
      ok(await d.pays(card['id'], '15.00'));
      const top = await w.make('counter_sales', { state: 'paying' }, { gift_lines: [{ worth: '20.00', card_id: card['id'] }] });
      await w.set('counter_sales', top['id'], { state: 'paid' });
      await w.set('offers_gift_cards', card['id'], ended);
      expect(await d.holds(card['id'])).toBe(0);
      await w.set('counter_sales', top['id'], { state: 'undone' });
      expect(await told(card['id'], 4)).toEqual([
        ['write_off', -20, 20, 'ended', UNDONE],
        ['adjust', 20, 0, 'app', UNDONE],
      ]);
      // Of the fifty fifteen were spent: only thirty-five are there to be found.
      await w.set('counter_sales', ticket['id'], { state: 'undone' });
      expect(await told(card['id'], 6)).toEqual([
        ['write_off', -35, 35, 'ended', UNDONE],
        ['adjust', 35, 0, 'app', UNDONE],
      ]);
      expect(await d.card(card['id'])).toMatchObject({ status: ended.status });
      expect(await d.holds(card['id'])).toBe(0);
    }
  });

  it('money given back to a card that did not go through after the card was closed comes out of the write-off too', async () => {
    const one = await d.sold();
    const paid = ok(await d.pays(one.card['id'], '30.00')).data;
    const given = await w.make('counter_card_backs', { payment_id: paid['id'], amount: '12.00' });
    await w.set('offers_gift_cards', one.card['id'], { status: 'void', void_reason: 'Lost' });
    await w.set('counter_card_backs', given['id'], { state: 'failed' });
    expect(await told(one.card['id'], 4)).toEqual([
      ['write_off', -12, 12, 'ended', UNDONE],
      ['adjust', 12, 0, 'app', UNDONE],
    ]);
    expect(await d.holds(one.card['id'])).toBe(0);
  });

  it('a cancelled sale that stands after all gives its card what still stands written off', async () => {
    const one = await d.sold();
    const top = await w.make('counter_sales', { state: 'paying' }, { gift_lines: [{ worth: '20.00', card_id: one.card['id'] }] });
    await w.set('counter_sales', top['id'], { state: 'paid' });
    await w.set('counter_sales', one.sale['id'], { state: 'cancelled' });
    expect(await d.holds(one.card['id'])).toBe(0);
    // The top-up is undone meanwhile: its twenty are the buyer's again, and not the card's.
    await w.set('counter_sales', top['id'], { state: 'undone' });
    await w.set('counter_sales', one.sale['id'], { state: 'again' });
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'active' });
    expect(await d.holds(one.card['id'])).toBe(50);
  });

  it('money of a payment called off is not taken off its card by a give-back that fails later', async () => {
    const one = await d.sold();
    const paid = ok(await d.pays(one.card['id'], '30.00')).data;
    const given = await w.make('counter_card_backs', { payment_id: paid['id'], amount: '30.00' });
    await d.callOff(paid);
    await w.set('counter_card_backs', given['id'], { state: 'failed' });
    expect(await d.holds(one.card['id'])).toBe(50);
  });

  it('a refund row that names no line is of something else: it is saved and takes nothing off any card', async () => {
    const one = await d.sold();
    const rows = (await w.rows('offers_card_ledger')).length;
    ok(await w.save('counter_gift_refunds', { amount: '20.00' }));
    expect((await w.rows('offers_card_ledger')).length).toBe(rows);
    expect(await d.holds(one.card['id'])).toBe(50);
  });

  it('a payment called off after the rest was refunded: the card is one again for exactly that money, and its holder is told', async () => {
    const one = await d.sold();
    const visit = ok(await d.pays(one.card['id'], '18.60')).data;
    ok(await d.refund(one.line, '31.40'));
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void' });
    await d.callOff(visit);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'active', void_reason: null });
    expect(await d.holds(one.card['id'])).toBeCloseTo(18.6, 4);
    expect(await d.mails(one.card['id'])).toEqual(['gift_card', 'gift_card_cancelled', 'gift_card_again']);
    ok(await d.pays(one.card['id'], '18.60'));
  });

  it('…and with that refunded too, a first refund that fails leaves its own sum on it and no more', async () => {
    const one = await d.sold();
    const visit = ok(await d.pays(one.card['id'], '20.00')).data;
    const first = ok(await d.refund(one.line, '30.00')).data;
    await d.callOff(visit);
    ok(await d.refund(one.line, '20.00'));
    expect(await d.holds(one.card['id'])).toBe(0);
    await d.fails(first);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'active' });
    expect(await d.holds(one.card['id'])).toBe(30);
    expect((await d.pays(one.card['id'], '30.01')).status).toBe(409);
    ok(await d.pays(one.card['id'], '30.00'));
  });

  it('a card cancelled by hand stays so when a payment is called off: the money stands on it, its history says why, and it can still be refunded', async () => {
    const one = await d.sold();
    const visit = ok(await d.pays(one.card['id'], '20.00')).data;
    await w.set('offers_gift_cards', one.card['id'], { status: 'void', void_reason: 'Stolen' });
    await d.callOff(visit);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Stolen' });
    expect(await d.holds(one.card['id'])).toBe(20);
    expect((await d.history(one.card['id'])).at(-1)).toMatchObject({ kind: 'refund', note: 'Came back after the card was closed.' });
    expect(await d.mails(one.card['id'])).toEqual(['gift_card']);
    ok(await d.refund(one.line, '20.00'));
    expect(await d.holds(one.card['id'])).toBe(0);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Stolen' });
  });

  it('a card cancelled by hand with nothing on it is not brought back by an older refund that fails, and its code is not mailed', async () => {
    const one = await d.sold();
    const [a, b] = [ok(await d.refund(one.line, '20.00')).data, ok(await d.refund(one.line, '30.00')).data];
    await d.fails(b);
    ok(await d.pays(one.card['id'], '30.00'));
    await w.set('offers_gift_cards', one.card['id'], { status: 'void', void_reason: 'Stolen' });
    const before = await d.mails(one.card['id']);
    await d.fails(a);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Stolen' });
    expect(await d.holds(one.card['id'])).toBe(20);
    expect(await d.mails(one.card['id'])).toEqual(before);
    // The sum stands on it, so a second try has it to give back.
    ok(await d.refund(one.line, '20.00'));
    expect(await d.holds(one.card['id'])).toBe(0);
  });

  it('a refund that had failed and goes through after all takes its sum again, or is refused when it is spent', async () => {
    const one = await d.sold();
    const back = ok(await d.refund(one.line, '20.00')).data;
    await d.fails(back);
    await w.set('counter_gift_refunds', back['id'], { state: 'done' });
    expect(await d.holds(one.card['id'])).toBe(30);
    await d.fails(back);
    expect(await d.holds(one.card['id'])).toBe(50);
    ok(await d.pays(one.card['id'], '40.00'));
    expect(d.refused(await w.change('counter_gift_refunds', back['id'], { state: 'done' }))).toEqual([409, 'used-up', 10]);
    expect(await d.kinds(one.card['id'])).toEqual(['issue -50.00', 'recall 20.00', 'refund -20.00', 'recall 20.00', 'refund -20.00', 'spend 40.00']);
  });

  it(`never gives more than was put on it, over ${String(LIVES)} made-up lives`, async () => {
    for (let life = 0; life < LIVES; life += 1) {
      const roll = dice(7_000_003 + life);
      const one = await d.sold();
      const id = one.card['id'];
      let second: Row | undefined;
      const cents = (value: unknown): number => Math.round(Number(value) * 100);
      const sum = (amount: number): string => (amount / 100).toFixed(2);
      const refused = (reply: Reply<unknown>): boolean => {
        if (reply.status < 300) return false;
        expect([reply.status, reply.code]).toEqual([409, 'POSTING_REFUSED']);
        return true;
      };
      const world: CardWorld<Row, Row> = {
        topUp: async (amount) => {
          const sale = await w.make('counter_sales', { state: 'paying' }, { gift_lines: [{ worth: sum(amount), card_id: id }] });
          if (refused(await w.change('counter_sales', sale['id'], { state: 'paid' }))) return false;
          second = (await w.rows('counter_gift_lines')).find((row) => String(row['sale_id']) === String(sale['id']))!;
          return true;
        },
        bonus: async (amount) => !refused(await w.save('offers_card_actions', { card_id: id, action: 'top_up', amount: sum(amount), reason: 'Sorry', paid_by: 'other' })),
        pay: async (amount) => {
          const reply = await d.pays(id, sum(amount));
          return refused(reply) ? null : reply.body.data;
        },
        callOff: async (paid) => void (await d.callOff(paid)),
        giveBack: (paid, amount) => w.make('counter_card_backs', { payment_id: paid['id'], amount: sum(amount) }),
        takeAgain: async (given) => void (await w.set('counter_card_backs', given['id'], { state: 'failed' })),
        undoTopUp: async () => void (await w.set('counter_sales', second!['sale_id'], { state: 'undone' })),
        refund: async (sale, amount) => {
          const reply = await d.refund(sale === 'first' ? one.line : second!, sum(amount));
          return refused(reply) ? { left: cents(reply.details['left']) } : { ref: reply.body.data };
        },
        fail: async (back) => void (await d.fails(back)),
        succeed: async (back) => !refused(await w.change('counter_gift_refunds', back['id'], { state: 'done' })),
        cancelSale: async () => !refused(await w.change('counter_sales', one.sale['id'], { state: 'cancelled' })),
        uncancelSale: async () => void (await w.set('counter_sales', one.sale['id'], { state: 'again' })),
        cancelCard: async () => void (await w.set('offers_gift_cards', id, { status: 'void', void_reason: 'Lost' })),
        expire: async () => void (await w.set('offers_gift_cards', id, { status: 'expired' })),
        look: async () => {
          const [now, rows] = [await d.card(id), await d.history(id)];
          const of = (which: (row: Row) => boolean): number => rows.filter(which).reduce((total, row) => total + cents(row['taken']), 0);
          return { status: String(now['status']), balance: cents(now['balance']), rows: -of(() => true), told: -of((row) => row['books_way'] !== 'app'), apps: -of((row) => row['books_way'] === 'app'), ended: of((row) => row['books_way'] === 'ended'), notify: now['notify'] as string | null };
        },
      };
      await liveOn(world, roll, 6 + roll(9));
    }
  }, 1_500_000);

  it('two refunds at once have what is left between them', async () => {
    for (let round = 0; round < 4; round += 1) {
      const one = await d.sold();
      const replies = await Promise.all([d.refund(one.line, '30.00'), d.refund(one.line, '30.00', w.second)]);
      expect(replies.map((reply) => reply.status).sort()).toEqual([expect.any(Number), 409]);
      expect(replies.filter((reply) => reply.status < 300)).toHaveLength(1);
      expect(d.refused(replies.find((reply) => reply.status === 409)!)).toEqual([409, 'used-up', 20]);
      expect(await d.holds(one.card['id'])).toBe(20);
    }
  });

  it('a payment by the card at the same moment: one of the two goes first, and the card never goes below nothing', async () => {
    for (let round = 0; round < 4; round += 1) {
      const one = await d.sold();
      const [back, paid] = await Promise.all([d.refund(one.line, '40.00'), d.pays(one.card['id'], '30.00', w.second)]);
      expect([back.status < 300, paid.status < 300].filter(Boolean)).toHaveLength(1);
      expect(await d.holds(one.card['id'])).toBe(back.status < 300 ? 10 : 20);
    }
  });

  it('a sale cancelled gives nothing back to its card when an earlier refund of it fails: the money is owed to the buyer, who can still have all of it', async () => {
    const [part, all] = [await d.sold(), await d.sold()];
    for (const [one, amount] of [[part, '20.00'], [all, '50.00']] as const) {
      const back = ok(await d.refund(one.line, amount)).data;
      await w.set('counter_sales', one.sale['id'], { state: 'cancelled' });
      await d.fails(back);
      expect(await d.card(one.card['id'])).toMatchObject({ status: 'void' });
      expect(await d.holds(one.card['id'])).toBe(0);
      ok(await d.refund(one.line, '50.00'));
      expect(await d.holds(one.card['id'])).toBe(0);
    }
  });

  it('a sale cancelled after a part of it was refunded takes back the rest, and one whose card was used is still refused', async () => {
    const one = await d.sold();
    ok(await d.refund(one.line, '20.00'));
    await w.set('counter_sales', one.sale['id'], { state: 'cancelled' });
    expect(await d.kinds(one.card['id'])).toEqual(['issue -50.00', 'recall 20.00', 'void 30.00']);
    // The sale is cancelled, its thirty not given back yet: they may go, and no more than they.
    expect(d.refused(await d.refund(one.line, '30.01'))).toEqual([409, 'used-up', 30]);
    ok(await d.refund(one.line, '30.00'));
    const used = await d.sold();
    ok(await d.pays(used.card['id'], '5.00'));
    expect(d.refused(await w.change('counter_sales', used.sale['id'], { state: 'cancelled' }))).toEqual([409, 'used-up', 45]);
  });

  it('value put on the card since stays on it', async () => {
    const one = await d.sold();
    await w.make('offers_card_actions', { card_id: one.card['id'], action: 'top_up', amount: '25.00', reason: 'At the counter', paid_by: 'cash' });
    ok(await d.pays(one.card['id'], '20.00'));
    expect(d.refused(await d.refund(one.line, '30.01'))).toEqual([409, 'used-up', 30]);
    ok(await d.refund(one.line, '30.00'));
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'active' });
    expect(await d.holds(one.card['id'])).toBe(25);
  });

  it('a card dated for a later day goes out on its day, once, when its refund failed before; at once when it failed after; and never when its last day has passed', async () => {
    const later = { send_on: '2026-12-04' };
    const [kept, quick, slow, late, old, warned] = [await d.sold('50.00', later), await d.sold('50.00', later), await d.sold('50.00', later), await d.sold('50.00', later), await d.sold(), await d.sold()];
    await w.set('offers_gift_cards', old.card['id'], { expires_on: '2026-12-03' });
    await w.set('offers_gift_cards', warned.card['id'], { remind_on: '2026-12-04' });
    // Failed before anything was made of it: the mail that waits is the one that goes.
    await d.fails(ok(await d.refund(quick.line, '50.00')).data);
    const backs = [ok(await d.refund(slow.line, '50.00')).data, ok(await d.refund(late.line, '50.00')).data, ok(await d.refund(old.line, '50.00')).data, ok(await d.refund(warned.line, '50.00')).data];
    for (const one of [slow, late]) await until(async () => ((await d.post(one.card['id'])).includes('gift_card_dated skipped') ? true : undefined), 'the dated mail to be dropped', 150_000);
    await until(async () => ((await d.post(warned.card['id'])).includes('gift_card_expiring skipped') ? true : undefined), 'the reminder to be dropped', 150_000);
    for (const back of [backs[0]!, backs[3]!]) await d.fails(back);
    for (const one of [kept, quick, slow]) expect((await d.post(one.card['id'])).filter((mail) => mail.endsWith(' sent'))).toEqual([]);
    await w.clock((at += 3 * DAY));
    for (const back of [backs[1]!, backs[2]!]) await d.fails(back);
    expect(await d.card(old.card['id'])).toMatchObject({ status: 'void' });
    expect(await d.holds(old.card['id'])).toBe(50);
    const sent = async (one: { card: Row }): Promise<string[]> => (await d.post(one.card['id'])).filter((mail) => !mail.endsWith(' skipped')).sort();
    const all = [kept, quick, slow, late, old, warned];
    await until(async () => ((await Promise.all(all.map(sent))).flat().every((mail) => mail.endsWith(' sent')) ? true : undefined), 'the letters to go', 150_000);
    expect(await Promise.all(all.map(sent))).toEqual([['gift_card_dated sent'], ['gift_card_dated sent'], ['gift_card_dated sent'], ['gift_card_again sent'], ['gift_card sent', 'gift_card_cancelled sent'], ['gift_card sent', 'gift_card_again sent', 'gift_card_cancelled sent', 'gift_card_expiring sent']]);
    // A mail is marked as sent a moment before it reaches the post box.
    const reached = async (): Promise<number[]> => {
      const letters = await w.mails();
      return all.map((one) => letters.filter((letter) => letter.to.some((to) => to.includes(one.email))).length);
    };
    await until(async () => ((await reached()).reduce((total, count) => total + count, 0) >= 10 ? true : undefined), 'the letters in the post box');
    expect(await reached()).toEqual([1, 1, 1, 1, 2, 4]);
  });

  it('a card run out: unspent, its money may still go back; partly spent, there is nothing left', async () => {
    const [clean, used] = [await d.sold(), await d.sold()];
    ok(await d.pays(used.card['id'], '5.00'));
    for (const one of [clean, used]) await w.set('offers_gift_cards', one.card['id'], { expires_on: '2026-12-05' });
    await w.clock((at += 6 * DAY));
    for (const one of [clean, used]) await until(async () => ((await d.card(one.card['id']))['status'] === 'expired' ? true : undefined), 'the card to run out', 150_000);
    ok(await d.refund(clean.line, '50.00'));
    expect(await d.kinds(clean.card['id'])).toEqual(['issue -50.00', 'expire 50.00', 'write_off -50.00', 'recall 50.00']);
    expect(await d.card(clean.card['id'])).toMatchObject({ status: 'expired' });
    expect(d.refused(await d.refund(used.line, '1.00'))).toEqual([409, 'used-up', 0]);
  });
});

/** The release before this one: a shop that sells cards on it, updated with them in use. */
const BEFORE = process.env['OFFERS_BEFORE'] ?? '';
const manifest = BEFORE !== '' && existsSync(join(BEFORE, 'manifest.json')) ? readFileSync(join(BEFORE, 'manifest.json'), 'utf8') : '';
const FITS = manifest.includes('points_rates') && !manifest.includes('"back"');

describe.skipIf(REPO === '' || !FITS).each(ENGINES)('cards sold before the update on %s', (engine) => {
  let w: World;
  let d: ReturnType<typeof desk>;
  let open: Awaited<ReturnType<typeof d.sold>>;
  let used: Awaited<ReturnType<typeof d.sold>>;
  let gone: Awaited<ReturnType<typeof d.sold>>;
  const all = async (): Promise<Record<string, Row[]>> => Object.fromEntries(await Promise.all(w.tables().filter((table) => /^(offers|counter)_/.test(table) && table !== 'offers_messages').map(async (table) => [table, await w.rows(table)] as const)));
  let before: Record<string, Row[]>;
  beforeAll(async () => {
    w = await openWorld({ engine, file: 15, now: START, addOn: packAddOn(BEFORE), app: cardShop('1.0.0', false) });
    d = desk(w);
    [open, used, gone] = [await d.sold(), await d.sold(), await d.sold()];
    ok(await d.pays(used.card['id'], '18.60'));
    await w.set('counter_sales', gone.sale['id'], { state: 'cancelled' });
    before = await all();
    await w.update(packAddOn(PACKAGE, '1.0.99'));
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('are as they were, and an app that names no amount cancels as it did', async () => {
    // Two columns are new on a card, and say nothing of an old one.
    const now = await all();
    now['offers_gift_cards'] = now['offers_gift_cards']!.map(({ refunded_out: ended, mail_round: round, ...row }) => {
      expect([ended, round]).toEqual([false, null]);
      return row;
    });
    expect(now).toEqual(before);
    expect(d.refused(await w.change('counter_sales', used.sale['id'], { state: 'cancelled' }))).toEqual([409, 'used-up', expect.closeTo(31.4, 4)]);
    const one = await d.sold();
    await w.set('counter_sales', one.sale['id'], { state: 'cancelled' });
    expect(await d.kinds(one.card['id'])).toEqual(['issue -50.00', 'void 50.00']);
    expect(await d.card(one.card['id'])).toMatchObject({ status: 'void', void_reason: 'Its order was cancelled after it was paid.', notify: 'cancelled' });
  });

  it('can be refunded in part once the app names an amount', async () => {
    await w.updateApp(cardShop('1.1.0', true));
    ok(await d.refund(open.line, '20.00'));
    expect(await d.holds(open.card['id'])).toBe(30);
    const back = ok(await d.refund(used.line, '31.40')).data;
    expect(await d.card(used.card['id'])).toMatchObject({ status: 'void' });
    await w.set('counter_gift_refunds', back['id'], { state: 'failed' });
    expect(await d.card(used.card['id'])).toMatchObject({ status: 'active' });
    expect(await d.holds(used.card['id'])).toBeCloseTo(31.4, 4);
  });
});
