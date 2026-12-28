/** What is kept for later: the rate an order was promised, what somebody who left still owes, and what each row of a card is in the books. */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, REPO, until, type Row } from './harness.ts';
import { shopBundle } from './shop.ts';
import { openTill, START, type Till } from './till.ts';

const text = (ref: string): Row => ({ ref, type: 'text', maxLength: 40, nullable: true });
const amount = (ref: string): Row => ({ ref, type: 'decimal', scale: 2, nullable: true });
const app = shopBundle(
  true,
  '1.0.0',
  (table) => {
    table('orders').columns.push({ ref: 'made_at', type: 'timestamptz', nullable: true }, amount('page_rate'), text('page_by'), amount('page_from'));
    Object.assign(table('orders').postings.find((one: Row) => one['id'] === 'points').map, { rated_at: 'made_at', rate: 'page_rate', rate_by: 'page_by', rate_from: 'page_from' });
    table('refunds').columns.push(amount('goods'), amount('goods_cost'));
    Object.assign(table('refunds').postings.find((one: Row) => one['id'] === 'points-back').map, { goods: 'goods', order_goods: 'goods_cost' });
  },
  true,
);
const HOUR = 3_600_000;

describe.skipIf(REPO === '').each(ENGINES)('what is kept on %s', (engine) => {
  let k: Till;
  let coffee: Row;
  beforeAll(async () => {
    k = await openTill(engine, 12, app, false, true);
    coffee = await k.reward('Coffee', 50);
  });
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });
  let at = START;
  const forward = async (by: number): Promise<void> => k.w.clock((at += by));
  const iso = (by = 0): string => new Date(at + by).toISOString();
  const settings = async (): Promise<Row> => (await k.w.rows('offers_settings'))[0]!;
  const rates = async (): Promise<Row[]> => JSON.parse(String((await settings())['points_rates'])) as Row[];
  const entries = async (of: Row): Promise<Row[]> => (await k.w.rows('offers_points_entries')).filter((row) => String(row['member_id']) === String(of['id']));

  it('an order earns by the rate it was promised, and a made-up one is not listened to', async () => {
    expect(await rates()).toEqual([{ since: null, by: 'money', each: expect.stringMatching(/^1/), from: expect.stringMatching(/^0/) }]);
    const who = await k.joins();
    const before = iso();
    await forward(2 * HOUR);
    await k.rate('3');
    expect((await rates()).map((one) => Number(one['each']))).toEqual([1, 3]);
    // Another setting says nothing new, and a save that failed leaves nothing behind.
    await k.set({ from_name: 'The counter' });
    expect(await rates()).toHaveLength(2);
    await forward(2 * HOUR);
    const now = iso();
    const earned = async (more: Row): Promise<number> => {
      const had = await k.balance(who);
      await k.finished(who, '10.00', more);
      return (await k.agreed(who)) - had;
    };
    expect(await earned({})).toBe(30);
    expect(await earned({ made_at: before })).toBe(10);
    expect(await earned({ made_at: now })).toBe(30);
    expect(await earned({ made_at: before, page_rate: '100', page_by: 'money', page_from: '0' })).toBe(10);
    // Two hours ago is too long for a page that was still open.
    expect(await earned({ made_at: now, page_rate: '1', page_by: 'money', page_from: '0' })).toBe(30);
    await k.rate('1.00');
    const after = iso(10 * 60_000);
    expect(await earned({ made_at: after, page_rate: '3', page_by: 'money', page_from: '0' })).toBe(30);
    expect(await earned({ made_at: after })).toBe(10);
  });

  it('points switched on by an earlier version get their first rate by themselves', async () => {
    await k.w.set('offers_settings', (await settings())['id'], { points_since: '2026-11-01' });
    await until(async () => ((await settings())['points_book'] === 'open' ? true : undefined), 'the first rate', 120_000);
    expect((await rates()).length).toBeGreaterThan(0);
    // And the rate can be changed as before.
    const count = (await rates()).length;
    await k.rate('4');
    await k.rate('1');
    expect(await rates()).toHaveLength(count + 2);
  });

  it('a save of the settings is never refused over the spelling of a figure, on, off and on again', async () => {
    const untouched = { points_by: 'money', points_each: '1', points_from: '0.00' };
    for (const values of [
      { points_state: 'off' },
      { points_state: 'on', ...untouched },
      { points_state: 'off' },
      { points_state: 'on', ...untouched, points_each: '2.5' },
      { points_state: 'off', points_from: '0' },
      { points_state: 'on', ...untouched, points_from: '5' },
      { points_each: '1.00', points_from: '0.0000' },
      { points_each: '1', points_from: '0', points_warn_days: 31 },
      { points_state: 'ending' },
      { points_state: 'on' },
    ]) {
      const said = await k.w.change('offers_settings', (await settings())['id'], values);
      expect(said.status, `${JSON.stringify(values)} ${k.said(said)}`).toBe(200);
    }
    // What was set there and not on the page is what counts from then on.
    const who = await k.joins();
    await k.w.change('offers_settings', (await settings())['id'], { points_each: '2.00' });
    await k.finished(who, '10.00', { made_at: iso(10 * 60_000) });
    expect(await k.agreed(who)).toBe(20);
    await k.rate('1');
    expect(await rates().then((all) => all.map((one) => Number(one['each'])).slice(-2))).toEqual([2, 1]);
  });

  it('goods given back take their points, and shipping takes none', async () => {
    const who = await k.joins();
    const one = await k.finished(who, '44.00');
    ok(await k.w.save('counter_refunds', { order_id: one['id'], amount: '7.00', goods: '0', goods_cost: '44.00' }));
    expect(await k.agreed(who)).toBe(44);
    ok(await k.w.save('counter_refunds', { order_id: one['id'], amount: '22.00', goods: '22.00', goods_cost: '44.00' }));
    expect(await k.agreed(who)).toBe(22);
    ok(await k.w.save('counter_refunds', { order_id: one['id'], amount: '22.00', goods: '22.00', goods_cost: '44.00' }));
    expect(await k.agreed(who)).toBe(0);
  });

  const leaves = async (of: Row): Promise<Row> => (ok(await k.act({ kind: 'leave', member_id: of['id'] })), k.member(of));
  const owing = async (): Promise<Row> => {
    const who = await k.joins();
    const one = await k.finished(who, '60.00');
    ok(await k.swap(who, coffee));
    const [voucher] = await k.vouchers(who);
    ok(await k.signedIn(who, [String(voucher!['code'])]));
    ok(await k.back(one, '60.00'));
    expect(await k.agreed(who)).toBe(-50);
    return who;
  };

  it('whoever leaves owing starts with it again, by the address or by the mobile', async () => {
    for (const by of ['email', 'mobile'] as const) {
      const who = await owing();
      expect(await leaves(who)).toMatchObject({ state: 'left', email: who['email'], mobile: who['mobile'], name: null });
      expect(String((await k.member(who))['kept_until']).slice(0, 10)).toBe('2027-12-01');
      const count = (await k.w.rows('offers_points_members')).length;
      ok(await k.act({ kind: 'join', [by]: who[by], name: 'A guest' }));
      expect((await k.w.rows('offers_points_members')).length).toBe(count);
      expect(await k.member(who)).toMatchObject({ state: 'active', kept_until: null });
      expect(Number((await k.member(who))['ever'])).toBe(0);
      expect(await k.agreed(who)).toBe(-50);
      await k.finished(who, '70.00');
      expect(await k.agreed(who)).toBe(20);
    }
  });

  it('is told apart from a member for everybody else, and goes with an erasure at once', async () => {
    const who = await owing();
    await leaves(who);
    expect((await k.act({ kind: 'swap', email: who['email'], reward_id: coffee['id'], proof: who['email'] })).status).toBe(409);
    ok(await k.w.root.send('POST', '/api/v1/privacy/erase', { address: who['email'], confirm: who['email'] }));
    expect(await k.saying(who['email'])).toEqual([]);
    expect(await k.member(who)).toMatchObject({ email: null, mobile: null });
  });

  it('the member reads the reason typed for them, and staff see it was theirs', async () => {
    const email = 'reader@day-guests.dev';
    await k.w.make('counter_customers', { name: 'Reader', email });
    const page = await k.w.visitor(email);
    ok(await page.asks({ kind: 'join', client_key: randomUUID() }));
    const who = (await k.w.rows('offers_points_members')).find((row) => row['email'] === email)!;
    ok(await k.w.save('offers_points_adjustments', { member_id: who['id'], points: 5, reason: 'Sorry for the wait' }));
    await k.finished(who, '1.00');
    const seen = ok(await page.reads('offers_points_entries_verified')).data as unknown as Row[];
    expect(seen.map((row) => [row['kind'], row['said']]).sort()).toEqual([['adjust', 'Sorry for the wait'], ['earn', null]]);
    expect((await entries(who)).find((row) => row['kind'] === 'adjust')).toMatchObject({ reason: 'Sorry for the wait' });
  });

  it('every row of a card says how it stands in the books', async () => {
    const card = await k.w.make('offers_gift_cards', { kind: 'card' });
    const does = async (action: string, sum: string, paid_by: string | null = null) => ok(await k.w.save('offers_card_actions', { card_id: card['id'], action, amount: sum, reason: 'At the counter', paid_by }));
    await does('issue', '50.00', 'cash');
    await does('top_up', '10.00', 'card');
    await does('top_up', '15.00', 'other');
    await does('adjust', '-1.00');
    const [order] = [ok(await k.order(null, '20.00')).data];
    ok(await k.w.save('counter_payments', { order_id: order['id'], card_id: card['id'], ask: '20.00' }));
    await k.w.set('offers_gift_cards', card['id'], { status: 'void', void_reason: 'Lost' });
    const rows = (await k.w.rows('offers_card_ledger')).filter((row) => String(row['card_id']) === String(card['id'])).sort((a, b) => Number(a['id']) - Number(b['id']));
    expect(rows.map((row) => row['books_way'])).toEqual(['cash', 'card', 'other', 'corrected', 'app', 'ended']);
  });

  it('is known for sixty days after a swap, and for no day without one; then the address and the mobile go', async () => {
    const [plain, swapped, owes] = [await k.joins(), await k.joins(), await owing()];
    await k.finished(plain, '60.00');
    expect(await leaves(plain)).toMatchObject({ email: null, mobile: null, kept_until: null });
    const one = await k.finished(swapped, '60.00');
    ok(await k.swap(swapped, coffee));
    const [voucher] = await k.vouchers(swapped);
    ok(await k.signedIn(swapped, [String(voucher!['code'])]));
    await leaves(swapped);
    expect(String((await k.member(swapped))['kept_until']).slice(0, 10)).toBe('2027-01-30');
    // Lost by leaving are ten of the sixty: only the fifty that bought something are owed.
    ok(await k.back(one, '60.00'));
    expect(await k.agreed(swapped)).toBe(-50);
    expect(String((await k.member(swapped))['kept_until']).slice(0, 10)).toBe('2027-12-01');
    await leaves(owes);
    await forward(367 * 24 * HOUR);
    for (const who of [swapped, owes]) {
      await until(async () => ((await k.member(who))['email'] === null ? true : undefined), 'the address gone', 120_000);
      // What they were sent and given is another matter: that goes by their asking.
      expect((await k.saying(who['email'], who['mobile'])).filter((row) => row.startsWith('offers_points_'))).toEqual([]);
      expect(await k.agreed(who)).toBe(0);
    }
  });
});
