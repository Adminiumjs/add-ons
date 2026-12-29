/** A part of a gift card's sale refunded: the money comes off the card in the save that gives it back, once, and is put back when the refund does not go through. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, PACKAGE, REPO, until, type Caller, type Reply, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';
import { shopBundle } from './shop.ts';

const START = Date.UTC(2026, 11, 1, 9);
const DAY = 86_400_000;
const pk = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength: number): Row => ({ ref, type: 'text', maxLength, nullable: true });
const money = (ref: string): Row => ({ ref, type: 'money', scale: 'currency', default: 0 });
const into = (action: string): Row => ({ addOn: 'offers', ledger: 'value', action });

/** The counter also sells cards to be mailed, as a web shop does. `parts`: its refunds name an amount, which an Offers before this one does not know. */
const cardShop = (version: string, parts: boolean) =>
  shopBundle(true, version, (_table, tables) => {
    tables.push(
      { ref: 'sales', columns: [pk, { ref: 'state', type: 'enum', enum: ['paying', 'paid', 'cancelled'], default: 'paying' }] },
      {
        ref: 'gift_lines',
        postings: [
          { id: 'card-make', into: into('issue'), via: 'sale_id', reserve: { on: { create: true } }, post: { on: { column: 'state', in: ['paid'] } }, reverse: { on: { column: 'state', in: ['cancelled'] } }, map: { amount: 'worth', to_name: 'to_name', to_email: 'to_email', language: 'language' } },
          { id: 'card-recall', into: into('recall'), via: 'sale_id', post: { on: { column: 'state', in: ['cancelled'] } }, map: { sale: { row: true } } },
        ],
        columns: [pk, { ref: 'sale_id', type: 'fk', references: 'sales' }, money('worth'), text('to_name', 80), text('to_email', 200), text('language', 12)],
      },
      {
        ref: 'gift_refunds',
        ...(parts ? { postings: [{ id: 'card-part', into: into('recall'), post: { on: { create: true } }, reverse: { on: { column: 'state', in: ['failed'] } }, map: { sale: 'line_id', amount: 'amount', reason: 'why' } }] } : {}),
        columns: [pk, { ref: 'line_id', type: 'fk', references: 'gift_lines' }, money('amount'), text('why', 200), { ref: 'state', type: 'enum', enum: ['sent', 'done', 'failed'], default: 'sent' }],
      },
    );
  });

/** What the counter does with its cards all day. */
function desk(w: World) {
  let guests = 0;
  const card = (id: unknown): Promise<Row> => w.row('offers_gift_cards', id);
  const history = async (id: unknown): Promise<Row[]> => (await w.rows('offers_card_ledger')).filter((row) => String(row['card_id']) === String(id));
  /** A card of so much, sold and paid: its sale, the line that sold it, and the card. */
  const sold = async (worth = '50.00'): Promise<{ sale: Row; line: Row; card: Row; email: string }> => {
    guests += 1;
    const email = `mira.${String(guests)}@day-guests.dev`;
    const sale = await w.make('counter_sales', { state: 'paying' }, { gift_lines: [{ worth, to_name: 'Mira', to_email: email, language: 'en-US' }] });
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
  return { card, history, sold, refund, pays, holds, kinds, refused, mails };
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
    // Not a cent of it was spent: the money may go back all the same, and nothing is on the card to take.
    ok(await d.refund(one.line, '50.00'));
    expect(await d.kinds(one.card['id'])).toHaveLength(4);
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

  it('a card run out: unspent, its money may still go back; partly spent, there is nothing left', async () => {
    const [clean, used] = [await d.sold(), await d.sold()];
    ok(await d.pays(used.card['id'], '5.00'));
    for (const one of [clean, used]) await w.set('offers_gift_cards', one.card['id'], { expires_on: '2026-12-05' });
    await w.clock((at += 6 * DAY));
    for (const one of [clean, used]) await until(async () => ((await d.card(one.card['id']))['status'] === 'expired' ? true : undefined), 'the card to run out', 150_000);
    ok(await d.refund(clean.line, '50.00'));
    expect(await d.kinds(clean.card['id'])).toEqual(['issue -50.00', 'expire 50.00']);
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
    expect(await all()).toEqual(before);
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
