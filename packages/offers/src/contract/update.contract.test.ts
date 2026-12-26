/**
 * A SHOP THAT TRADES, TAKEN FROM THE RELEASE BEFORE POINTS TO THIS ONE.
 *
 * Its vouchers, cards, codes, a pack half used and an order that is still
 * open are there before; every row and every figure is the same after, and
 * each goes on where it stood. `OFFERS_BEFORE` is the folder of the earlier
 * release, built; without it these say nothing.
 */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, PACKAGE, REPO, SAYS, until, type Caller, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';
import { shopBundle } from './shop.ts';

const BEFORE = process.env['OFFERS_BEFORE'] ?? '';

describe.skipIf(REPO === '' || BEFORE === '').each(ENGINES)('the update on %s', (engine) => {
  let w: World;
  let desk: Caller;
  let sent = 0;
  let latte: Row;
  const at: Record<string, Row> = {};
  let before: Record<string, Row[]> = {};

  const order = async (price: string, codes: string[] = [], more: Row = {}): Promise<Row> => ok(await w.save('counter_orders', { note: '#1', ...more }, { order_lines: [{ item_id: latte['id'], unit_price: price, qty: 1 }], ...(codes.length === 0 ? {} : { order_codes: codes.map((typed) => ({ typed })) }) })).data;
  const all = async (): Promise<Record<string, Row[]>> => Object.fromEntries(await Promise.all(w.tables().filter((table) => /^(offers|counter)_/.test(table)).map(async (table) => [table, await w.rows(table)] as const)));
  /** Every row that was there is there, with the value it had in every column it had. */
  const same = (after: Record<string, Row[]>): void => {
    for (const [table, rows] of Object.entries(before)) {
      expect(after[table]?.length, table).toBe(rows.length);
      rows.forEach((row, index) => expect(Object.fromEntries(Object.keys(row).map((column) => [column, after[table]![index]![column]])), `${table} ${String(row['id'])}`).toEqual(row));
    }
  };

  beforeAll(async () => {
    w = await openWorld({ engine, file: 1, now: Date.UTC(2026, 11, 1, 9), addOn: packAddOn(BEFORE), app: shopBundle(false) });
    latte = await w.make('counter_items', { name: 'Latte', price: '5.00' });
    desk = await w.hire('Offers desk', 'Editor');
    const group = await w.make('offers_groups', { name: 'Regulars' });
    await w.make('offers_group_members', { group_id: group['id'], email: 'dana@day-guests.dev' });
    await w.make('offers_group_members', { group_id: group['id'], email: 'mina@day-guests.dev' });
    const offer = await w.make('offers_offers', { name: 'Autumn', public_name: { 'en-US': 'Autumn' }, gives: 'amount', value: '4.00', trigger: 'code', applies_to: 'order' });
    await w.set('offers_offers', offer['id'], { status: 'active' });
    at['code'] = await w.make('offers_codes', { offer_id: offer['id'], code: 'AUTUMN', max_uses: 3 });
    const five = { worth: 'amount', value: '5.00', public_name: '5.00 off' };
    at['bearer'] = await w.make('offers_vouchers', five);
    at['held'] = await w.make('offers_vouchers', { ...five, holder_email: 'dana@day-guests.dev', holder_name: 'Dana' });
    at['used'] = await w.make('offers_vouchers', { worth: 'thing', what: 'item', source_table: 'counter:items', source_row: String(latte['id']), public_name: 'One latte' });
    at['pack'] = await w.make('offers_vouchers', { worth: 'pack', what: 'item', source_table: 'counter:items', source_row: String(latte['id']), public_name: 'Ten lattes', uses_total: 10, holder_email: 'luis@day-guests.dev' });
    at['void'] = await w.make('offers_vouchers', five);
    for (const [voucher, action] of [['pack', 'use'], ['pack', 'use'], ['void', 'void']] as const) await w.make('offers_voucher_actions', { voucher_id: at[voucher]!['id'], action, note: 'At the counter' });
    at['card'] = await w.make('offers_gift_cards', { kind: 'card', recipient_name: 'Maya', recipient_email: 'maya@day-guests.dev', language: 'de-DE' });
    at['credit'] = await w.make('offers_gift_cards', { kind: 'credit', owner_email: 'omar@day-guests.dev' });
    at['later'] = await w.make('offers_gift_cards', { kind: 'card', recipient_name: 'Aisha', recipient_email: 'aisha@day-guests.dev', send_on: '2026-12-20' });
    for (const [card, amount] of [['card', '50.00'], ['credit', '12.34'], ['later', '25.00']] as const) await w.make('offers_card_actions', { card_id: at[card]!['id'], action: 'issue', amount, reason: 'Sold at the counter', paid_by: 'cash' });
    // Paid: with a code, a voucher for a thing, and a part of the card.
    at['paid'] = await order('30.00', ['AUTUMN']);
    await w.make('counter_payments', { order_id: at['paid']['id'], card_id: at['card']['id'], ask: '12.50' });
    await w.set('counter_orders', at['paid']['id'], { status: 'paid' });
    at['thing'] = await order('5.00', [String(at['used']['code'])]);
    await w.set('counter_orders', at['thing']['id'], { status: 'paid' });
    // Still open, with a voucher and a code held in it.
    const dana = await w.make('counter_customers', { name: 'Dana', email: 'dana@day-guests.dev' });
    at['open'] = await order('40.00', [String(at['held']['code']), 'AUTUMN'], { customer_id: dana['id'], proved: true });
    expect(Number(at['open']['total'])).toBe(31);
    // The card's, the credit's and the two named vouchers' own mails are out before anything is looked at.
    await until(async () => ((await w.mails()).length >= 4 ? true : undefined), 'the mails of before');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    before = await all();
    sent = (await w.mails()).length;
    await w.update(packAddOn(PACKAGE, '1.0.99'));
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('keeps every row, every balance and every hold, and sends nobody a mail', async () => {
    same(await all());
    // Nobody's address or tax number is made up for a business that never typed one.
    expect((await w.rows('offers_settings'))[0]).toMatchObject({ address_lines: null, tax_name: null, tax_number: null, foot_from: null });
    expect((await w.mails()).length).toBe(sent);
    const cards = await w.rows('offers_gift_cards');
    expect(['card', 'credit', 'later'].map((name) => Number(cards.find((row) => row['id'] === at[name]!['id'])!['balance']))).toEqual([37.5, 12.34, 25]);
    // Points are there and off: nobody is a member, and no voucher asks for anything it did not ask for before.
    expect((await w.rows('offers_settings'))[0]).toMatchObject({ points_state: 'off' });
    for (const row of await w.rows('offers_vouchers')) expect([Number(row['min_spend'] ?? 0), row['points_member_id']]).toEqual([0, null]);
    for (const table of ['members', 'lots', 'entries', 'actions', 'rewards', 'levels']) expect(await w.rows(`offers_points_${table}`), table).toEqual([]);
  });

  it('a voucher somebody bought keeps its holder while uses are left, and a group keeps nothing of somebody erased', async () => {
    // Not worked out for a row from before until it is written again, and Adminium takes a figure that is not there as uses left.
    for (const row of await w.rows('offers_vouchers')) expect([null, Number(row['uses_left'])], String(row['public_name'])).toContain(row['uses_kept'] === null ? null : Number(row['uses_kept']));
    for (const address of ['luis@day-guests.dev', 'mina@day-guests.dev']) ok(await w.root.send('POST', '/api/v1/privacy/erase', { address, confirm: address }));
    expect(await w.row('offers_vouchers', at['pack']!['id'])).toMatchObject({ status: 'issued', holder_email: 'luis@day-guests.dev' });
    expect((await w.rows('offers_group_members')).map((row) => row['email'])).toEqual(['dana@day-guests.dev', null]);
  });

  it('goes on with the open order: paid and cancelled, its voucher is given back once', async () => {
    const voucher = async (name: string): Promise<Row> => w.row('offers_vouchers', at[name]!['id']);
    await w.set('counter_orders', at['open']!['id'], { status: 'paid' });
    expect(await voucher('held')).toMatchObject({ status: 'used' });
    expect(Number((await w.rows('offers_codes'))[0]!['uses'])).toBe(2);
    await w.set('counter_orders', at['open']!['id'], { status: 'cancelled' });
    expect(await voucher('held')).toMatchObject({ status: 'issued' });
    expect(Number((await w.rows('offers_codes'))[0]!['uses'])).toBe(1);
    // A paid order from before is cancelled after: what it used comes back too.
    await w.set('counter_orders', at['thing']!['id'], { status: 'cancelled' });
    expect(await voucher('used')).toMatchObject({ status: 'issued' });
  });

  it('spends the card to the cent and no further, and the pack to its last use', async () => {
    const next = await order('60.00');
    expect(await w.save('counter_payments', { order_id: next['id'], card_id: at['card']!['id'], ask: '37.51' })).toMatchObject({ status: 409, details: { left: '37.50' } });
    ok(await w.save('counter_payments', { order_id: next['id'], card_id: at['card']!['id'], ask: '37.50' }));
    expect((await w.save('counter_payments', { order_id: next['id'], card_id: at['card']!['id'], ask: '1.00' })).status).toBe(409);
    expect(Number((await w.row('offers_gift_cards', at['card']!['id']))['balance'])).toBe(0);
    for (let use = 0; use < 8; use += 1) ok(await w.save('offers_voucher_actions', { voucher_id: at['pack']!['id'], action: 'use', note: 'At the counter' }, undefined, desk));
    expect((await w.save('offers_voucher_actions', { voucher_id: at['pack']!['id'], action: 'use', note: 'At the counter' }, undefined, desk)).status).toBe(409);
    expect((await w.save('offers_voucher_actions', { voucher_id: at['void']!['id'], action: 'use', note: 'At the counter' })).status).toBe(409);
  });

  it('then the app brings its points, and whoever worked at the desk takes a guest in', async () => {
    before = await all();
    await w.updateApp(shopBundle(true, '1.1.0'));
    same(await all());
    const [settings] = await w.rows('offers_settings');
    // Nobody joins a program that is not on.
    expect((await w.save('offers_points_actions', { kind: 'join', email: 'dana@day-guests.dev' }, undefined, desk)).status).toBe(409);
    await w.set('offers_settings', settings!['id'], { points_state: 'on', points_terms: 'Points are kept for 36 months.', points_terms_version: '1' });
    ok(await w.save('offers_points_actions', { kind: 'join', email: 'dana@day-guests.dev', name: 'Dana' }, undefined, desk));
    const [dana] = await w.rows('offers_points_members');
    const made = await order('80.00', [String(at['held']!['code'])], { member_id: dana!['id'], guest_email: 'dana@day-guests.dev', customer_id: (await w.rows('counter_customers'))[0]!['id'], proved: true });
    for (const status of ['paid', 'done']) await w.set('counter_orders', made['id'], { status });
    // What was paid, not what was rung up: the old voucher earns nothing.
    expect(Number((await w.row('offers_points_members', dana!['id']))['balance'])).toBe(75);
    // An order from before the update, finished now, with nobody named on it: nobody's points.
    await w.set('counter_orders', at['paid']!['id'], { status: 'done' });
    expect(await w.rows('offers_points_entries')).toHaveLength(1);
  });
});

describe.skipIf(REPO === '' || BEFORE === '' || !SAYS.customers).each(ENGINES)('the same update of a shop whose customers sign in on %s', (engine) => {
  let w: World;
  beforeAll(async () => {
    w = await openWorld({ engine, file: 10, now: Date.UTC(2026, 11, 1, 9), addOn: packAddOn(BEFORE), app: shopBundle(false, '1.0.0', undefined, true), customers: true });
  });
  afterAll(async () => {
    await w?.close();
  });

  it('opens nothing new to them before the owner says yes, and then lets them act for themselves', async () => {
    const email = 'dana@day-guests.dev';
    await w.make('counter_customers', { name: 'Dana', email });
    await w.make('offers_vouchers', { worth: 'amount', value: '5.00', public_name: '5.00 off', holder_email: email });
    const page = await w.visitor(email);
    const held = async (): Promise<Row> => ok(await page.reads('offers_vouchers_verified')).data[0]!;
    const seen = await held();
    const next = packAddOn(PACKAGE, '1.0.99');
    await w.upload('add-ons', next);
    const plan = ok(await w.root.send<Row>('POST', '/api/v1/add-ons/offers/update/plan', { to: next.version }));
    const unasked = await w.root.send('POST', '/api/v1/add-ons/offers/update', { to: next.version, planChecksum: plan['checksum'], roleTables: true });
    expect([unasked.status, unasked.details['reason']]).toEqual([422, 'PUBLIC_WIDER']);
    expect(await held()).toEqual(seen);
    expect((await page.asks({ kind: 'join', client_key: randomUUID() })).status).toBe(404);
    await w.update(next);
    expect(await held()).toMatchObject({ ...seen, points_spent: null });
    const [settings] = await w.rows('offers_settings');
    await w.set('offers_settings', settings!['id'], { points_state: 'on', points_terms: 'Points are kept for 36 months.', points_terms_version: '1' });
    ok(await page.asks({ kind: 'join', client_key: randomUUID() }));
    expect((await w.rows('offers_points_members')).map((row) => row['email'])).toEqual([email]);
  });
});
