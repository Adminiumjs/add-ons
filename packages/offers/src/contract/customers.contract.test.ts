/** What a member does for themselves on an app's own page, signed in by a mailed link: with Adminium 0.4.17. */
import { randomUUID } from 'node:crypto';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, REPO, SAYS, type Row, type Visitor } from './harness.ts';
import { shopBundle } from './shop.ts';
import { openTill, type Till } from './till.ts';

describe.skipIf(REPO === '' || !SAYS.customers).each(ENGINES)('a member on their own page on %s', (engine) => {
  let k: Till;
  let coffee: Row;
  let nobody: Visitor;
  let count = 0;
  beforeAll(async () => {
    k = await openTill(engine, 8, shopBundle(true, '1.0.0', undefined, true), false, true);
    coffee = await k.reward('Coffee', 50);
    await k.reward('Gone', 5, { active: false });
    nobody = await k.w.visitor();
  });
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });
  /** Somebody with an account at the counter, signed in to it. */
  const comes = async (): Promise<{ email: string; page: Visitor }> => {
    count += 1;
    const email = `page.${String(count)}@day-guests.dev`;
    await k.w.make('counter_customers', { name: 'Ann', email });
    return { email, page: await k.w.visitor(email) };
  };
  const press = (values: Row): Row => ({ client_key: randomUUID(), ...values });
  const byEmail = async (email: string): Promise<Row> => (await k.w.rows('offers_points_members')).find((row) => row['email'] === email)!;
  const joined = async (): Promise<{ email: string; page: Visitor; row: Row }> => {
    const one = await comes();
    ok(await one.page.asks(press({ kind: 'join', name: 'Ann', language: 'en-US' })));
    return { ...one, row: await byEmail(one.email) };
  };

  it('joins, for the address they proved and through the app they came by, and for nobody else', async () => {
    const { email, row, page } = await joined();
    expect(row).toMatchObject({ email, name: 'Ann', joined_in: 'counter', joined_by: 'customer', state: 'active' });
    for (const more of [{ email: 'other@day-guests.dev' }, { member_id: 1 }, { proof: '123' }, { app: 'x' }, { kind: 'merge' }]) expect((await page.asks(press({ kind: 'join', ...more }))).status, JSON.stringify(more)).toBe(400);
    expect((await page.asks({ kind: 'join' })).status).toBe(400);
    expect((await nobody.asks(press({ kind: 'join' }))).status).toBe(404);
    // What was typed is not kept beside it.
    expect((await k.w.rows('offers_points_actions')).filter((one) => one['email'] !== null || one['name'] !== null)).toEqual([]);
  });

  it('reads their own balance, months and entries, and no other’s', async () => {
    const [one, two] = [await joined(), await joined()];
    await k.finished(one.row, '60.00');
    await k.finished(two.row, '7.00');
    for (const [who, points] of [[one, 60], [two, 7]] as const) {
      const [members, lots, entries] = [ok(await who.page.reads('offers_points_members_verified')).data, ok(await who.page.reads('offers_points_lots_verified')).data, ok(await who.page.reads('offers_points_entries_verified')).data];
      expect([members.map((row) => Number(row['balance'])), lots.map((row) => Number(row['points_left'])), entries.map((row) => Number(row['points']))]).toEqual([[points], [points], [points]]);
    }
    for (const table of ['members', 'lots', 'entries']) expect((await nobody.reads(`offers_points_${table}_verified`)).status, table).toBeGreaterThanOrEqual(400);
    // The rewards on offer are anybody's to read, one that is not offered nobody's.
    expect(ok(await nobody.reads('offers_points_rewards')).data.map((row) => row['name'])).toEqual(['Coffee']);
  });

  it('how points work is anybody’s to read while there are points, and only the settings a page needs', async () => {
    const said = async (): Promise<Row[]> => ok(await nobody.reads('offers_settings')).data;
    const [kept] = await k.w.rows('offers_settings');
    const [rules, ...more] = await said();
    expect(more).toEqual([]);
    expect(Object.keys(rules!).sort()).toEqual(['from_name', 'id', 'points_by', 'points_each', 'points_from', 'points_months', 'points_state', 'points_terms', 'points_terms_version', 'points_warn_days']);
    expect(rules).toMatchObject({ points_state: 'on', points_by: 'money', points_terms: 'Points are kept for 36 months.', points_terms_version: '1' });
    expect([Number(rules!['points_each']), Number(rules!['points_from']), Number(rules!['points_months']), Number(rules!['points_warn_days'])]).toEqual([1, 0, 36, 30]);
    // Points that are ending are still said; points that are off are nobody's to know of.
    for (const [state, rows] of [['ending', 1], ['off', 0], ['on', 1]] as const) {
      await k.w.set('offers_settings', kept!['id'], { points_state: state });
      expect((await said()).map((row) => row['points_state']), state).toEqual(rows === 1 ? [state] : []);
    }
    // Read, and nothing else.
    expect((await nobody.send('PATCH', `/records/offers_settings/${String(kept!['id'])}`, { values: { points_each: 99 } })).status).toBeGreaterThanOrEqual(400);
    expect(Number((await k.w.row('offers_settings', kept!['id']))['points_each'])).toBe(1);
  });

  it('swaps with no proof but their sign-in, once however often the press arrives, and undoes only their own', async () => {
    const [one, two] = [await joined(), await joined()];
    const early = await one.page.asks(press({ kind: 'swap', reward_id: coffee['id'] }));
    // A customer is told no more than that: a page compares the balance with the price itself.
    expect([early.status, early.code]).toEqual([409, 'PUBLIC_CARD_REFUSED']);
    await k.finished(one.row, '160.00');
    const same = press({ kind: 'swap', reward_id: coffee['id'] });
    const both = await Promise.all([one.page.asks(same), one.page.asks(same)]);
    expect(both.filter((reply) => reply.status === 201), JSON.stringify(both)).toHaveLength(1);
    // Sent again later it is refused, for the row kept no address to know its person by: it counts no second time.
    expect((await one.page.asks(same)).status).toBe(400);
    expect([await k.agreed(one.row), (await k.vouchers(one.row)).length]).toEqual([110, 1]);
    const [mine] = ok(await one.page.reads('offers_vouchers_verified')).data;
    expect(mine).toMatchObject({ public_name: 'Coffee', points_spent: 50 });
    expect(mine).not.toHaveProperty('code');
    // Neither a voucher of somebody else nor one that is not there, and no difference between the two.
    const [theirs, none] = [await two.page.asks(press({ kind: 'undo', voucher_id: mine!['id'] })), await two.page.asks(press({ kind: 'undo', voucher_id: 99_999 }))];
    expect([theirs.status, theirs.body]).toEqual([none.status, none.body]);
    expect(theirs.status).toBeGreaterThanOrEqual(400);
    ok(await one.page.asks(press({ kind: 'undo', voucher_id: mine!['id'] })));
    expect([await k.agreed(one.row), await k.agreed(two.row)]).toEqual([160, 0]);
    expect((await one.page.asks(press({ kind: 'undo', voucher_id: mine!['id'] }))).status).toBeGreaterThanOrEqual(400);
    expect(await k.agreed(one.row)).toBe(160);
  });

  it('two people with one key in hand each: neither is told of the other’s press', async () => {
    const [one, two] = [await joined(), await joined()];
    for (const who of [one, two]) await k.finished(who.row, '60.00');
    const same = press({ kind: 'swap', reward_id: coffee['id'] });
    ok(await one.page.asks(same));
    const other = await two.page.asks(same);
    expect([other.status >= 400, other.body.replayed]).toEqual([true, undefined]);
    expect([await k.agreed(one.row), await k.agreed(two.row)]).toEqual([10, 60]);
  });

  it('whoever was joined into another member goes on swapping by the address they prove', async () => {
    const [stays, goes] = [await joined(), await joined()];
    await k.finished(stays.row, '60.00');
    ok(await k.merge(stays.row, goes.row));
    ok(await goes.page.asks(press({ kind: 'swap', reward_id: coffee['id'] })));
    expect(await k.agreed(stays.row)).toBe(10);
    // The reward is good at the address that was proved.
    expect(ok(await goes.page.reads('offers_vouchers_verified')).data).toHaveLength(1);
    expect(ok(await stays.page.reads('offers_vouchers_verified')).data).toEqual([]);
  });

  it('leaves, and nothing of them stays', async () => {
    const { email, row, page } = await joined();
    await k.finished(row, '60.00');
    ok(await page.asks(press({ kind: 'leave' })));
    expect((await k.saying(email)).filter((one) => one.startsWith('offers_points'))).toEqual([]);
    expect(await k.agreed(row)).toBe(0);
    expect(ok(await page.reads('offers_points_members_verified')).data).toEqual([]);
    expect((await page.asks(press({ kind: 'swap', reward_id: coffee['id'] }))).status).toBeGreaterThanOrEqual(400);
  });

  it('acts so many times a day and no more', async () => {
    const { page, row } = await joined();
    let taken = 1;
    let last = 201;
    for (; taken < 30 && last === 201; taken += 1) last = (await page.asks(press({ kind: 'join' }))).status;
    expect([taken - 1, last >= 400]).toEqual([20, true]);
    expect(await k.agreed(row)).toBe(0);
  });
});

