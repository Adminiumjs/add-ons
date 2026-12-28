/** Who is asked to show who they are, how often a wrong answer is taken, and what a person who asks for their data gets: with Adminium 0.4.17. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, REPO, SAYS, type Caller, type Reply, type Row } from './harness.ts';
import { shopBundle } from './shop.ts';
import { openTill, type Till } from './till.ts';

describe.skipIf(REPO === '' || !SAYS.proof).each(ENGINES)('wrong proofs, and people found by their mobile on %s', (engine) => {
  let k: Till;
  let [manager, desk, colleague, cashier] = [] as unknown as [Caller, Caller, Caller, Caller];
  let coffee: Row;
  beforeAll(async () => {
    k = await openTill(engine, 7, shopBundle(true));
    manager = await k.w.hire('Offers manager');
    desk = await k.w.hire('Offers desk');
    colleague = await k.w.hire('Offers desk');
    cashier = await k.w.hire('Cashier');
    coffee = await k.reward('Coffee', 50);
  });
  afterAll(async () => {
    const failed = await k?.w.why();
    await k?.w.close();
    expect(failed).toBe('[]');
  });
  const why = (reply: Reply<unknown>): unknown => (reply.status === 201 ? 'swapped' : (reply.details['reason'] ?? reply.code));
  const wrong = (n: number): string => `nobody.${String(n)}@day-guests.dev`;
  const lift = (of: Row, caller: Caller) => caller.send<{ lifted: boolean }>('POST', '/api/v1/ledgers/offers/points/proofs/lift', { connectionId: k.w.connection, action: 'points-swap', person: { member: of['id'] } });
  /** At the app's own till: its cashier writes the app's own row. */
  const atTill = async (of: Row, proof: string): Promise<unknown> => why(await k.w.save('counter_asks', { kind: 'swap', member_id: of['id'], reward_id: coffee['id'], proof }, undefined, cashier));

  it('takes ten wrong ones for a member in a day, and then not the right one either, until a manager lets them try again', async () => {
    const who = await k.joins();
    await k.finished(who, '60.00');
    for (let n = 0; n < 5; n += 1) expect(await atTill(who, wrong(n))).toBe('not-allowed');
    for (let n = 5; n < 10; n += 1) expect(why(await k.swap(who, coffee, desk, wrong(n)))).toBe('not-allowed');
    const more = await k.swap(who, coffee, colleague, who['email']);
    expect([more.status, why(more), Number(more.details['retryAfterSeconds']) > 80_000]).toEqual([409, 'too-many-tries', true]);
    expect(await atTill(who, String(who['email']))).toBe('too-many-tries');
    expect((await k.w.rows('offers_points_actions')).filter((row) => row['kind'] === 'swap')).toEqual([]);
    // Another member is served meanwhile.
    const other = await k.joins();
    await k.finished(other, '60.00');
    expect(await atTill(other, String(other['email']))).toBe('swapped');
    // Neither the desk nor a cashier lifts it, a manager does, and once.
    for (const caller of [desk, cashier]) expect((await lift(who, caller)).status).toBe(403);
    expect(ok(await lift(who, manager))).toEqual({ lifted: true });
    expect(ok(await lift(who, manager))).toEqual({ lifted: false });
    expect(why(await k.swap(who, coffee, colleague, who['email']))).toBe('swapped');
    expect(await k.agreed(who)).toBe(10);
  });

  it('a right one costs no try, whatever the swap is refused for', async () => {
    const who = await k.joins();
    const others = await k.w.hire('Offers desk');
    for (let n = 0; n < 9; n += 1) expect(why(await k.swap(who, coffee, others, wrong(n)))).toBe('not-allowed');
    // Right, and not enough points; by the address and by the mobile.
    expect(why(await k.swap(who, coffee, others, who['email']))).toBe('empty');
    expect(why(await k.swap(who, coffee, others, String(who['mobile']).slice(-3)))).toBe('empty');
    expect(why(await k.swap(who, coffee, others, wrong(9)))).toBe('not-allowed');
    expect(why(await k.swap(who, coffee, others, who['email']))).toBe('too-many-tries');
  });

  it('whoever reads a member’s details is asked for nothing, and is not kept from serving them', async () => {
    const who = await k.joins();
    await k.finished(who, '120.00');
    const tries = await k.w.hire('Offers desk');
    for (let n = 0; n < 10; n += 1) await k.swap(who, coffee, tries, wrong(n));
    expect(why(await k.swap(who, coffee, tries, who['email']))).toBe('too-many-tries');
    expect(why(await k.swap(who, coffee, manager, null))).toBe('swapped');
    // The desk is, and nothing typed is no try.
    const calm = await k.joins();
    await k.finished(calm, '60.00');
    for (let n = 0; n < 12; n += 1) expect(why(await k.swap(calm, coffee, desk, null))).toBe('not-allowed');
    expect(why(await k.swap(calm, coffee, colleague, calm['email']))).toBe('swapped');
  });

  it('a member with a mobile alone is found, handed their data and erased by it, and nobody else with them', async () => {
    const privacy = async <T = Row>(path: string, body: Row): Promise<T> => ok(await k.w.root.send<T>('POST', `/api/v1/privacy/${path}`, body));
    const [who, other] = [await k.joins({ email: null, name: 'Una Phone' }), await k.joins({ name: 'Bo Other' })];
    for (const one of [who, other]) await k.finished(one, '60.00');
    ok(await k.swap(who, coffee, desk, String(who['mobile']).slice(-3)));
    const phone = String(who['mobile']);
    const kept = JSON.stringify(await privacy('erase/preview', { phone }));
    expect(kept).toContain('points_members');
    expect(['Bo Other', other['email'], other['mobile']].filter((word) => kept.includes(String(word)))).toEqual([]);
    await privacy('erase', { phone, confirm: phone });
    expect(await k.saying(phone, 'Una')).toEqual([]);
    expect(await k.member(who)).toMatchObject({ name: null, mobile: null });
    expect(await k.agreed(who)).toBe(10);
    expect((await k.swap(who, coffee, manager, null)).status).toBe(409);
    expect(await k.member(other)).toMatchObject({ name: 'Bo Other', mobile: other['mobile'] });
    // Whoever gave an address as well is found by the mobile too, and goes altogether by the address; the sums stay, and are nobody's.
    expect(JSON.stringify(await privacy('find', { phone: other['mobile'] }))).toContain('Bo Other');
    await privacy('erase', { address: other['email'], confirm: other['email'] });
    expect(await k.saying(other['mobile'], other['email'], 'Bo Other')).toEqual([]);
    expect(await k.agreed(other)).toBe(60);
  });

  it('two people joined into one member: a copy for either holds their own row and nothing of the other', async () => {
    const [one, two] = [await k.joins({ name: 'Mara Stays' }), await k.joins({ name: 'Nils Goes' })];
    for (const of of [one, two]) await k.finished(of, '60.00');
    ok(await k.merge(one, two));
    for (const [mine, other] of [[one, two], [two, one]] as const) {
      const found = JSON.stringify(ok(await k.w.root.send('POST', '/api/v1/privacy/find', { address: mine['email'] })));
      expect(found, String(mine['name'])).toContain('points_members');
      expect([other['email'], other['mobile'], String(other['name'])].filter((word) => found.includes(String(word))), String(mine['name'])).toEqual([]);
    }
  });
});
