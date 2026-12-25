/** The hours, case by case, by the BUILT file in the bare context Adminium runs it in. */
import { beforeAll, describe, expect, it } from 'vitest';

import { HOURS_CASES } from '../cases/hours.ts';
import { littleStage } from '../cases/little.ts';
import { day, live, said, wall, yes } from '../cases/stage.ts';
import { buildServer } from '../testing/build.ts';
import { builtProvider } from '../testing/vm.ts';

beforeAll(() => buildServer());

describe('how taps become hours', () => {
  it.each(HOURS_CASES.map((one) => [one.name, one] as const))('%s', async (_name, one) => {
    await one.play(littleStage(builtProvider()));
  });
});

describe.each(['Europe/Berlin', 'UTC', 'America/New_York', 'Asia/Kolkata'])('on a database that keeps moments on the clock of a server in %s', (zone) => {
  it.each(HOURS_CASES.filter((one) => one.twice !== true || zone !== 'Europe/Berlin').map((one) => [one.name, one] as const))('%s', async (_name, one) => {
    await one.play(littleStage(builtProvider(), zone));
  });
});

describe('a tap is never lost', () => {
  const broken = { rows: () => ({ rows: [] }) };

  it('one that could not be worked out is healed by the next one', async () => {
    const stage = littleStage(builtProvider());
    const jon = await stage.person('Jon');
    stage.provider = broken;
    await stage.tap(jon.A, 'in', wall('2027-03-27 22:00'));
    await stage.tap(jon.A, 'break', wall('2027-03-28 01:00'));
    expect(await stage.stints(jon.A)).toEqual([]);
    stage.provider = null;
    await stage.tap(jon.A, 'back', wall('2027-03-28 01:30'));
    await stage.tap(jon.A, 'out', wall('2027-03-28 06:00'));
    expect((await stage.stints(jon.A)).map((stint) => said(stint['minutes']))).toEqual(['6:30']);
  });

  it('one that waited, on a database with a clock of its own, is not worked out from a guess', async () => {
    const stage = littleStage(builtProvider(), 'UTC');
    await stage.at(wall('2026-12-14 09:00'));
    const jon = await stage.person('Jon');
    stage.provider = broken;
    const id = await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
    stage.provider = null;
    await stage.at(wall('2026-12-14 11:07'));
    expect(stage.post('hours', 'tap', 'worked-out', 'post', { table: 'taps', row: String(id) }, { member: jon.A as number, person: 1, kind: 'in', on: '2026-12-14', before: '2026-12-13', after: '2026-12-15' })).toEqual({ rows: 0, refused: null });
    await stage.at(wall('2026-12-14 12:00'));
    await stage.tap(jon.A, 'out', wall('2026-12-14 12:00'));
    expect((await stage.stints(jon.A)).map((stint) => [stint['in_at'], said(stint['minutes'])])).toEqual([[wall('2026-12-14 09:00'), '3:00']]);
  });

  it('one worked out twice changes nothing the second time', async () => {
    const stage = littleStage(builtProvider());
    const jon = await stage.person('Jon');
    await stage.tap(jon.A, 'in', wall('2026-12-14 09:00'));
    const tap = (await stage.taps(jon.A))[0]!;
    await stage.tap(jon.A, 'out', wall('2026-12-14 12:00'));
    const before = JSON.stringify([stage.all('stints'), stage.all('stint_versions')]);
    stage.post('hours', 'tap', 'worked-out', 'post', { table: 'taps', row: String(tap['id']) }, { member: jon.A as number, person: 1, kind: 'in', on: '2026-12-14', before: '2026-12-13', after: '2026-12-15' }, 2);
    expect(JSON.stringify([stage.all('stints'), stage.all('stint_versions')])).toBe(before);
  });

  it('nothing a tap holds makes the file throw or refuse', async () => {
    const stage = littleStage(builtProvider());
    const jon = await stage.person('Jon');
    for (const [kind, at] of [['nap', '2026-12-14T09:00:00Z'], ['in', 'yesterday'], ['out', ''], ['in', '0000-00-00T00:00:00Z']] as const) {
      await stage.tap(jon.A, kind as 'in', at, { on: '2026-12-14' });
    }
    expect(live(await stage.stints(jon.A)).length).toBeLessThanOrEqual(1);
  });
});

