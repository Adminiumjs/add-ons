/** Figures at their edges: a currency without cents, and sums no till should ever fail on. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, REPO, type Row } from './harness.ts';
import { shopBundle } from './shop.ts';
import { openTill, type Till } from './till.ts';

describe.skipIf(REPO === '').each(ENGINES)('a currency without cents on %s', (engine) => {
  let k: Till;
  beforeAll(async () => {
    k = await openTill(engine, 5, shopBundle(true, '1.0.0', (table) => (table('orders').adjust.order.currency = { value: 'JPY' })));
    ok(await k.w.root.send('PATCH', `/api/v1/connections/${k.w.connection}`, { currency: 'JPY' }));
  });
  afterAll(async () => k?.w.close());

  it('a thing that is not given alone asks for something else paid for', async () => {
    const coffee = await k.reward('Coffee', 50, { worth: 'thing', what: 'item', source_table: 'counter:items', source_row: String(k.latte['id']), value: '500', not_alone: true });
    const who = await k.joins();
    await k.finished(who, '500');
    ok(await k.swap(who, coffee));
    const code = String((await k.vouchers(who))[0]!['code']);
    const alone = await k.signedIn(who, [code], '500');
    expect([alone.status === 201, k.said(alone)]).toEqual([false, expect.stringContaining('needs-minimum')]);
    const cake = await k.w.make('counter_items', { name: 'Cake', price: '300' });
    const customer = await k.w.make('counter_customers', { name: 'Ann', email: who['email'] });
    const both = ok(await k.w.save('counter_orders', { customer_id: customer['id'], proved: true }, { order_lines: [{ item_id: k.latte['id'], unit_price: '500', qty: 1 }, { item_id: cake['id'], unit_price: '300', qty: 1 }], order_codes: [{ typed: code }] })).data;
    expect(Number((await k.w.row('counter_orders', both['id']))['total'])).toBe(300);
  });
});

describe.skipIf(REPO === '').each(ENGINES)('large figures on %s', (engine) => {
  let k: Till;
  beforeAll(async () => {
    k = await openTill(engine, 6, shopBundle(true));
  });
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });
  const most = 2_000_000_000;
  const finish = async (who: Row, price: string): Promise<Row> => {
    const made = await k.paid(who, price);
    const reply = await k.w.change('counter_orders', made['id'], { status: 'done' });
    expect(reply.status, k.said(reply)).toBe(200);
    return made;
  };

  it('every sale is finished, and the points stop at the most a member may have', async () => {
    const who = await k.joins();
    const orders: Row[] = [];
    for (let n = 0; n < 3; n += 1) orders.push(await finish(who, '900000000.00'));
    expect(await k.agreed(who)).toBe(most);
    // The refund of the one that was cut takes what it gave, not what it would have given.
    ok(await k.back(orders[2]!, '900000000.00'));
    expect(await k.agreed(who)).toBe(1_800_000_000);
  });

  it('the same with a hundred points for each 1', async () => {
    await k.set({ points_each: '100' });
    const who = await k.joins();
    for (const price of ['10000000.00', '9900000.00', '5000.00', '5000000.00', '12.00']) await finish(who, price);
    await k.set({ points_each: '1' });
    expect(await k.agreed(who)).toBe(most);
  });

  it('by hand and by joining, more than that is refused in so many words', async () => {
    const [one, two] = [await k.joins(), await k.joins()];
    await finish(one, '999999999.00');
    await finish(one, '1000000000.00');
    await finish(two, '600000000.00');
    const given = await k.w.save('offers_points_adjustments', { member_id: one['id'], points: 1_000_000, reason: 'Too much' });
    const joined = await k.merge(one, two);
    for (const reply of [given, joined]) expect([reply.status, k.said(reply)]).toEqual([409, expect.stringContaining('over-limit')]);
    expect([await k.agreed(one), await k.agreed(two)]).toEqual([1_999_999_999, 600_000_000]);
  });
});
