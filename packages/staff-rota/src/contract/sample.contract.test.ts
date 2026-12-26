/**
 * THE SAMPLE ON A REAL ADMINIUM: added as a whole, on more than one day of
 * the year, telling nobody anything; a tap after it counts as any other; and
 * removed as a whole, without what somebody did in the meantime.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { buildSample } from '../../sample/bundle.ts';
import { resolveSample, type Rows } from '../../sample/resolve.ts';
import { dayIn, momentOf } from '../shared/time.ts';
import { loadCrew } from '../pages/setup/crew.ts';
import { inventedIn, putAway } from '../pages/setup/sample.ts';
import { PLANNER, STAFF } from './crew.ts';
import { ENGINES, ok, openWorld, REPO, until, type Row, type World } from './harness.ts';
import { portsOf, setupPortsOf } from './ports.ts';

const FILE = 24;
const WEDNESDAY = Date.parse('2027-06-09T09:00:00Z');
/** A Sunday night at the turn of a year, and a morning after the clocks went forward. */
const OTHER_DAYS = [Date.parse('2028-01-02T22:10:00Z'), Date.parse('2028-03-27T05:20:00Z')];
const bundle = buildSample();
const SAMPLE = '/api/v1/add-ons/staff-rota/sample-data';

describe.skipIf(REPO === '').each(ENGINES)('the sample: %s', (engine) => {
  let world: World;
  let expected: Rows;
  const add = async (): Promise<void> => {
    ok(await world.root.send('POST', SAMPLE));
    await until(async () => (ok(await world.root.send(`GET`, SAMPLE))['loaded'] === true ? true : undefined), 'the sample', 120_000);
  };
  const remove = async (keepChanged: boolean): Promise<Row> => ok(await world.root.send('POST', `${SAMPLE}/remove`, { keepChanged }));
  const held = async (): Promise<Record<string, number>> => Object.fromEntries(await Promise.all(bundle.tables.map(async ({ ref }) => [ref, (await world.rows(ref)).length] as const)));
  /** Every row of the sample as this Adminium keeps it is the one the sample means at this moment. */
  const compare = async (now: number): Promise<void> => {
    expected = resolveSample(bundle, { now, zone: 'Europe/Berlin', locale: 'en-US' });
    expect(await held()).toEqual(Object.fromEntries(Object.entries(expected).map(([ref, rows]) => [ref, rows.length])));
    const [shifts, stints, sheets, members] = [await world.rows('shifts'), await world.rows('stints'), await world.rows('sheets'), await world.rows('members')];
    // Everybody was there before their hours were, or a press that came late would be asked about.
    for (const member of members) expect(momentOf(member['created_at'])!).toBeLessThan(now - 700 * 86_400_000);
    const shown = (rows: readonly Row[]): unknown[] => rows.map((row) => [dayIn(row['day']), momentOf(row['starts_at'] ?? row['in_at']), momentOf(row['ends_at'] ?? row['out_at'] ?? null), Number(row['minutes'] ?? 0), row['state'] ?? 'assigned']);
    expect(shown(shifts)).toEqual(shown(expected['shifts']!));
    expect(shown(stints)).toEqual(shown(expected['stints']!));
    // What Adminium adds up by itself is there without anybody touching it.
    for (const sheet of sheets) {
      const own = stints.filter((one) => String(one['sheet_id']) === String(sheet['id']));
      expect([sheet['minutes'], sheet['questions'], sheet['running']].map(Number)).toEqual([own.reduce((sum, one) => sum + Number(one['minutes']), 0), own.filter((one) => one['state'] === 'asks').length, own.filter((one) => one['state'] === 'running').length]);
      expect(sheet['place_id']).toBeTruthy();
    }
    expect(members.filter((one) => one['clock_state'] === 'in').length).toBe(expected['members']!.filter((one) => one['clock_state'] === 'in').length);
    expect(shifts.every((one) => one['place_id'] !== null && Number(one['planned_minutes']) > 0)).toBe(true);
    expect((await world.rows('settings')).map((one) => [one['business_name'], one['set_up']])).toEqual([['Bäckerei Ostwind', 'done']]);
  };

  /** Nothing is left but the one row of settings, as empty as it was. */
  const clean = async (): Promise<void> => {
    expect(Object.entries(await held()).filter(([ref, count]) => count > 0 && ref !== 'settings')).toEqual([]);
    const [settings] = await world.rows('settings');
    if (settings !== undefined) expect([settings['business_name'] ?? null, settings['set_up'] ?? null, settings['numbers_checked_on'] ?? null]).toEqual([null, null, null]);
  };

  beforeAll(async () => {
    world = await openWorld({ engine, file: FILE, now: WEDNESDAY });
    // Every call names the copy it is about.
    const { addOns } = ok(await world.root.send<{ addOns: { key: string; installId?: string }[] }>('GET', '/api/v1/add-ons'));
    world.root.install = addOns.find((one) => one.key === 'staff-rota')!.installId!;
    expect(world.root.install).toBeTruthy();
  }, 300_000);
  afterAll(async () => world?.close(), 60_000);

  it('is added whole, is right for the day, and nobody is told', async () => {
    await add();
    await compare(WEDNESDAY);
    expect(await world.rows('messages')).toEqual([]);
    expect((await world.mails()).filter((one) => one.to.some((to) => to.endsWith('@example.com')))).toEqual([]);
  }, 240_000);

  it('goes as a whole, and leaves nothing', async () => {
    await remove(false);
    await clean();
  }, 240_000);

  it.each(OTHER_DAYS)('is right on another day, and goes again: %d', async (moment) => {
    await world.clock(moment);
    await add();
    await compare(moment);
    await remove(false);
    await clean();
  }, 240_000);

  it('a tap after it counts, and what somebody did stays when the sample goes', async () => {
    await add();
    const mia = await world.hire(STAFF);
    const person = (await world.rows('people')).find((one) => one['short_name'] === 'Mia K.')!;
    await world.set('people', person['id'], { user_id: mia.id });
    const [member] = await world.rows('members', mia);
    const now = OTHER_DAYS[1]!;
    const today = '2028-03-27';
    ok(await world.save('taps', { member_id: member!['id'], kind: 'in', via: 'phone', said_at: new Date(now).toISOString(), said_on: today, said_prev: '2028-03-26' }, undefined, mia));
    const stint = (await world.rows('stints')).find((one) => String(one['member_id']) === String(member!['id']) && one['state'] === 'running');
    expect(stint, 'the stay the tap began').toBeDefined();
    expect((await world.row('members', member!['id']))['clock_state']).toBe('in');

    await remove(true);
    const left = await held();
    // Their tap and their stay, the place it was at, and whom that place names; nobody else.
    expect(left['taps']).toBe(1);
    expect((await world.rows('stints')).map((one) => one['id'])).toEqual([stint!['id']]);
    expect((await world.rows('people')).map((one) => one['short_name'])).toEqual(['Lena H.', 'Mia K.']);
    expect(left['shifts']).toBe(0);
    expect(left['corrections']).toBe(0);
  }, 240_000);

  it('tried to its end it stays in part, and is put away for good: nobody and nothing of it is in a list', async () => {
    await remove(false);
    await add();
    const pia = await world.hire(PLANNER);
    const mia = await world.hire(STAFF);
    const [ports, week] = [setupPortsOf(world, pia), portsOf(world, pia)];
    const person = (await world.rows('people')).filter((one) => one['short_name'] === 'Mia K.').at(-1)!;
    ok(await world.change('people', person['id'], { user_id: mia.id }, pia));
    // A morning goes by with it: what Adminium writes down about it goes with it, too.
    await world.clock(Date.parse('2028-03-28T05:36:00Z'));
    await until(async () => ((await world.rows('missed')).length > 0 ? true : undefined), 'the shifts nobody clocked', 120_000);
    let approved = 0;
    for (const sheet of await world.rows('sheets')) if (sheet['state'] === 'open' && Number(sheet['questions']) === 0 && Number(sheet['running']) === 0 && (await world.change('sheets', sheet['id'], { state: 'approved' }, pia)).status === 200) approved += 1;
    expect(approved).toBeGreaterThan(3);
    const sure = new Set((await world.rows('sheets')).filter((one) => one['state'] === 'approved').map((one) => String(one['id'])));
    const stay = (await world.rows('stints')).find((one) => one['state'] === 'done' && sure.has(String(one['sheet_id'])))!;
    const file = ok(await world.save('exports', { from_day: '2028-03-01', to_day: '2028-03-31', people: 1, minutes: 1 }, undefined, pia)).data;
    ok(await world.save('export_lines', { export_id: file['id'], stint_id: stay['id'], version: stay['version'], day: dayIn(stay['day']), in_at: stay['in_at'], out_at: stay['out_at'], minutes: stay['minutes'] }, undefined, pia));

    // The tick that keeps what was changed is on by itself.
    await remove(true);
    const before = await loadCrew(ports);
    const invented = inventedIn(before)!;
    expect(invented.people.length).toBeGreaterThan(5);
    expect((await ports.list('exports')).length).toBe(1);
    expect(await world.rows('missed')).toEqual([]);

    await putAway(ports, week, before, new Set(), '2028-03-28');
    const after = await loadCrew(ports);
    expect([after.people, after.places, after.jobs, inventedIn(after)]).toEqual([[], [], [], null]);
    for (const table of ['people', 'members', 'places', 'jobs', 'stints', 'sheets', 'exports', 'export_lines', 'corrections', 'requests'] as const) expect(await ports.list(table as never), table).toEqual([]);
    // What was approved is still there for whoever has to prove it.
    expect((await world.rows('sheets')).filter((one) => one['state'] === 'approved').length).toBeGreaterThan(3);
    expect(after.settings?.['set_up'] ?? null).toBeNull();
    // Their account is somebody else's to use, and nobody was told anything.
    const made = ok(await world.save('people', { short_name: 'Real R.', user_id: mia.id }, undefined, pia)).data;
    expect((await loadCrew(ports)).people.map((one) => one.short)).toEqual(['Real R.']);
    expect((await world.mails()).filter((one) => one.to.some((to) => to.endsWith('@example.com')))).toEqual([]);

    // Another try: a whole new bakery, beside the one that is put away.
    await add();
    expect((await loadCrew(ports)).people.length).toBe(bundle.tables.find((one) => one.ref === 'people')!.rows.length + 1);
    await remove(false);
    expect((await loadCrew(ports)).people.map((one) => one.id)).toEqual([String(made['id'])]);
  }, 480_000);
});
