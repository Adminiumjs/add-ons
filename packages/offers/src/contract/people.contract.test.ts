/** Points as the people of a shop have them: what each role may do, what a guest is told by mail, and what nobody gets for nothing. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, until, type Caller, type Reply, type Row, type World } from './harness.ts';
import { shopBundle } from './shop.ts';

const START = Date.UTC(2026, 11, 1, 9);

describe.skipIf(REPO === '').each(ENGINES)('the people of points on %s', (engine) => {
  let w: World;
  let [manager, desk, viewer] = [] as unknown as [Caller, Caller, Caller];
  let latte: Row;
  let coffee: Row;

  const members = async (caller: Caller = w.root): Promise<Row[]> => w.rows('offers_points_members', caller);
  const act = (values: Row, caller: Caller = desk): Promise<Reply<{ data: Row }>> => w.save('offers_points_actions', { app: 'counter', ...values }, undefined, caller);
  const joins = async (email: string, more: Row = {}): Promise<Row> => {
    ok(await act({ kind: 'join', email, name: 'Dana', language: 'en-US', ...more }));
    return (await members()).find((row) => row['email'] === email)!;
  };
  const balance = async (of: Row): Promise<number> => Number((await w.row('offers_points_members', of['id']))['balance']);
  const order = async (of: Row, price: string): Promise<Row> => {
    const made = ok(await w.save('counter_orders', { member_id: of['id'], note: '#7' }, { order_lines: [{ item_id: latte['id'], unit_price: price, qty: 1 }] })).data;
    for (const status of ['paid', 'done']) await w.set('counter_orders', made['id'], { status });
    return made;
  };
  const refused = (reply: Reply<unknown>): void => expect(reply.status, JSON.stringify(reply.body)).toBeGreaterThanOrEqual(400);
  const mail = (to: string, words: RegExp, what: string, within = 60_000) => until(async () => (await w.mails()).find((one) => one.to.some((address) => address.includes(to)) && words.test(`${one.subject}\n${one.text}`)), what, within);

  beforeAll(async () => {
    w = await openWorld({ engine, file: 2, now: START, app: shopBundle(true) });
    manager = await w.hire('Offers manager');
    desk = await w.hire('Offers desk');
    viewer = await w.hire('Offers viewer');
    latte = await w.make('counter_items', { name: 'Latte', price: '5.00' });
    // The manager sets it all up: the program, its reward and its level, with their own role and no other.
    const [settings] = await w.rows('offers_settings', manager);
    ok(await w.change('offers_settings', settings!['id'], { points_state: 'on', points_terms: 'Points are kept for 36 months. You can leave at any time.', points_terms_version: '2026-12-01', points_warn_days: 30 }, manager));
    coffee = ok(await w.save('offers_points_rewards', { name: 'Coffee', points: 50, worth: 'thing', what: 'item', source_table: 'counter:items', source_row: String(latte['id']), value: '5.00', app: 'counter' }, undefined, manager)).data;
    ok(await w.save('offers_points_levels', { name: 'Silver', from_points: 0 }, undefined, manager));
  });
  afterAll(async () => {
    const failed = await w?.why();
    await w?.close();
    expect(failed).toBe('[]');
  });

  it('the desk takes a guest in and sees a name and a number, never an address', async () => {
    const dana = await joins('dana@day-guests.dev', { mobile: '+4915550000001' });
    const seen = (await members(desk)).find((row) => row['id'] === dana['id'])!;
    expect(seen['name']).toBe('Dana');
    for (const kept of ['email', 'mobile', 'member_key']) expect(seen, kept).not.toHaveProperty(kept);
    expect((await members(viewer)).find((row) => row['id'] === dana['id'])).toMatchObject({ name: 'Dana' });
    expect((await members(manager)).find((row) => row['id'] === dana['id'])).toMatchObject({ name: 'Dana', email: 'dana@day-guests.dev', mobile: '+4915550000001' });
  });

  it('nobody but a manager gives points by hand, and nobody writes a balance', async () => {
    const one = await joins('one@day-guests.dev');
    const gift = { member_id: one['id'], points: 5000, reason: 'A friend' };
    for (const caller of [desk, viewer]) refused(await w.save('offers_points_adjustments', gift, undefined, caller));
    for (const caller of [manager, desk, viewer]) {
      refused(await w.change('offers_points_members', one['id'], { balance: 5000 }, caller));
      refused(await w.save('offers_points_entries', { member_id: one['id'], kind: 'earn', points: 5000, counts: 5000, source_table: '', source_row: '' }, undefined, caller));
    }
    refused(await act({ kind: 'join', email: 'x@day-guests.dev' }, viewer));
    refused(await act({ kind: 'merge', member_id: one['id'], other_id: 1 }));
    // A voucher made by the desk is nobody's from points, and hangs on no reward.
    refused(await w.save('offers_vouchers', { worth: 'amount', value: '5.00', public_name: '5.00 off', points_member_id: one['id'], points_spent: 0 }, undefined, desk));
    expect(await balance(one)).toBe(0);
    // By hand never below nothing.
    ok(await w.save('offers_points_adjustments', { ...gift, points: 40 }, undefined, manager));
    refused(await w.save('offers_points_adjustments', { ...gift, points: -41 }, undefined, manager));
    ok(await w.save('offers_points_adjustments', { ...gift, points: -40 }, undefined, manager));
    expect(await balance(one)).toBe(0);
  });

  it('a swap needs enough points, and a word that shows who is asking', async () => {
    const two = await joins('two@day-guests.dev');
    refused(await act({ kind: 'swap', member_id: two['id'], reward_id: coffee['id'], proof: 'two@day-guests.dev' }));
    await order(two, '60.00');
    refused(await act({ kind: 'swap', member_id: two['id'], reward_id: coffee['id'] }));
    refused(await act({ kind: 'swap', member_id: two['id'], reward_id: coffee['id'], proof: 'somebody@day-guests.dev' }));
    ok(await act({ kind: 'swap', member_id: two['id'], reward_id: coffee['id'], proof: 'two@day-guests.dev' }));
    expect(await balance(two)).toBe(10);
    // The same press twice is one act.
    await w.save('offers_points_adjustments', { member_id: two['id'], points: 90, reason: 'Two more' }, undefined, manager);
    const press = { kind: 'swap', member_id: two['id'], reward_id: coffee['id'], proof: 'two@day-guests.dev', client_key: 'one-press' };
    ok(await act(press));
    refused(await act(press));
    expect(await balance(two)).toBe(50);
  });

  it('a voided ticket takes its points, and the reward they bought cannot be used until they are there again', async () => {
    const three = await joins('three@day-guests.dev');
    const made = await order(three, '55.00');
    ok(await act({ kind: 'swap', member_id: three['id'], reward_id: coffee['id'], proof: 'three@day-guests.dev' }));
    const reward = async (): Promise<Row> => (await w.rows('offers_vouchers')).find((row) => row['points_member_id'] === three['id'])!;
    const code = String((await reward())['code']);
    const customer = await w.make('counter_customers', { name: 'T', email: 'three@day-guests.dev' });
    const used = () => w.save('counter_orders', { customer_id: customer['id'], proved: true, note: '#8' }, { order_lines: [{ item_id: latte['id'], unit_price: '5.00', qty: 1 }], order_codes: [{ typed: code }] });
    await w.set('counter_orders', made['id'], { status: 'paid' });
    expect([await balance(three), (await reward())['status'], Boolean((await reward())['points_below'])]).toEqual([-50, 'issued', true]);
    const taken = await used();
    expect([taken.status === 201, JSON.stringify(taken.body)]).toEqual([false, expect.stringContaining('inactive')]);
    // By hand at the desk no more than at the till.
    refused(await w.save('offers_voucher_actions', { voucher_id: (await reward())['id'], action: 'use', note: 'Coffee' }));
    await w.set('counter_orders', made['id'], { status: 'done' });
    expect([await balance(three), Boolean((await reward())['points_below'])]).toEqual([5, false]);
    await w.set('counter_orders', made['id'], { status: 'paid' });
    await w.set('counter_orders', made['id'], { status: 'cancelled' });
    refused(await used());
    // Leaving with it is no way out either.
    ok(await act({ kind: 'leave', member_id: three['id'] }));
    expect([await balance(three), (await reward())['status']]).toEqual([0, 'voided']);
  });

  it('tells a guest by mail: welcome with the terms, a reward used, and nothing to who has no address', async () => {
    const four = await joins('four@day-guests.dev', { language: 'de-DE' });
    const welcome = await mail('four@day-guests.dev', /36 months/, 'the welcome');
    expect(welcome.text).toContain('You can leave at any time.');
    expect(`${welcome.subject} ${welcome.text}`).toMatch(/Punkte|Willkommen/);
    await order(four, '70.00');
    ok(await act({ kind: 'swap', member_id: four['id'], reward_id: coffee['id'], proof: 'four@day-guests.dev' }));
    const used = await mail('four@day-guests.dev', /50/, 'the word of a swap');
    // A mail about a voucher from points shows no code: whoever reads it over a shoulder spends nothing.
    const [voucher] = (await w.rows('offers_vouchers')).filter((row) => row['points_member_id'] === four['id']);
    expect(used.html.replace(/[\s-]/g, '')).not.toContain(String(voucher!['code']));
    ok(await act({ kind: 'join', mobile: '+4915550000009', name: 'Luis' }));
    // An address told later is welcomed then, once.
    ok(await act({ kind: 'join', mobile: '+4915550000009', email: 'luis@day-guests.dev' }));
    await mail('luis@day-guests.dev', /36 months/, 'the later welcome');
    expect((await members()).filter((row) => row['mobile'] === '+4915550000009')).toHaveLength(1);
    expect((await w.mails()).filter((one) => one.to.some((to) => to.includes('luis@')))).toHaveLength(1);
  });

  it('a cashier of the app’s own serves members with the app’s own rows, and writes nothing of Offers', async () => {
    const cashier = await w.hire('Cashier');
    const asks = (values: Row): Promise<Reply<{ data: Row }>> => w.save('counter_asks', values, undefined, cashier);
    ok(await asks({ kind: 'join', email: 'eight@day-guests.dev', name: 'Mina', by: 'Kim' }));
    const eight = (await members()).find((row) => row['email'] === 'eight@day-guests.dev')!;
    const seen = (await members(cashier)).find((row) => row['id'] === eight['id'])!;
    expect([seen['name'], Object.keys(seen).includes('email')]).toEqual(['Mina', false]);
    // Asked twice, a member once.
    ok(await asks({ kind: 'join', email: 'eight@day-guests.dev' }));
    expect((await members()).filter((row) => row['email'] === 'eight@day-guests.dev')).toHaveLength(1);
    refused(await asks({ kind: 'swap', member_id: eight['id'], reward_id: coffee['id'], proof: 'eight@day-guests.dev' }));
    await order(eight, '60.00');
    refused(await asks({ kind: 'swap', member_id: eight['id'], reward_id: coffee['id'], proof: 'somebody@day-guests.dev' }));
    ok(await asks({ kind: 'swap', member_id: eight['id'], reward_id: coffee['id'], proof: 'eight@day-guests.dev' }));
    const mine = async (): Promise<Row> => (await w.rows('offers_vouchers')).find((row) => row['points_member_id'] === eight['id'])!;
    expect([await balance(eight), (await mine())['status']]).toEqual([10, 'issued']);
    ok(await asks({ kind: 'undo', member_id: eight['id'], voucher_id: (await mine())['id'] }));
    expect([await balance(eight), (await mine())['status']]).toEqual([60, 'voided']);
    refused(await act({ kind: 'swap', member_id: eight['id'], reward_id: coffee['id'] }, cashier));
    refused(await w.change('offers_points_members', eight['id'], { balance: 1000 }, cashier));
    ok(await asks({ kind: 'leave', member_id: eight['id'] }));
    expect(await balance(eight)).toBe(0);
  });

  it('an ending program earns nothing and takes nobody in, and what is there can still be swapped', async () => {
    const five = await joins('five@day-guests.dev');
    await order(five, '60.00');
    const [settings] = await w.rows('offers_settings', manager);
    ok(await w.change('offers_settings', settings!['id'], { points_state: 'ending' }, manager));
    await order(five, '100.00');
    expect(await balance(five)).toBe(60);
    refused(await act({ kind: 'join', email: 'late@day-guests.dev' }));
    ok(await act({ kind: 'swap', member_id: five['id'], reward_id: coffee['id'], proof: 'five@day-guests.dev' }));
    expect(await balance(five)).toBe(10);
    ok(await w.change('offers_settings', settings!['id'], { points_state: 'on' }, manager));
  });

  it('writes a month before points end, to who still has them, and not to who left', async () => {
    const [six, seven] = [await joins('six@day-guests.dev'), await joins('seven@day-guests.dev')];
    await order(six, '64.00');
    await order(seven, '65.00');
    ok(await act({ kind: 'leave', member_id: seven['id'] }));
    // The end is December 31, 2029; the word goes thirty days before.
    await w.clock(Date.UTC(2029, 10, 30, 12));
    await new Promise((resolve) => setTimeout(resolve, 4000));
    expect((await w.mails()).filter((one) => /64/.test(one.subject))).toEqual([]);
    await w.clock(Date.UTC(2029, 11, 2, 12));
    const ending = await mail('six@day-guests.dev', /64/, 'the word before the end', 120_000);
    expect(ending.subject).toContain('64');
    expect((await w.mails()).filter((one) => /65/.test(one.subject))).toEqual([]);
    expect((await members()).find((row) => row['id'] === seven['id'])).toMatchObject({ state: 'left', name: null, email: null });
  });
});
