/** Points and the calendar, and refunds that meet: a month ends once, and nobody owes for points that ended unused. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { ENGINES, ok, REPO, until, type Row } from './harness.ts';
import { shopBundle } from './shop.ts';
import { openTill, type Till } from './till.ts';

const app = shopBundle(true, '1.0.0', (table) => {
  table('orders').columns.push({ ref: 'sold_on', type: 'date', nullable: true });
  table('orders').postings.find((one: Row) => one['id'] === 'points').map.on = 'sold_on';
});
const day = (value: unknown): string => String(value).slice(0, 10);

describe.skipIf(REPO === '').each(ENGINES)('points and the calendar on %s', (engine) => {
  let k: Till;
  let coffee: Row;
  beforeAll(async () => {
    k = await openTill(engine, 3, app, true);
    coffee = await k.reward('Coffee', 50);
  });
  beforeEach(async () => void (await k.set({ points_months: 36 })));
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });
  const ended = (of: Row, what: string) => until(async () => ((await k.balance(of)) === 0 ? true : undefined), what, 120_000);

  it('two part refunds of one order at two tills take their parts once', async () => {
    for (let round = 0; round < 4; round += 1) {
      const who = await k.joins();
      const made = await k.finished(who, '100.00');
      for (const reply of await Promise.all([k.back(made, '30.00'), k.back(made, '30.00', k.w.second)])) ok(reply);
      expect(await k.agreed(who)).toBe(40);
    }
  });

  it('a finish undone and a refund at once leave what is kept', async () => {
    for (let round = 0; round < 4; round += 1) {
      const who = await k.joins();
      const made = await k.finished(who, '100.00');
      const both = await Promise.all([k.back(made, '30.00'), k.w.change('counter_orders', made['id'], { status: 'paid' }, k.w.second)]);
      expect(both.map((reply) => reply.status), both.map(k.said).join('\n')).toEqual([201, 200]);
      expect(await k.agreed(who)).toBe(0);
      await k.w.set('counter_orders', made['id'], { status: 'done' });
      expect(await k.agreed(who)).toBe(70);
    }
  });

  it('a refund and leaving at once leave no reward nobody paid for', async () => {
    for (let round = 0; round < 4; round += 1) {
      const who = await k.joins();
      const made = await k.finished(who, '60.00');
      ok(await k.swap(who, coffee));
      const both = await Promise.all([k.back(made, '60.00'), k.act({ kind: 'leave', member_id: who['id'] }, k.w.second)]);
      expect(both.map((reply) => reply.status), both.map(k.said).join('\n')).toEqual([201, 201]);
      expect((await k.vouchers(who)).map((one) => one['status'])).toEqual(['voided']);
    }
  });

  it('what went back while points were off is not earned on when the order is finished after', async () => {
    const who = await k.joins();
    const made = await k.paid(who, '100.00');
    await k.set({ points_state: 'off' });
    ok(await k.back(made, '90.00'));
    await k.set({ points_state: 'on' });
    await k.w.set('counter_orders', made['id'], { status: 'done' });
    expect(await k.agreed(who)).toBe(10);
  });

  it('a refund that was never sent gives the points back once', async () => {
    const who = await k.joins();
    const made = await k.finished(who, '60.00');
    ok(await k.swap(who, coffee));
    const back = ok(await k.back(made, '60.00')).data;
    expect(await k.agreed(who)).toBe(0);
    await k.w.set('counter_refunds', back['id'], { state: 'not-sent' });
    expect(await k.agreed(who)).toBe(60);
  });

  it('points out of sixty small months are swapped at once, and back', async () => {
    await k.set({ points_months: 0 });
    const cake = await k.reward('Cake', 1200);
    const who = await k.joins();
    for (let month = 0; month < 60; month += 1) await k.finished(who, '20.00', { sold_on: new Date(Date.UTC(2021, 11 + month, 5)).toISOString().slice(0, 10) });
    expect([await k.balance(who), (await k.lots(who)).length]).toEqual([1200, 60]);
    ok(await k.swap(who, cake));
    expect(await k.agreed(who)).toBe(0);
    ok(await k.undo(who, (await k.vouchers(who))[0]!));
    expect(await k.agreed(who)).toBe(1200);
  });

  // The clock only goes forward: from here on it is 2030.
  it('points of an undone reward end again, and once', async () => {
    const who = await k.joins();
    await k.finished(who, '60.00');
    await k.w.clock(Date.UTC(2029, 11, 20, 12));
    ok(await k.swap(who, coffee));
    await k.w.clock(Date.UTC(2030, 0, 1, 12));
    await ended(who, 'the end of the month');
    await k.w.clock(Date.UTC(2030, 0, 5, 12));
    ok(await k.undo(who, (await k.vouchers(who))[0]!));
    const again = (await k.lots(who)).find((lot) => lot['state'] === 'open')!;
    // Thirty days to use them, in a month of their own: the one that ended stays ended.
    expect([await k.agreed(who), day(again['ends_on']), (await k.lots(who)).length]).toEqual([50, '2030-02-04', 2]);
    await k.w.clock(Date.UTC(2030, 1, 6, 12));
    await ended(who, 'the second end');
    expect((await k.lots(who)).every((lot) => lot['state'] === 'ended')).toBe(true);
    expect((await k.swap(who, coffee)).status).toBe(409);
    expect(await k.agreed(who)).toBe(0);
  });

  it('a refund takes no points that ended unused, and does take the used ones', async () => {
    const [saver, spender] = [await k.joins(), await k.joins()];
    const orders = [await k.finished(saver, '60.00', { sold_on: '2027-02-10' }), await k.finished(spender, '60.00', { sold_on: '2027-02-10' })];
    ok(await k.swap(spender, coffee));
    const [voucher] = await k.vouchers(spender);
    ok(await k.signedIn(spender, [String(voucher!['code'])]));
    await k.w.clock(Date.UTC(2030, 2, 2, 12));
    await ended(saver, 'the end of the points');
    await ended(spender, 'the end of the rest');
    for (const made of orders) ok(await k.back(made, '60.00'));
    expect([await k.agreed(saver), await k.agreed(spender)]).toEqual([0, -50]);
  });
});
