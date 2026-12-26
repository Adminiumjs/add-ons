/**
 * MANY AT THE DOOR AT ONCE. Working out the hours of a tap takes about a
 * thousandth of a second, and Adminium waits a quarter of one for it, by the
 * clock on the wall: on a computer that is busy with other things that can be
 * too short. The tap is then refused (`planner-failed`) and nothing is saved.
 * So whoever sends it keeps it and sends it again under the same key.
 */
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { crewOf, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, type Caller, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';

const PACKAGE = fileURLToPath(new URL('../../', import.meta.url));
const START = Date.parse('2027-03-23T17:00:00Z');
const DAY = '2027-03-23';
const values = (member: unknown, kind: string, time: string, key: string): Row => ({ member_id: member, kind, said_at: `${DAY}T${time}:00.000Z`, said_on: DAY, said_prev: '2027-03-22', via: 'tablet', client_key: key });

/** Saved, or there already under this key: to whoever sent it that is the same. */
const taken = (reply: { status: number; code?: string | undefined; details: Row }): boolean => reply.status === 201 || (reply.code === 'UNIQUE_VIOLATION' && JSON.stringify(reply.details['columns']) === '["client_key"]');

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
    let tooLong = 0;
    const send = async (row: Row, by: Caller): Promise<void> => {
      for (let tries = 0; tries < 20; tries += 1) {
        const reply = await world.save('taps', row, undefined, by);
        if (taken(reply)) return;
        expect([reply.code, reply.details['reason']]).toEqual(['POSTING_REFUSED', 'planner-failed']);
        tooLong += 1;
      }
      throw new Error('never taken');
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
    const stays = (await world.rows('stints')).filter((stay) => stay['state'] !== 'void');
    expect(stays.map((stay) => [Number(stay['minutes']), Number(stay['break_minutes']), stay['state']])).toEqual(stays.map(() => [330, 30, 'done']));
    expect(new Set(stays.map((stay) => String(stay['person_id']))).size).toBe(12);
    expect(stays.length).toBe(12);
    if (tooLong > 0) console.info(`${engine}: ${String(tooLong)} taps were refused for the time it took, and taken when sent again`);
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

  // Adminium keeps a tap while the code cannot be asked (`unavailable`), and not yet when it was asked and was too slow.
  it.fails('Adminium keeps the tap all the same', async () => {
    expect((await world.save('taps', values(crew.id('jon@A'), 'in', '07:00', 'kept'))).status).toBe(201);
  });

  it('the tap is refused by that name, and is one tap when it is sent again', async () => {
    const first = await world.save('taps', values(crew.id('mia@A'), 'in', '06:00', 'late-one'));
    expect([first.status, first.code, first.details['reason']]).toEqual([409, 'POSTING_REFUSED', 'planner-failed']);
    expect(await world.rows('taps')).toEqual([]);
    await world.update(packAddOn(PACKAGE, '1.0.58'));
    for (let again = 0; again < 2; again += 1) expect(taken(await world.save('taps', values(crew.id('mia@A'), 'in', '06:00', 'late-one')))).toBe(true);
    expect([(await world.rows('taps')).length, (await world.rows('stints')).map((stay) => stay['state'])]).toEqual([1, ['running']]);
  });
});
