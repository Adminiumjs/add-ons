/**
 * A SHOP ON THE RELEASED 1.0.68, TAKEN TO THIS BUILD.
 *
 * There a planner and a lead read when an absence was written and which ones
 * were taken back, which says more than the days once an app writes them. The
 * update has to take that from the roles a shop already has, keep every row,
 * and leave the settings as they were.
 *
 * `STAFF_ROTA_RELEASED` names the package's folder in a built checkout of
 * that version; without it there is nothing to update from, and with
 * `ADMINIUM_REQUIRE_CONTRACT=1` that is a failure and no skip.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { crewOf, type Crew } from './crew.ts';
import { ENGINES, openWorld, PACKAGE, type Caller, type Row, type World } from './harness.ts';
import { packAddOn } from './pack.ts';

const RELEASED = process.env['STAFF_ROTA_RELEASED'] ?? '';
const VERSION = '1.0.68';
const here = RELEASED !== '' && existsSync(join(RELEASED, 'manifest.json')) && (JSON.parse(readFileSync(join(RELEASED, 'manifest.json'), 'utf8')) as { version: string }).version === VERSION;

if (!here && process.env['ADMINIUM_REQUIRE_CONTRACT'] === '1') throw new Error(`the update from ${VERSION} must run here, and cannot: STAFF_ROTA_RELEASED does not name the package of a built ${VERSION}`);

describe.skipIf(!here).each(ENGINES)('from the released 1.0.68: %s', (engine) => {
  let world: World;
  let crew: Crew;
  const list = (caller: Caller, table: string) => caller.send<{ data: Row[] }>('GET', `${world.at(table)}?limit=200`);
  const TABLES = ['settings', 'places', 'people', 'members', 'away', 'taps', 'stints', 'hour_receipts', 'day_receipts'] as const;
  const all = async (): Promise<Record<string, Row[]>> => Object.fromEntries(await Promise.all(TABLES.map(async (table) => [table, await world.rows(table)] as const)));

  beforeAll(async () => {
    world = await openWorld({ engine, file: 24, now: Date.parse('2027-03-16T08:00:00Z'), addOn: packAddOn(RELEASED) });
    crew = await crewOf(world);
  });
  afterAll(async () => world?.close());

  it('whoever plans or leads reads there when an absence was written, and what was taken back', async () => {
    for (const [first, last] of [['2027-04-12', '2027-04-12'], ['2027-04-12', '2027-04-13']] as const) {
      const kept = await world.make('away', { member_id: crew.id('mia@A'), first_day: first, last_day: last });
      if (last === '2027-04-12') await world.set('away', kept['id'], { state: 'withdrawn' });
    }
    await world.save('taps', { member_id: crew.id('mia@A'), kind: 'in', said_at: '2027-03-16T07:30:00Z', said_on: '2027-03-16', said_prev: '2027-03-15', via: 'phone', client_key: 'before' }, undefined, crew.mia);
    for (const caller of [crew.pia, crew.lena]) {
      const { data } = (await list(caller, 'away')).body;
      expect(data.map((row) => row['state']).sort()).toEqual(['active', 'withdrawn']);
      expect(data.every((row) => 'created_at' in row)).toBe(true);
    }
  });

  it('after the update neither does, every row is as it was, and the settings say that leave may wait for a rota that is switched off', async () => {
    const before = await all();
    await world.update(packAddOn(PACKAGE, '1.0.69'));
    const after = await all();
    for (const table of TABLES) {
      const known = Object.keys(before[table]![0] ?? {});
      expect([table, after[table]!.map((row) => Object.fromEntries(known.map((column) => [column, row[column]])))]).toEqual([table, before[table]!.map((row) => Object.fromEntries(known.map((column) => [column, row[column]])))]);
    }
    expect([true, 1]).toContain(after['settings']![0]!['away_kept']);
    for (const [name, caller, states] of [['planner', crew.pia, ['active']], ['lead', crew.lena, ['active']], ['themselves', crew.mia, ['active', 'withdrawn']], ['a colleague', crew.jon, []], ['the other place’s lead', crew.kai, []]] as const) {
      const { data } = (await list(caller, 'away')).body;
      expect([name, data.map((row) => row['state']).sort()]).toEqual([name, states]);
      for (const row of data) expect([name, 'created_at' in row]).toEqual([name, false]);
      expect([name, [403, 404].includes((await list(caller, 'day_receipts')).status)]).toEqual([name, true]);
    }
    // Their work goes on: the planner still writes and takes back, and the clock still counts.
    const more = await world.save('away', { member_id: crew.id('jon@A'), first_day: '2027-04-20', last_day: '2027-04-20' }, undefined, crew.pia);
    expect(more.status).toBe(201);
    expect((await world.change('away', more.body.data['id'], { state: 'withdrawn' }, crew.pia)).status).toBe(200);
    expect((await world.save('taps', { member_id: crew.id('mia@A'), kind: 'out', said_at: '2027-03-16T07:55:00Z', said_on: '2027-03-16', said_prev: '2027-03-15', via: 'phone', client_key: 'after' }, undefined, crew.mia)).status).toBe(201);
  });
});