describe('after the last day at work', () => {
  const ended = async (left: string | null, active: boolean) => {
    const stage = littleStage(builtProvider());
    const tom = await stage.person('Tom');
    return { stage, tom, end: () => Object.assign(stage.all('members').find((row) => row['id'] === tom.A)!, { active, left_on: left }) };
  };

  it('nothing new is pressed', async () => {
    for (const active of [true, false]) {
      const { stage, tom, end } = await ended('2026-12-14', active);
      end();
      await stage.at(wall('2026-12-15 09:00'));
      await expect(stage.tap(tom.A, 'in', wall('2026-12-15 09:00'))).rejects.toThrow();
      await expect(stage.tap(tom.A, 'in', wall('2026-12-15 08:00'), { via: 'phone', late: true })).rejects.toThrow();
      expect(await stage.stints(tom.A)).toEqual([]);
    }
  });

  it('what was pressed before it counts when it arrives', async () => {
    const { stage, tom, end } = await ended('2026-12-14', false);
    await stage.tap(tom.A, 'in', wall('2026-12-14 09:00'));
    end();
    await stage.at(wall('2026-12-15 11:00'));
    await stage.tap(tom.A, 'out', wall('2026-12-14 12:00'), { via: 'phone', late: true });
    expect((await stage.stints(tom.A)).map((stint) => said(stint['minutes']))).toEqual(['3:00']);
  });

  it('the way out of the last night counts', async () => {
    const { stage, tom, end } = await ended('2026-12-14', false);
    await stage.tap(tom.A, 'in', wall('2026-12-14 22:00'));
    end();
    await stage.at(wall('2026-12-15 02:00'));
    await stage.tap(tom.A, 'out', wall('2026-12-15 02:00'));
    expect((await stage.stints(tom.A)).map((stint) => [day(stint['day']), said(stint['minutes'])])).toEqual([['2026-12-14', '4:00']]);
  });
});

it('the thousandth day costs no more than the first: every read stays short', async () => {
  const stage = littleStage(builtProvider());
  const mia = await stage.person('Mia');
  // Three years, five days a week, four taps a day; most of it written as it would stand.
  const from = Date.parse('2024-01-01T00:00:00Z');
  for (let week = 0, id = 0; week < 156; week += 1) {
    const monday = new Date(from + week * 7 * 86_400_000).toISOString().slice(0, 10);
    stage.all('sheets').push({ id: week + 1, member_id: mia.A, person_id: 1, from_day: monday, to_day: new Date(Date.parse(monday) + 6 * 86_400_000).toISOString().slice(0, 10), state: 'approved', minutes: 0 });
    for (let one = 0; one < 5; one += 1) {
      const date = new Date(Date.parse(monday) + one * 86_400_000).toISOString().slice(0, 10);
      stage.all('stints').push({ id: week * 5 + one + 1, member_id: mia.A, person_id: 1, sheet_id: week + 1, tap_id: id + 1, began_on: date, day: date, in_at: wall(`${date} 09:00`), out_at: wall(`${date} 17:30`), break_minutes: 30, minutes: 480, state: 'done', version: 1 });
      for (const [kind, time] of [['in', '09:00'], ['break', '12:00'], ['back', '12:30'], ['out', '17:30']] as const) stage.all('taps').push({ id: (id += 1), member_id: mia.A, person_id: 1, kind, said_at: wall(`${date} ${time}`), said_on: date, via: 'tablet' });
    }
  }
  expect(stage.all('taps').length).toBe(3120);
  await stage.tap(mia.A, 'in', wall('2026-12-28 09:00'));
  await stage.tap(mia.A, 'out', wall('2026-12-28 12:00'));
  const last = live(await stage.stints(mia.A)).at(-1)!;
  expect([day(last['day']), said(last['minutes']), yes(last['corrected'])]).toEqual(['2026-12-28', '3:00', false]);
  const { sheets, ...rest } = stage.widest;
  for (const [read, rows] of Object.entries(rest)) expect(rows, read).toBeLessThanOrEqual(40);
  // One row for each week and month's end: about sixty-four a year.
  expect(sheets).toBeLessThanOrEqual(200);
});
