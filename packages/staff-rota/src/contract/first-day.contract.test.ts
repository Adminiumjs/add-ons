/** The first day: an empty install, before anybody set anything up; and the day somebody's account ends. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { TABLES } from '../manifest/index.ts';
import { ROLES } from '../manifest/roles.ts';
import { crewOf, LEAD, PAYROLL, PLANNER, STAFF, type Crew } from './crew.ts';
import { ENGINES, ok, openWorld, type Caller, type World } from './harness.ts';

describe.each(ENGINES)('the first day: %s', (engine) => {
  let world: World;
  let crew: Crew;
  beforeAll(async () => {
    world = await openWorld({ engine, file: 4, now: Date.parse('2026-12-21T08:00:00Z') });
  });
  afterAll(async () => world?.close());

  it.each([PLANNER, LEAD, STAFF, PAYROLL])('%s opens every table their role reads and finds nothing yet', async (name) => {
    const caller: Caller = await world.hire(name);
    const { permissions } = ROLES.find((one) => one['name'] === name) as unknown as { permissions: string[] };
    const reads = TABLES.map((one) => String(one['ref'])).filter((ref) => permissions.includes(`table:@${ref}:read`));
    expect(reads.length).toBeGreaterThan(5);
    for (const ref of reads) expect((await world.rows(ref, caller)).length, ref).toBe(ref === 'settings' ? 1 : 0);
  });

  it('the numbers are there, and the planner says they looked at them', async () => {
    const [settings] = await world.rows('settings');
    expect([Number(settings!['day_hours_most']), Number(settings!['break_1_minutes']), settings!['numbers_checked_on'] ?? null]).toEqual([10, 30, null]);
    const planner = await world.hire(PLANNER);
    const said = ok(await world.change('settings', settings!['id'], { preset: 'de', numbers_checked_on: '2026-12-21' }, planner)).data;
    expect([said['preset'], said['numbers_checked_by']]).toEqual(['de', planner.id]);
  });

  it('the planner alone sets up two places and everybody who works there', async () => {
    crew = await crewOf(world);
    expect((await world.rows('members', crew.pia)).length).toBe(7);
  });

  it('a shift that ends before it begins is refused, on the same day too', async () => {
    const week = ok(await world.save('weeks', { place_id: crew.places.A['id'], week_of: '2026-12-21' }, undefined, crew.pia)).data;
    const values = { week_id: week['id'], place_id: crew.places.A['id'], member_id: crew.id('mia@A'), day: '2026-12-22', starts_at: '2026-12-22T16:00:00.000Z' };
    for (const ends of ['2026-12-22T08:00:00.000Z', '2026-12-21T17:00:00.000Z']) expect((await world.save('shifts', { ...values, ends_at: ends }, undefined, crew.pia)).status, ends).toBe(422);
    expect((await world.save('shifts', { ...values, ends_at: '2026-12-22T17:00:00.000Z', break_minutes: 90 }, undefined, crew.pia)).status, 'all break').toBe(422);
    expect((await world.save('shifts', { ...values, ends_at: '2026-12-22T20:00:00.000Z' }, undefined, crew.pia)).status).toBe(201);
    const [shift] = await world.rows('shifts');
    expect((await world.change('shifts', shift!['id'], { ends_at: '2026-12-22T09:00:00.000Z' }, crew.pia)).status, 'changed').toBe(422);
    expect(Number((await world.row('shifts', shift!['id']))['planned_minutes'])).toBe(240);
  });

  it('an account that ends hands nobody its hours: they stay the person’s', async () => {
    const day = '2026-12-21';
    ok(await world.save('taps', { member_id: crew.id('mia@A'), via: 'phone', kind: 'in', said_at: `${day}T07:58:00.000Z`, said_on: day, said_prev: '2026-12-20', client_key: 'mia-last-day' }, undefined, crew.mia));
    expect((await world.rows('stints', crew.mia)).length).toBe(1);
    expect(ok(await world.root.send('GET', `/api/v1/users/${crew.mia.id}/rows`))).toMatchObject({ named: [], total: 0, private: false, unreadable: [] });
    ok(await world.root.send('PATCH', `/api/v1/users/${crew.mia.id}`, { status: 'suspended' }));
    ok(await world.root.send('POST', `/api/v1/users/${crew.mia.id}/rows/hand-over`, { to: crew.jon.id }));
    expect(crew.whose(await world.rows('stints', crew.jon))).toEqual([]);
    expect(crew.whose(await world.rows('sheets', crew.jon))).toEqual([]);
    expect(crew.whose(await world.rows('taps', crew.jon))).toEqual([]);
  });
});
