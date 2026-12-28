/**
 * A SHOP WHOSE POINTS ARE ON, TAKEN FROM THE RELEASE BEFORE TO THIS ONE.
 *
 * `OFFERS_BEFORE` is the folder of that release, built; one that knows no
 * points, or none at all, and these say nothing.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, PACKAGE, REPO, until, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';
import { shopBundle } from './shop.ts';

const BEFORE = process.env['OFFERS_BEFORE'] ?? '';
const manifest = BEFORE !== '' && existsSync(join(BEFORE, 'manifest.json')) ? readFileSync(join(BEFORE, 'manifest.json'), 'utf8') : '';
const FITS = manifest.includes('points_members') && !manifest.includes('points_rates');

describe.skipIf(REPO === '' || !FITS).each(ENGINES)('points that go on after the update on %s', (engine) => {
  let w: World;
  let latte: Row;
  let before: Record<string, Row[]> = {};
  const who: Record<string, Row> = {};
  const all = async (): Promise<Record<string, Row[]>> => Object.fromEntries(await Promise.all(w.tables().filter((table) => /^(offers|counter)_/.test(table)).map(async (table) => [table, await w.rows(table)] as const)));
  const member = (name: string): Promise<Row> => w.row('offers_points_members', who[name]!['id']);
  const balance = async (name: string): Promise<number> => Number((await member(name))['balance']);
  const settings = async (): Promise<Row> => (await w.rows('offers_settings'))[0]!;
  const act = async (values: Row): Promise<Row> => ok(await w.save('offers_points_actions', { app: 'counter', ...values })).data;
  const joins = async (name: string): Promise<void> => {
    const email = `${name}@day-guests.dev`;
    await act({ kind: 'join', email, name });
    who[name] = (await w.rows('offers_points_members')).find((row) => row['email'] === email)!;
  };
  const order = async (name: string, price: string, more: Row = {}): Promise<Row> => ok(await w.save('counter_orders', { member_id: who[name]!['id'], note: '#1', ...more }, { order_lines: [{ item_id: latte['id'], unit_price: price, qty: 1 }] })).data;
  const finish = async (made: Row): Promise<void> => {
    for (const status of ['paid', 'done']) await w.set('counter_orders', made['id'], { status });
  };
  const back = async (made: Row, amount: string): Promise<unknown> => ok(await w.save('counter_refunds', { order_id: made['id'], amount }));
  let open: Row;
  let paid: Row;
  let card: Row;
  let coffee: Row;

  beforeAll(async () => {
    w = await openWorld({ engine, file: 13, now: Date.UTC(2026, 11, 1, 9), addOn: packAddOn(BEFORE), app: shopBundle(true, '1.0.0', undefined, true), customers: true });
    latte = await w.make('counter_items', { name: 'Latte', price: '5.00' });
    await w.set('offers_settings', (await settings())['id'], { points_state: 'on', points_since: '2026-12-01', points_each: '2', points_terms: 'Points are kept for 36 months.', points_terms_version: '1' });
    coffee = await w.make('offers_points_rewards', { name: 'Coffee', points: 50, worth: 'amount', value: '5.00', min_spend: '0' });
    for (const name of ['dana', 'omar', 'gone']) await joins(name);
    paid = await order('dana', '40.00');
    await finish(paid);
    open = await order('dana', '10.00');
    const his = await order('omar', '30.00');
    await finish(his);
    await act({ kind: 'swap', member_id: who['omar']!['id'], reward_id: coffee['id'], proof: 'omar@day-guests.dev' });
    await w.make('offers_points_adjustments', { member_id: who['dana']!['id'], points: 5, reason: 'For the staff alone' });
    await act({ kind: 'leave', member_id: who['gone']!['id'] });
    card = await w.make('offers_gift_cards', { kind: 'card' });
    await w.make('offers_card_actions', { card_id: card['id'], action: 'issue', amount: '50.00', reason: 'Sold at the counter', paid_by: 'cash' });
    before = await all();
    await w.update(packAddOn(PACKAGE, '1.0.99'));
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('changes no row and no figure, and guesses nothing about what was before', async () => {
    const after = await all();
    // A mail that waited may have gone meanwhile.
    for (const [table, rows] of Object.entries(before).filter(([name]) => name !== 'offers_messages')) {
      expect(after[table]?.length, table).toBe(rows.length);
      rows.forEach((row, index) => expect(Object.fromEntries(Object.keys(row).map((column) => [column, after[table]![index]![column]])), `${table} ${String(row['id'])}`).toEqual(row));
    }
    expect((await w.rows('offers_card_ledger')).map((row) => row['books_way'])).toEqual([null]);
    expect((await w.rows('offers_points_entries')).filter((row) => row['kind'] === 'adjust').map((row) => row['said'])).toEqual([null]);
    expect(await member('gone')).toMatchObject({ state: 'left', email: null, kept_until: null });
  });

  it('a reason typed before stays with the staff: nothing of it is in what the member may read', async () => {
    await w.make('counter_customers', { name: 'Dana', email: 'dana@day-guests.dev' });
    const page = await w.visitor('dana@day-guests.dev');
    const reads = async (): Promise<string> => JSON.stringify(ok(await page.reads('offers_points_entries_verified')));
    const old = await reads();
    expect(old).toContain('"adjust"');
    expect(old).not.toContain('For the staff alone');
    await w.make('offers_points_adjustments', { member_id: who['dana']!['id'], points: 1, reason: 'Sorry for the wait' });
    await w.make('offers_points_adjustments', { member_id: who['dana']!['id'], points: -1, reason: 'Counted twice' });
    const now = await reads();
    expect(now).toContain('Sorry for the wait');
    expect(now).not.toContain('For the staff alone');
  });

  it('the rate that is on is the first of the list, without anybody saving the settings', async () => {
    await until(async () => ((await settings())['points_book'] === 'open' ? true : undefined), 'the first rate', 150_000);
    const rates = JSON.parse(String((await settings())['points_rates'])) as Row[];
    expect(rates.map((one) => [one['since'], one['by'], Number(one['each'])])).toEqual([[null, 'money', 2]]);
  });

  it('an app that says nothing new earns and gives back as it did', async () => {
    await w.make('offers_points_rate_changes', { settings_id: (await settings())['id'], points_by: 'money', points_each: '1', points_from: '0' });
    expect(await balance('dana')).toBe(85);
    await finish(open);
    expect(await balance('dana')).toBe(95);
    await back(paid, '20.00');
    expect(await balance('dana')).toBe(55);
  });

  it('and one that says when an order was made has the rate of that moment', async () => {
    await w.updateApp(
      shopBundle(true, '1.1.0', (table) => {
        table('orders').columns.push({ ref: 'made_at', type: 'timestamptz', nullable: true });
        table('orders').postings.find((one: Row) => one['id'] === 'points').map.rated_at = 'made_at';
      }, true),
    );
    const had = await balance('dana');
    await finish(await order('dana', '10.00', { made_at: '2026-12-01T09:00:00.000Z' }));
    expect(await balance('dana')).toBe(had + 20);
    await finish(await order('dana', '10.00'));
    expect(await balance('dana')).toBe(had + 30);
  });

  it('is switched off and on again with its rate as it was', async () => {
    const id = (await settings())['id'];
    for (const values of [{ points_state: 'off' }, { points_state: 'on', points_by: 'money', points_each: '1', points_from: '0.00' }]) await w.set('offers_settings', id, values);
    expect((JSON.parse(String((await settings())['points_rates'])) as Row[]).map((one) => Number(one['each']))).toEqual([2, 1]);
  });

  it('a new row of an old card says how it was paid, and the old one stays as it was', async () => {
    await w.make('offers_card_actions', { card_id: card['id'], action: 'top_up', amount: '20.00', reason: 'At the counter', paid_by: 'card' });
    expect((await w.rows('offers_card_ledger')).map((row) => row['books_way'])).toEqual([null, 'card']);
    expect(Number((await w.row('offers_gift_cards', card['id']))['balance'])).toBe(70);
  });

  it('somebody whose swap was before the update is known for the days after it too, once their points moved again', async () => {
    await finish(await order('omar', '10.00'));
    await act({ kind: 'leave', member_id: who['omar']!['id'] });
    expect(await member('omar')).toMatchObject({ state: 'left', name: null, email: 'omar@day-guests.dev' });
    expect(String((await member('omar'))['kept_until']).slice(0, 10)).toBe('2027-01-30');
  });
});
