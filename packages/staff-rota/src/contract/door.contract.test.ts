/**
 * MANY AT THE DOOR AT ONCE, and a tap whose hours cannot be worked out now.
 * It is taken all the same; Adminium asks for its hours again by itself, and
 * a lead who does not want to wait asks for them with a press.
 */
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { crewOf, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, until, type Caller, type Reply, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';

const PACKAGE = fileURLToPath(new URL('../../', import.meta.url));
const START = Date.parse('2027-03-23T17:00:00Z');
const DAY = '2027-03-23';
const values = (member: unknown, kind: string, time: string, key: string): Row => ({ member_id: member, kind, said_at: `${DAY}T${time}:00.000Z`, said_on: DAY, said_prev: '2027-03-22', via: 'tablet', client_key: key });

/** Saved, or there already under this key: to whoever sent it that is the same. */
const taken = (reply: { status: number; code?: string | undefined; details: Row }): boolean => reply.status === 201 || (reply.code === 'UNIQUE_VIOLATION' && JSON.stringify(reply.details['columns']) === '["client_key"]');

const settled = async (world: World): Promise<true> => until(async () => ((await world.rows('hour_receipts')).some((one) => one['state'] === 'unplanned') ? undefined : (true as const)), 'the hours of every tap', 150_000);

describe.each(ENGINES)('many at the door: %s', (engine) => {
  let world: World;
  let crew: Crew;
  const people: Row[] = [];
  beforeAll(async () => {
    world = await openWorld({ engine, file: 20, now: START, twoServers: true });
    crew = await crewOf(world);
    for (let i = 0; i < 12; i += 1) {
      const person = await world.make('people', { short_name: `Hand ${String(i)}` });
      for (const place of ['A', 'B'] as const) people.push(await world.make('members', { place_id: crew.places[place]['id'], person_id: person['id'] }));
    }
  });
  afterAll(async () => world?.close());

  it('while others are added and given shifts, every tap is there once, with the hours it makes', async () => {
    const week = await world.make('weeks', { place_id: crew.places.A['id'], week_of: '2027-03-22' });
    const send = async (row: Row, by: Caller): Promise<void> => {
      const reply = await world.save('taps', row, undefined, by);
      if (!taken(reply)) throw new Error(`got ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 800)}`);
    };
    const times = [['in', '06:00'], ['break', '09:00'], ['back', '09:30'], ['out', '12:00']] as const;
    // Each is sent twice, through two servers where there are two, and in no order at all.
    const jobs = people.filter((_, i) => i % 2 === 0).flatMap((member) => times.flatMap(([kind, time]) => [world.root, world.second].map((by) => () => send(values(member['id'], kind, time, `${String(member['id'])}-${kind}`), by))));
    jobs.sort((a, b) => jobs.indexOf(a) % 7 - (jobs.indexOf(b) % 7));
    const lane = async (): Promise<void> => {
      for (let job = jobs.shift(); job !== undefined; job = jobs.shift()) await job();
    };
    const adding = async (): Promise<void> => {
      for (const [i, member] of people.entries()) {
        if (i % 2 === 1) continue;
        ok(await world.save('shifts', { week_id: week['id'], place_id: crew.places.A['id'], state: 'assigned', member_id: member['id'], day: DAY, starts_at: `${DAY}T06:00:00Z`, ends_at: `${DAY}T12:00:00Z` }));
        const person = ok(await world.save('people', { short_name: `New ${String(i)}` })).data;
        ok(await world.save('members', { place_id: crew.places.A['id'], person_id: person['id'] }));
      }
    };
    await Promise.all([adding(), ...Array.from({ length: 24 }, lane)]);
    expect((await world.rows('taps')).length).toBe(48);
    // Where the computer was too busy for an answer in time, it comes a little later.
    await settled(world);
    const stays = (await world.rows('stints')).filter((stay) => stay['state'] !== 'void');
    expect(stays.map((stay) => [Number(stay['minutes']), Number(stay['break_minutes']), stay['state']])).toEqual(stays.map(() => [330, 30, 'done']));
    expect(new Set(stays.map((stay) => String(stay['person_id']))).size).toBe(12);
    expect(stays.length).toBe(12);
  });
});

describe.each(ENGINES)('when working it out takes too long: %s', (engine) => {
  let world: World;
  let crew: Crew;
  beforeAll(async () => {
    world = await openWorld({ engine, file: 21, now: START, addOn: packAddOn(PACKAGE, '1.0.57', { 'dist/server.js': 'module.exports = { rows: function (input) { if (input.mode === "save" || input.mode === "peek") for (;;); return { rows: [] }; } };' }) });
    crew = await crewOf(world);
  });
  afterAll(async () => world?.close());

  const again = async (tap: Row, by: Caller): Promise<Reply<{ state?: string }>> => by.send('POST', '/api/v1/ledgers/staff-rota/hours/again', { connectionId: world.connection, table: world.idOf('taps'), row: String(tap['id']), posting: 'worked-out' });

  it('the taps are taken, each once, and wait for their hours', async () => {
    for (let twice = 0; twice < 2; twice += 1) for (const at of ['mia@A', 'jon@A'] as const) expect(taken(await world.save('taps', { ...values(crew.id(at), 'in', '06:00', `kept-${at}`), via: 'phone' }, undefined, at === 'mia@A' ? crew.mia : crew.jon))).toBe(true);
    expect([(await world.rows('taps')).length, await world.rows('stints')]).toEqual([2, []]);
    expect((await world.rows('hour_receipts')).map((one) => one['state'])).toEqual(['unplanned', 'unplanned']);
  });

  it('once it can be asked, a lead of the place has one worked out at once, and nobody else', async () => {
    await world.update(packAddOn(PACKAGE, '1.0.58'));
    const mine = (await world.rows('taps')).find((tap) => String(tap['member_id']) === String(crew.id('mia@A')))!;
    for (const caller of [crew.mia, crew.jon, crew.kai, crew.pat]) expect([403, 404]).toContain((await again(mine, caller)).status);
    expect(await world.rows('stints')).toEqual([]);
    expect(ok(await again(mine, crew.lena)).state).toBe('made');
    expect(ok(await again(mine, crew.pia)).state).toBe('not-due');
    expect((await world.rows('stints')).map((stay) => [String(stay['member_id']), stay['state']])).toEqual([[String(crew.id('mia@A')), 'running']]);
  });

  it('the other is worked out without anybody asking', async () => {
    await world.clock(START + 30 * 60_000);
    await settled(world);
    expect((await world.rows('stints')).map((stay) => [String(stay['member_id']), stay['state'], Number(stay['version'])]).sort()).toEqual([[String(crew.id('mia@A')), 'running', 0], [String(crew.id('jon@A')), 'running', 0]].sort());
  });
});
