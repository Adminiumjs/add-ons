/** What this add-on's ledger stands on, proved apart from its own tables, on each database. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, openWorld, until, type Row, type World } from './harness.ts';
import { proofBundle } from './proof-add-on.ts';

describe.each(ENGINES)('what the hours ledger stands on: %s', (engine) => {
  let world: World;
  let person: Row;
  let members: Row[];
  beforeAll(async () => {
    world = await openWorld({ engine, file: 0, now: Date.parse('2026-12-21T08:00:00Z'), addOn: proofBundle(), twoServers: true });
    if ((await world.rows('settings')).length === 0) await world.make('settings', {});
    person = await world.make('people', { name: 'Mia' });
    const places = [await world.make('places', { name: 'A', time_zone: 'Europe/Berlin' }), await world.make('places', { name: 'B', time_zone: 'Europe/London' })];
    members = [await world.make('members', { place_id: places[0]!['id'], person_id: person['id'] }), await world.make('members', { place_id: places[1]!['id'], person_id: person['id'] })];
  });
  afterAll(async () => world?.close());

  it('fills a copy and a stamped day before the ledger reads them, and the second posting sees what the first wrote', async () => {
    const tap = await world.make('taps', { member_id: members[0]!['id'], day: '2026-12-31' });
    expect(tap['person_id'], await world.why()).toBe(person['id']);
    const lines = await world.rows('lines');
    expect(lines.map((line) => [line['n'], line['person_id'], String(line['next_day']).slice(0, 10)])).toEqual([[1, person['id'], '2027-01-01'], [2, person['id'], '2027-01-01']]);
    // Both memberships of the one person were moved by a tap at one place.
    expect((await world.rows('members')).map((member) => member['count'])).toEqual([2, 2]);
  });

  it('makes two servers wait for one person: no number is given twice', async () => {
    const before = (await world.rows('lines')).length;
    const replies = await Promise.all(Array.from({ length: 12 }, (_, i) => world.save('taps', { member_id: members[i % 2]!['id'], day: '2026-12-21' }, undefined, i % 3 === 0 ? world.second : world.root)));
    expect(replies.map((reply) => reply.status)).toEqual(replies.map(() => 201));
    const numbers = (await world.rows('lines')).map((line) => Number(line['n'])).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: before + 24 }, (_, i) => i + 1));
  });

  it('keeps the copies in the table the ledger writes, and the ledger’s own figure beside them', async () => {
    const count = (await world.rows('members'))[0]!['count'];
    await world.set('people', person['id'], { name: 'Mia K.' });
    await world.set('places', members[1]!['place_id'], { time_zone: 'Europe/Lisbon' });
    expect((await world.rows('members')).map((member) => [member['name'], member['time_zone'], member['count']])).toEqual([['Mia K.', 'Europe/Berlin', count], ['Mia K.', 'Europe/Lisbon', count]]);
  });

  it('keeps the row when the code throws, and its lines come once it can answer', async () => {
    const [settings] = await world.rows('settings');
    await world.set('settings', settings!['id'], { broken: true });
    const [taps, lines] = [(await world.rows('taps')).length, (await world.rows('lines')).length];
    expect((await world.save('taps', { member_id: members[0]!['id'], day: '2026-12-21' })).status).toBe(201);
    expect([(await world.rows('taps')).length, (await world.rows('lines')).length]).toEqual([taps + 1, lines]);
    await world.set('settings', settings!['id'], { broken: false });
    await world.clock(Date.parse('2026-12-21T08:30:00Z'));
    await until(async () => ((await world.rows('lines')).length > lines ? true : undefined), 'the lines of the row that waited', 150_000);
    expect((await world.rows('lines')).length).toBe(lines + 2);
  });
});
