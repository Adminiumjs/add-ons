/** Two members made one, and people who go: who was joined is still found, and nothing of somebody forgotten stays. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, REPO, until, type Caller, type Row } from './harness.ts';
import { shopBundle } from './shop.ts';
import { openTill, type Till } from './till.ts';

describe.skipIf(REPO === '').each(ENGINES)('members joined and forgotten on %s', (engine) => {
  let k: Till;
  let desk: Caller;
  let coffee: Row;
  beforeAll(async () => {
    k = await openTill(engine, 4, shopBundle(true), true);
    desk = await k.w.hire('Offers desk');
    coffee = await k.reward('Coffee', 50);
    await k.w.make('offers_points_levels', { name: 'Silver', from_points: 0, group_id: (await k.w.make('offers_groups', { name: 'Regulars' }))['id'] });
  });
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });
  const find = async (address: unknown): Promise<string> => JSON.stringify(ok(await k.w.root.send('POST', '/api/v1/privacy/find', { address })));
  const erase = async (address: unknown): Promise<unknown> => ok(await k.w.root.send('POST', '/api/v1/privacy/erase', { address, confirm: address }));

  it('an order paid before two are joined earns when it is finished after', async () => {
    const [one, two] = [await k.joins(), await k.joins()];
    const open = await k.paid(two, '80.00');
    ok(await k.merge(one, two));
    await k.w.set('counter_orders', open['id'], { status: 'done' });
    expect([await k.agreed(one), await k.agreed(two)]).toEqual([80, 0]);
    ok(await k.back(open, '30.00'));
    expect(await k.agreed(one)).toBe(50);
  });

  it('the address that went goes on finding who stays: by a new order, by joining again, and by the one who is left', async () => {
    const [one, two] = [await k.joins(), await k.joins()];
    ok(await k.merge(one, two));
    await k.finished(null, '80.00', { guest_email: two['email'] });
    expect(await k.agreed(one)).toBe(80);
    const count = (await k.w.rows('offers_points_members')).length;
    ok(await k.act({ kind: 'join', email: two['email'] }));
    expect((await k.w.rows('offers_points_members')).length).toBe(count);
    ok(await k.swap(one, coffee, k.w.root, two['email']));
    expect(await k.agreed(one)).toBe(30);
  });

  it('an unused reward moves along: who stays uses it, and undoing it gives them the points', async () => {
    const [one, two] = [await k.joins(), await k.joins()];
    await k.finished(two, '160.00');
    for (let n = 0; n < 3; n += 1) ok(await k.swap(two, coffee));
    const [first, second, third] = await k.vouchers(two);
    ok(await k.signedIn(two, [String(first!['code'])]));
    ok(await k.merge(one, two));
    ok(await k.signedIn(one, [String(second!['code'])]));
    ok(await k.undo(one, third!));
    expect(await k.agreed(one)).toBe(60);
  });

  it('whoever others were joined into stays: the other way round is refused, and changes nothing', async () => {
    const [one, two, three] = [await k.joins(), await k.joins(), await k.joins()];
    ok(await k.merge(one, two));
    const said = await k.merge(three, one);
    expect([said.status, k.said(said)]).toEqual([409, expect.stringContaining('not-allowed')]);
    ok(await k.merge(one, three));
    await k.finished(null, '10.00', { guest_email: two['email'] });
    await k.finished(null, '10.00', { guest_email: three['email'] });
    expect(await k.agreed(one)).toBe(20);
  });

  it('swapping, finishing and joining at once lose nothing', async () => {
    for (let round = 0; round < 4; round += 1) {
      const [one, two] = [await k.joins(), await k.joins()];
      await k.finished(two, '60.00');
      const open = await k.paid(two, '7.00');
      const [swapped, joined, done] = await Promise.all([k.swap(two, coffee, k.w.second), k.merge(one, two), k.w.change('counter_orders', open['id'], { status: 'done' }, k.w.second)]);
      ok(joined);
      expect(done.status, k.said(done)).toBe(200);
      const earned = (await k.w.rows('offers_points_entries')).filter((row) => row['kind'] === 'earn' && String(row['source_row']) === String(open['id'])).reduce((total, row) => total + Number(row['points']), 0);
      expect([await k.agreed(one), await k.agreed(two)], k.said(swapped)).toEqual([60 + earned - (await k.vouchers(one)).length * 50, 0]);
    }
  });

  it('the desk puts no address on a member known by a mobile, and three digits are not found by trying', async () => {
    const who = await k.joins({ email: null });
    await k.finished(who, '60.00');
    const taken = await k.act({ kind: 'join', mobile: who['mobile'], email: 'somebody.else@day-guests.dev' }, desk);
    expect([taken.status, (await k.member(who))['email']]).toEqual([409, null]);
    expect((await k.w.rows('offers_points_members')).some((row) => row['email'] === 'somebody.else@day-guests.dev')).toBe(false);
  });

  it('a reward typed for another customer is unknown, whoever types it', async () => {
    const [one, two] = [await k.joins(), await k.joins()];
    await k.finished(two, '60.00');
    ok(await k.swap(two, coffee));
    const code = String((await k.vouchers(two))[0]!['code']);
    const other = await k.signedIn(one, [code]);
    expect([other.status === 201, k.said(other)]).toEqual([false, expect.stringContaining('unknown')]);
    const nobody = await k.order(null, '20.00', {}, [code]);
    expect([nobody.status === 201, k.said(nobody)]).toEqual([false, expect.stringContaining('needs-customer')]);
  });

  it('of somebody who left only the address and the mobile are there, for the days after a swap, and nothing of who was joined into them', async () => {
    const [one, two] = [await k.joins({ name: 'Lena Gone' }), await k.joins({ name: 'Lena Before' })];
    await k.finished(one, '60.00');
    ok(await k.swap(one, coffee));
    ok(await k.merge(one, two));
    ok(await k.act({ kind: 'leave', member_id: one['id'] }));
    const still = async (...words: unknown[]): Promise<string[]> => (await k.saying(...words)).filter((row) => /^offers_(points|group)/.test(row));
    expect(await still(two['email'], two['mobile'], 'Lena')).toEqual([]);
    expect(await k.member(one)).toMatchObject({ state: 'left', email: one['email'], mobile: one['mobile'], kept_until: expect.stringMatching(/^2027-01-30/) });
    // Without a swap nothing is.
    const plain = await k.joins({ name: 'Lena Short' });
    await k.finished(plain, '60.00');
    ok(await k.act({ kind: 'leave', member_id: plain['id'] }));
    expect(await still(plain['email'], plain['mobile'], 'Lena')).toEqual([]);
  });

  it('nothing of somebody erased is there, their sums are nobody’s, and the other one keeps everything', async () => {
    const [one, two] = [await k.joins({ name: 'Orla Quick' }), await k.joins({ name: 'Piet Slow' })];
    for (const who of [one, two]) await k.finished(who, '60.00');
    ok(await k.swap(one, coffee));
    const copy = await find(one['email']);
    expect(['Piet', two['email'], two['mobile'], 'Slow'].filter((word) => copy.includes(String(word)))).toEqual([]);
    await erase(one['email']);
    expect(await k.saying(one['email'], one['mobile'], 'Orla')).toEqual([]);
    expect(await k.member(one)).toMatchObject({ name: null, email: null, mobile: null });
    expect(await k.agreed(one)).toBe(10);
    // Nobody spends what is left: no order, no swap, no reward.
    expect((await k.swap(one, coffee)).status).toBe(409);
    await k.finished(null, '60.00', { guest_email: one['email'] });
    expect(await k.agreed(one)).toBe(10);
    expect(await k.member(two)).toMatchObject({ name: 'Piet Slow', email: two['email'] });
    expect(await k.agreed(two)).toBe(60);
    // The same address joins again as somebody new.
    const again = await k.joins({ email: one['email'], mobile: one['mobile'] });
    expect([String(again['id']) === String(one['id']), await k.agreed(again)]).toEqual([false, 0]);
  });

  it('after two are joined, one’s copy holds nothing of the other, and either address is erased by itself', async () => {
    const [one, two] = [await k.joins({ name: 'Mara Stays' }), await k.joins({ name: 'Nils Goes' })];
    for (const who of [one, two]) await k.finished(who, '60.00');
    ok(await k.swap(two, coffee));
    ok(await k.merge(one, two));
    for (const [mine, other] of [[one, two], [two, one]] as const) {
      const copy = await find(mine['email']);
      expect([other['email'], other['mobile'], String(other['name'])].filter((word) => copy.includes(String(word))), String(mine['name'])).toEqual([]);
    }
    await erase(two['email']);
    expect(await k.saying(two['email'], two['mobile'], 'Nils')).toEqual([]);
    expect(await k.member(one)).toMatchObject({ name: 'Mara Stays', email: one['email'] });
    expect(await k.agreed(one)).toBe(70);
    await erase(one['email']);
    expect(await k.saying(one['email'], one['mobile'], 'Mara')).toEqual([]);
  });

  it('two made one are not welcomed again', async () => {
    const [one, two] = [await k.joins({ email: null }), await k.joins()];
    const welcomes = async (): Promise<number> => (await k.w.mails()).filter((mail) => mail.to.some((to) => to.includes(String(two['email'])))).length;
    await until(async () => ((await welcomes()) === 1 ? true : undefined), 'the welcome');
    ok(await k.merge(one, two));
    expect((await k.member(one))['email']).toBe(two['email']);
    await new Promise((resolve) => setTimeout(resolve, 5000));
    expect(await welcomes()).toBe(1);
  });

  it('a mail that waits for somebody erased is not sent', async () => {
    const who = await k.joins({ name: 'Quin Waits' });
    await until(async () => (await k.w.mails()).find((mail) => mail.to.some((to) => to.includes(String(who['email'])))), 'the welcome');
    await k.finished(who, '64.00');
    await erase(who['email']);
    const before = (await k.w.mails()).length;
    // A month before the points end is when the word of it would go.
    await k.w.clock(Date.UTC(2029, 11, 2, 12));
    await new Promise((resolve) => setTimeout(resolve, 5000));
    expect((await k.w.mails()).slice(before).filter((mail) => mail.to.some((to) => to.includes(String(who['email']))))).toEqual([]);
    expect(await k.saying(who['email'], who['mobile'], 'Quin')).toEqual([]);
  });
});