describe.skipIf(REPO === '' || !SAYS.unheld).each(ENGINES)('a reward of a member with no address on %s', (engine) => {
  let k: Till;
  let coffee: Row;
  beforeAll(async () => {
    k = await openTill(engine, 9, shopBundle(true));
    coffee = await k.reward('Coffee', 50);
  });
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });

  it('is used by staff who see it, once, and undone no more', async () => {
    const who = await k.joins({ email: null });
    await k.finished(who, '110.00');
    ok(await k.swap(who, coffee, k.w.root, String(who['mobile']).slice(-3)));
    ok(await k.swap(who, coffee, k.w.root, String(who['mobile']).slice(-3)));
    const [first, second] = await k.vouchers(who);
    expect([first!['holder_email'], first!['holder_key']]).toEqual([null, null]);
    const used = ok(await k.order(null, '20.00', {}, [`held:${String(first!['id'])}`])).data;
    expect(Number(used['total'])).toBe(15);
    // Held by that open order: neither used again nor swapped back.
    expect((await k.order(null, '20.00', {}, [`held:${String(first!['id'])}`])).status).not.toBe(201);
    expect((await k.undo(who, first!)).status).toBe(409);
    await k.w.set('counter_orders', used['id'], { status: 'paid' });
    expect((await k.w.row('offers_vouchers', first!['id']))['status']).toBe('used');
    ok(await k.undo(who, second!));
    expect((await k.order(null, '20.00', {}, [`held:${String(second!['id'])}`])).status).not.toBe(201);
    expect(await k.agreed(who)).toBe(60);
  });

  it('every other voucher without a holder is found by its code alone, and one with a holder is theirs', async () => {
    const bearer = await k.w.make('offers_vouchers', { worth: 'amount', value: '5.00', public_name: '5.00 off' });
    const no = await k.order(null, '20.00', {}, [`held:${String(bearer['id'])}`]);
    expect([no.status === 201, k.said(no)]).toEqual([false, expect.stringContaining('unknown')]);
    ok(await k.order(null, '20.00', {}, [String(bearer['code'])]));
    const who = await k.joins();
    await k.finished(who, '60.00');
    ok(await k.swap(who, coffee));
    const theirs = await k.order(null, '20.00', {}, [`held:${String((await k.vouchers(who))[0]!['id'])}`]);
    expect(theirs.status, k.said(theirs)).not.toBe(201);
  });
});
