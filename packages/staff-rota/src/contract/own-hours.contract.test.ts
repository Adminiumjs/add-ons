/**
 * A lead works there too. They may say that their own hours are wrong, like
 * everybody else, and they never decide about it: not where they lead, not
 * over another place, not after their membership ended, not with the account
 * taken off them for a minute, and not by a row that starts as answered.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { crewOf, LEAD, STAFF, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, type Caller, type Reply, type Row, type World } from './harness.ts';

describe.each(ENGINES)('a lead and their own hours: %s', (engine) => {
  let world: World;
  let crew: Crew;
  /** Leads both places, and works at both. */
  let ute: Caller;
  let person: Row;
  let at: Record<'A' | 'B', Row>;
  let turn = 0;
  beforeAll(async () => {
    world = await openWorld({ engine, file: 19, now: Date.parse('2026-12-21T08:00:00Z') });
    crew = await crewOf(world);
    ute = await world.hire(STAFF, LEAD);
    person = ok(await world.save('people', { short_name: 'Ute F.', user_id: ute.id }, undefined, crew.pia)).data;
    const join = async (place: 'A' | 'B'): Promise<Row> => ok(await world.save('members', { place_id: crew.places[place]['id'], person_id: person['id'], lead: true }, undefined, crew.pia)).data;
    at = { A: await join('A'), B: await join('B') };
  });
  afterAll(async () => world?.close());

  const refused = (reply: Reply): void => expect([403, 404, 409, 422], JSON.stringify(reply.body).slice(0, 600)).toContain(reply.status);
  /** Another day each time: hours that lie over each other are not what is asked here. */
  const ask = (member: unknown, by: Caller, more: Row = {}): Promise<Reply<{ data: Row }>> => {
    turn += 1;
    const day = `2026-12-${String(turn).padStart(2, '0')}`;
    return world.save('corrections', { member_id: member, what: 'times', day, in_at: `${day}T08:00:00.000Z`, out_at: `${day}T10:00:00.000Z`, reason: 'I forgot to clock in', ...more }, undefined, by);
  };
  const say = (row: Row, state: string, by: Caller): Promise<Reply> => world.change('corrections', row['id'], { state, ...(state === 'refused' ? { refused_why: 'I say so myself' } : {}) }, by);
  /** Neither yes nor no, and not a minute more. */
  const decidesNothing = async (row: Row, by: Caller): Promise<void> => {
    const stays = (await world.rows('stints')).length;
    refused(await say(row, 'applied', by));
    refused(await say(row, 'refused', by));
    const now = await world.row('corrections', row['id']);
    expect([now['state'], now['decided_by'], (await world.rows('stints')).length]).toEqual(['asked', null, stays]);
  };

  it('asks for a correction of their own hours, and nothing moves by it', async () => {
    const row = ok(await ask(crew.id('lena@A'), crew.lena)).data;
    expect([row['state'], String(row['asked_by'])]).toEqual(['asked', crew.lena.id]);
    expect((await world.rows('stints', crew.lena)).filter((one) => String(one['member_id']) === String(crew.id('lena@A')))).toEqual([]);
    await decidesNothing(row, crew.lena);
    // The times that were asked for stay the ones somebody else reads.
    refused(await world.change('corrections', row['id'], { out_at: '2026-12-01T18:00:00.000Z' }, crew.lena));
    refused(await crew.lena.send('POST', `${world.at('corrections')}/one-by-one`, { ids: [row['id']], values: { state: 'applied' }, from: 'asked' }).then((reply) => ({ ...reply, status: (reply.body as { results?: { ok: boolean }[] }).results?.[0]?.ok === true ? 200 : 403 })));
    refused(await say(row, 'applied', crew.jon));
    refused(await say(row, 'applied', crew.kai));
    // A planner does, and then there are hours.
    ok(await say(row, 'applied', crew.pia));
    expect(await world.row('corrections', row['id'])).toMatchObject({ state: 'applied', decided_by: crew.pia.id });
    expect((await world.rows('stints', crew.lena)).filter((one) => String(one['member_id']) === String(crew.id('lena@A'))).map((one) => one['minutes'])).toEqual([120]);
  });

  it('the other lead of the place says yes, and may ask for them too', async () => {
    ok(await say(ok(await ask(crew.id('lena@A'), crew.lena)).data, 'applied', ute));
    // Whoever wrote it: it is about Lena's hours, so it is not Lena's to answer.
    const theirs = ok(await ask(crew.id('lena@A'), ute)).data;
    await decidesNothing(theirs, crew.lena);
    ok(await say(theirs, 'refused', ute));
  });

  it('no correction starts as answered', async () => {
    for (const state of ['applied', 'refused']) refused(await ask(crew.id('lena@A'), crew.lena, { state, refused_why: 'So it is' }));
    refused(await ask(at.B['id'], ute, { state: 'applied' }));
  });

  it('not over the other place they lead', async () => {
    for (const place of ['A', 'B'] as const) await decidesNothing(ok(await ask(at[place]['id'], ute)).data, ute);
    // Nor by handing the row to the other membership first, or to somebody else's.
    const row = ok(await ask(at.A['id'], ute)).data;
    for (const member of [at.B['id'], crew.id('jon@A')]) refused(await world.change('corrections', row['id'], { member_id: member, state: 'applied' }, ute));
    await decidesNothing(row, ute);
    // Kai leads the harbour and only works at the mill: neither is theirs to say.
    await decidesNothing(ok(await ask(crew.id('kai@A'), crew.kai)).data, crew.kai);
    await decidesNothing(ok(await ask(crew.id('kai@B'), crew.kai)).data, crew.kai);
  });

  it('not once their membership has ended', async () => {
    const [here, there] = [ok(await ask(at.A['id'], ute)).data, ok(await ask(at.B['id'], ute)).data];
    ok(await world.change('members', at.A['id'], { active: false }, crew.pia));
    await decidesNothing(here, ute);
    await decidesNothing(there, ute);
    // They lead no more where they left; at the other place they still do, and their own is still not theirs.
    ok(await world.change('members', at.B['id'], { lead: false }, crew.pia));
    await decidesNothing(there, ute);
    ok(await world.change('members', at.A['id'], { active: true }, crew.pia));
    ok(await world.change('members', at.B['id'], { lead: true }, crew.pia));
    await decidesNothing(here, ute);
    ok(await say(here, 'applied', crew.lena));
  });

  it('not with the account taken off the person, or put on another', async () => {
    const row = ok(await ask(at.A['id'], ute)).data;
    ok(await world.change('people', person['id'], { user_id: null }, crew.pia));
    await decidesNothing(row, ute);
    // The account leads the mill as somebody else now: it is still who the hours were about.
    const other = ok(await world.save('people', { short_name: 'Ute G.', user_id: ute.id }, undefined, crew.pia)).data;
    ok(await world.save('members', { place_id: crew.places.A['id'], person_id: other['id'], lead: true }, undefined, crew.pia));
    expect((await world.rows('corrections', ute)).some((one) => String(one['id']) === String(row['id']))).toBe(true);
    await decidesNothing(row, ute);
    ok(await say(row, 'applied', crew.lena));
  });

  it('a member of staff asks for theirs and for nobody else’s', async () => {
    await decidesNothing(ok(await ask(crew.id('jon@A'), crew.jon)).data, crew.jon);
    refused(await ask(crew.id('lena@A'), crew.jon));
  });
});
