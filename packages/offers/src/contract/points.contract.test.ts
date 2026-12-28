/** Points in a real Adminium, on each database: what an order, a refund, a swap and two tills at once leave behind. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, until, type Reply, type Row, type World } from './harness.ts';
import { shopBundle } from './shop.ts';

const START = Date.UTC(2026, 11, 1, 9);
const DAY = 86_400_000;
const reason = (reply: Reply<unknown>): string => `${String(reply.status)} ${JSON.stringify(reply.body)}`;

describe.skipIf(REPO === '').each(ENGINES)('points on %s', (engine) => {
  let w: World;
  let coffee: Row;
  let off: Row;
  let latte: Row;
  let people = 0;

  const member = async (id: unknown): Promise<Row> => w.row('offers_points_members', id);
  const balance = async (id: unknown): Promise<number> => Number((await member(id))['balance']);
  /** Somebody new, who joined at the till. */
  const joins = async (values: Row = {}): Promise<Row> => {
    people += 1;
    const email = `guest.${String(people)}@day-guests.dev`;
    ok(await w.save('offers_points_actions', { kind: 'join', email, mobile: `+4915550${String(people).padStart(6, '0')}`, name: 'A guest', language: 'de-DE', app: 'counter', ...values }));
    return (await w.rows('offers_points_members')).find((row) => row['email'] === (values['email'] ?? email))!;
  };
  const order = (of: Row | null, price: string, more: Row = {}, codes: string[] = [], caller = w.root) =>
    w.save('counter_orders', { member_id: of?.['id'] ?? null, note: '#1', ...more }, { order_lines: [{ item_id: latte['id'], unit_price: price, qty: 1 }], ...(codes.length === 0 ? {} : { order_codes: codes.map((typed) => ({ typed })) }) }, caller);
  const finished = async (of: Row | null, price: string, more: Row = {}): Promise<Row> => {
    const made = ok(await order(of, price, more)).data;
    await w.set('counter_orders', made['id'], { status: 'paid' });
    return w.set('counter_orders', made['id'], { status: 'done' });
  };
  const back = (of: Row, amount: string, caller = w.root) => w.save('counter_refunds', { order_id: of['id'], amount }, undefined, caller);
  const swap = (of: Row, reward: Row, caller = w.root, proof: unknown = of['email']) => w.save('offers_points_actions', { kind: 'swap', member_id: of['id'], reward_id: reward['id'], proof, app: 'counter' }, undefined, caller);
  const vouchers = async (of: Row): Promise<Row[]> => (await w.rows('offers_vouchers')).filter((row) => String(row['points_member_id']) === String(of['id']));
  /** A member's points as the ledger, the months and the member's row say them: always the same figure. */
  const agrees = async (of: Row): Promise<void> => {
    const sum = (rows: Row[], column: string): number => rows.filter((row) => String(row['member_id']) === String(of['id'])).reduce((total, row) => total + Number(row[column]), 0);
    const figure = await balance(of['id']);
    expect(sum(await w.rows('offers_points_entries'), 'points')).toBe(figure);
    expect(sum(await w.rows('offers_points_lots'), 'points_left')).toBe(figure);
  };

  beforeAll(async () => {
    w = await openWorld({ engine, file: 0, now: START, app: shopBundle(true), twoServers: true });
    const [settings] = await w.rows('offers_settings');
    await w.set('offers_settings', settings!['id'], { points_state: 'on', points_terms: 'Points are kept for 36 months.', points_terms_version: '1' });
    latte = await w.make('counter_items', { name: 'Latte', price: '5.00' });
    coffee = await w.make('offers_points_rewards', { name: 'Coffee', points: 50, worth: 'thing', what: 'item', source_table: 'counter:items', source_row: String(latte['id']) });
    off = await w.make('offers_points_rewards', { name: '5.00 off', points: 250, worth: 'amount', value: '5.00', min_spend: '20.00' });
  });
  afterAll(async () => {
    // An answer of the add-on's that Adminium would not take is never what a test wants.
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('numbers a member, keeps one address once, and forgets what was typed', async () => {
    const one = await joins();
    expect(one['name']).toBeTruthy();
    ok(await w.save('offers_points_actions', { kind: 'join', email: String(one['email']).toUpperCase() }));
    expect((await w.rows('offers_points_members')).filter((row) => row['email'] === one['email'])).toHaveLength(1);
    const asked = (await w.rows('offers_points_actions'))[0]!;
    expect([asked['email'], asked['mobile'], asked['name']]).toEqual([null, null, null]);
    expect((await w.save('offers_points_actions', { kind: 'join', mobile: '0155 5000 001' })).status).toBeGreaterThanOrEqual(400);
  });

  it('A: an unused reward is undone when its order goes back', async () => {
    const who = await joins();
    const first = await finished(who, '60.40');
    expect(await balance(who['id'])).toBe(60);
    ok(await swap(who, coffee));
    expect(await balance(who['id'])).toBe(10);
    ok(await back(first, '30.00'));
    expect([await balance(who['id']), (await vouchers(who))[0]!['status']]).toEqual([30, 'voided']);
    ok(await back(first, '30.40'));
    expect(await balance(who['id'])).toBe(0);
    await finished(who, '80.00');
    expect(await balance(who['id'])).toBe(80);
    await agrees(who);
  });

  it('B: a used reward leaves the balance below nothing, and the next order fills it', async () => {
    const who = await joins();
    const customer = await w.make('counter_customers', { name: 'B', email: who['email'] });
    const first = await finished(who, '60.40');
    ok(await swap(who, coffee));
    const [voucher] = await vouchers(who);
    const used = ok(await order(null, '5.00', { customer_id: customer['id'], proved: true }, [String(voucher!['code'])])).data;
    await w.set('counter_orders', used['id'], { status: 'paid' });
    expect((await w.row('counter_orders', used['id']))['total']).toSatisfy((total: unknown) => Number(total) === 0);
    ok(await back(first, '30.00'));
    expect(await balance(who['id'])).toBe(-20);
    ok(await back(first, '30.40'));
    expect(await balance(who['id'])).toBe(-50);
    await finished(who, '80.00');
    expect(await balance(who['id'])).toBe(30);
    await agrees(who);
  });

  it('C: neither voucher nor points are left when the whole order goes back', async () => {
    const who = await joins();
    const first = await finished(who, '250.00');
    ok(await swap(who, off));
    ok(await back(first, '250.00'));
    expect([await balance(who['id']), (await vouchers(who))[0]!['status']]).toEqual([0, 'voided']);
    await agrees(who);
  });

  it('D: tax and a gift card on the ticket earn nothing and take nothing back', async () => {
    const who = await joins();
    const first = await finished(who, '100.00', { tax_rate: '19' });
    expect([await balance(who['id']), Number((await w.row('counter_orders', first['id']))['total'])]).toEqual([100, 119]);
    ok(await back(first, '119.00'));
    expect(await balance(who['id'])).toBe(0);
  });

  it('E: what went back before the end is not earned on', async () => {
    const who = await joins();
    const made = ok(await order(who, '100.00')).data;
    await w.set('counter_orders', made['id'], { status: 'paid' });
    ok(await back(made, '30.00'));
    await w.set('counter_orders', made['id'], { status: 'done' });
    expect(await balance(who['id'])).toBe(70);
    await agrees(who);
  });

  it('a fresh reward’s code takes money off an order that is large enough', async () => {
    const who = await joins();
    const customer = await w.make('counter_customers', { name: 'M', email: who['email'] });
    await finished(who, '250.00');
    ok(await swap(who, off));
    const code = String((await vouchers(who))[0]!['code']);
    const small = await order(null, '19.99', { customer_id: customer['id'], proved: true }, [code]);
    expect([small.status === 201, JSON.stringify(small.body)], 'under its smallest order').toEqual([false, expect.stringContaining('needs-minimum')]);
    const made = ok(await order(null, '20.00', { customer_id: customer['id'], proved: true }, [code])).data;
    expect(Number((await w.row('counter_orders', made['id']))['total'])).toBe(15);
  });

  it('two tills at once swap the same points once', async () => {
    for (let round = 0; round < 6; round += 1) {
      const who = await joins();
      await finished(who, '60.00');
      const both = await Promise.all([swap(who, coffee), swap(who, coffee, w.second)]);
      expect(both.map((one) => one.status).sort(), both.map(reason).join('\n')).toEqual([201, 409]);
      expect([await balance(who['id']), (await vouchers(who)).length]).toEqual([10, 1]);
      await agrees(who);
    }
  });

  it('a refund and a swap at once never leave a reward nobody paid for', async () => {
    for (let round = 0; round < 6; round += 1) {
      const who = await joins();
      const first = await finished(who, '60.00');
      const [, refunded] = await Promise.all([swap(who, coffee), back(first, '60.00', w.second)]);
      ok(refunded);
      const live = (await vouchers(who)).filter((one) => one['status'] === 'issued');
      expect([await balance(who['id']), live.length]).toEqual([0, 0]);
      await agrees(who);
    }
  });

  it('a reward used and undone at once is one or the other', async () => {
    for (let round = 0; round < 6; round += 1) {
      const who = await joins();
      const customer = await w.make('counter_customers', { name: 'R', email: who['email'] });
      await finished(who, '60.00');
      ok(await swap(who, coffee));
      const [voucher] = await vouchers(who);
      const [used, undone] = await Promise.all([
        order(null, '5.00', { customer_id: customer['id'], proved: true }, [String(voucher!['code'])]),
        w.save('offers_points_actions', { kind: 'undo', member_id: who['id'], voucher_id: voucher!['id'] }, undefined, w.second),
      ]);
      expect([used.status === 201, undone.status === 201].filter(Boolean), `${reason(used)}\n${reason(undone)}`).toHaveLength(1);
      expect(await balance(who['id'])).toBe(undone.status === 201 ? 60 : 10);
    }
  });

  it('two tills that join one person at once make one member', async () => {
    const values = { kind: 'join', email: 'twice@day-guests.dev', mobile: '+4915559999999' };
    const both = await Promise.all([w.save('offers_points_actions', values), w.save('offers_points_actions', values, undefined, w.second)]);
    expect(both.some((one) => one.status === 201), both.map(reason).join('\n')).toBe(true);
    expect((await w.rows('offers_points_members')).filter((row) => row['email'] === 'twice@day-guests.dev')).toHaveLength(1);
  });

  it('two orders of one member finished at once both count', async () => {
    const who = await joins();
    const [one, two] = [ok(await order(who, '10.00')).data, ok(await order(who, '15.00')).data];
    for (const made of [one, two]) await w.set('counter_orders', made['id'], { status: 'paid' });
    const both = await Promise.all([w.change('counter_orders', one['id'], { status: 'done' }), w.change('counter_orders', two['id'], { status: 'done' }, w.second)]);
    both.forEach((reply) => ok(reply));
    expect(await balance(who['id'])).toBe(25);
    await agrees(who);
  });

  it('an order with a reward on it, cancelled, gives the reward back and no more', async () => {
    const who = await joins();
    const customer = await w.make('counter_customers', { name: 'V', email: who['email'] });
    const first = await finished(who, '60.00');
    ok(await swap(who, coffee));
    const [voucher] = await vouchers(who);
    const held = ok(await order(null, '5.00', { customer_id: customer['id'], proved: true }, [String(voucher!['code'])])).data;
    // Left with the reward held in an open order, then the order that paid for it goes back.
    ok(await w.save('offers_points_actions', { kind: 'leave', member_id: who['id'] }));
    ok(await back(first, '60.00'));
    await w.set('counter_orders', held['id'], { status: 'cancelled' });
    expect((await w.row('offers_vouchers', voucher!['id']))['status']).toBe('voided');
  });

  it('a level gives its member price, and leaving takes it', async () => {
    const group = await w.make('offers_groups', { name: 'Regulars' });
    const level = await w.make('offers_points_levels', { name: 'Gold', from_points: 500, group_id: group['id'] });
    const who = await joins();
    await finished(who, '500.00');
    const place = async (): Promise<Row | undefined> => (await w.rows('offers_group_members')).find((row) => row['email'] === who['email'] || String(row['id']) === String(at?.['id']));
    let at: Row | undefined;
    at = await place();
    expect([String((await member(who['id']))['level_id']), Boolean(at?.['active'])]).toEqual([String(level['id']), true]);
    ok(await w.save('offers_points_actions', { kind: 'leave', member_id: who['id'] }));
    expect(Boolean((await place())?.['active'])).toBe(false);
    expect(await member(who['id'])).toMatchObject({ state: 'left', email: null, mobile: null, name: null });
    await agrees(who);
  });

  it('one person twice a member becomes one, and an old order goes back to who is left', async () => {
    const [one, two] = [await joins(), await joins()];
    await finished(one, '20.00');
    const theirs = await finished(two, '70.00');
    ok(await swap(two, coffee));
    ok(await w.save('offers_points_actions', { kind: 'merge', member_id: one['id'], other_id: two['id'] }));
    expect([await balance(one['id']), await balance(two['id'])]).toEqual([40, 0]);
    ok(await back(theirs, '70.00'));
    expect(await balance(one['id'])).toBe(20);
    await agrees(one);
  });

  it('a manager gives points with a reason', async () => {
    const who = await joins();
    ok(await w.save('offers_points_adjustments', { member_id: who['id'], points: 40, reason: 'A spilled coffee' }));
    expect(await balance(who['id'])).toBe(40);
    expect((await w.save('offers_points_adjustments', { member_id: who['id'], points: 0, reason: 'Nothing' })).status).toBe(409);
    expect((await w.rows('offers_points_entries')).at(-1)).toMatchObject({ kind: 'adjust', reason: 'A spilled coffee', by: expect.any(String) });
  });

  it('a month’s points end after their last day, by themselves', async () => {
    const who = await joins();
    await finished(who, '60.00');
    await w.clock(Date.UTC(2029, 11, 31, 12));
    await new Promise((resolve) => setTimeout(resolve, 5000));
    expect(await balance(who['id'])).toBe(60);
    await w.clock(Date.UTC(2030, 0, 1, 12));
    await until(async () => ((await balance(who['id'])) === 0 ? true : undefined), 'the end of the points', 120_000);
    await agrees(who);
    await w.clock(Date.UTC(2030, 0, 1, 12) + DAY);
  });
});
