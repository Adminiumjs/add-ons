/**
 * The sample holds on every day of the year, at any hour and in any zone, and
 * says what the clock itself would have said: its hours are compared with
 * those the ledger makes of its taps.
 */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';

import { Kernel, type Row } from '../demo/kernel.ts';
import { TABLES } from '../src/manifest/index.ts';
import type { Doc } from '../src/manifest/words.ts';
import { loadOpen, loadSetUp } from '../src/pages/hours/data.ts';
import { questionsIn } from '../src/pages/hours/questions.ts';
import { addDays, dayAt, momentOf, weekday, weekOf } from '../src/shared/time.ts';
import { buildSample } from './bundle.ts';
import { resolveSample, type Rows } from './resolve.ts';
import { TARGET, written } from './write.mjs';

const bundle = buildSample();
const HOUR = 3_600_000;
const ZONES = ['Europe/Berlin', 'America/Los_Angeles', 'Asia/Shanghai', 'Pacific/Auckland', 'UTC'] as const;
const FIRST = Date.parse('2027-01-01T00:30:00Z');
const on = (now: number, zone: string, locale = 'en-US'): Rows => resolveSample(bundle, { now, zone, locale });
const nobody = { id: 'tablet', roles: [] };

/** These take long: the runner is let in between, so that it knows the test is alive. */
const breath = (): Promise<void> => new Promise((done) => setImmediate(done));

// These tests compute for seconds without a pause. Vitest gives up on a file that leaves its messages unread for a minute,
// which a slow machine reaches: so each test is followed by a moment in which they are read.
afterEach(() => new Promise((go) => setTimeout(go, 10)));

describe('the sample', () => {
  it('is the file that is shipped', () => {
    expect(readFileSync(TARGET, 'utf8')).toBe(written(bundle));
  });

  it('names only columns there are, and only states that are known', () => {
    for (const { ref, rows } of bundle.tables) {
      const columns = TABLES.find((one) => one['ref'] === ref)!['columns'] as Doc[];
      for (const row of rows) for (const name of Object.keys(row)) if (!name.startsWith('@')) expect(columns.some((one) => one['ref'] === name), `${ref}.${name}`).toBe(true);
    }
  });

  it('can be added on any day for two years, at any hour, in any zone', async () => {
    for (let days = 0; days < 731; days += 1) {
      if (days % 30 === 0) await breath();
      const zone = ZONES[days % ZONES.length]!;
      const now = FIRST + (days * 24 + ((days * 7) % 24)) * HOUR;
      const rows = on(now, zone);
      const today = dayAt(zone, now)!;
      // The week it is added in is the third of the four, on a Monday as on a Sunday.
      expect(rows['weeks']!.map((one) => one['week_of'])).toEqual([-14, -14, -7, -7, 0, 0, 7, 7].map((off) => addDays(weekOf(today), off)));
      for (const row of rows['taps']!) expect(momentOf(row['said_at'])!, `a tap of ${String(row['said_at'])} on ${today}`).toBeLessThanOrEqual(now);
      for (const row of rows['stints']!) {
        if (row['out_at'] !== undefined) expect(momentOf(row['out_at'])!).toBeGreaterThan(momentOf(row['in_at'])!);
        if (row['state'] === 'running') expect(now - momentOf(row['in_at'])!).toBeLessThan(11 * HOUR);
      }
      for (const row of rows['corrections']!) expect(momentOf(row['created_at'])!).toBeLessThanOrEqual(now + 24 * HOUR);
      // Nobody is asked about a shift that has begun.
      for (const row of rows['requests']!) if (row['state'] !== 'over') expect(momentOf(rows['shifts']!.find((one) => one['id'] === row['shift_id'])!['starts_at'])!).toBeGreaterThan(now);
    }
  });

  it('always has something to do: requests, questions, a week to approve, one to send to payroll, one to publish', async () => {
    for (let days = 0; days < 366; days += 1) {
      if (days % 30 === 0) await breath();
      const rows = on(FIRST + days * 24 * HOUR + (days % 24) * HOUR, 'Europe/Berlin');
      expect(rows['requests']!.filter((one) => ['asked', 'agreed'].includes(String(one['state']))).length).toBeGreaterThanOrEqual(3);
      expect(rows['stints']!.filter((one) => one['state'] === 'asks').length).toBe(2);
      expect(rows['corrections']!.filter((one) => one['state'] === 'asked').length).toBe(2);
      expect(new Set(rows['sheets']!.map((one) => one['state']))).toEqual(new Set(['open', 'approved']));
      expect(rows['weeks']!.filter((one) => one['state'] === 'draft').length).toBe(1);
    }
  });

  it('asks what it means to ask, and nothing else', async () => {
    const planner = { id: 'planner', roles: ['planner'] };
    for (let days = 0; days < 366; days += 5) {
      await breath();
      const now = FIRST + (days * 24 + ((days * 7) % 24)) * HOUR;
      // Adminium says "made now" wherever a row does not say when.
      const made = Object.fromEntries(Object.entries(on(now, 'Europe/Berlin')).map(([ref, rows]) => [ref, rows.map((row) => ({ created_at: new Date(now).toISOString(), ...row }))]));
      const kernel = new Kernel(made, () => now, 'Europe/Berlin');
      const ports = { list: async (table: string, filter: readonly { column: string; op: string; value?: unknown }[] = []) => kernel.list(planner, table, { filter, pageSize: 10_000 }).rows };
      const setUp = await loadSetUp(ports, { userId: planner.id, planner: true });
      const { questions } = questionsIn(setUp, setUp.places, await loadOpen(ports, setUp, setUp.places, now), now);
      expect(questions.map((one) => one.kind).sort(), new Date(now).toISOString()).toEqual(['asked', 'asked', 'break', 'doubt', 'forgot', 'forgot', 'rule', 'unclocked']);
      // Two days that came late are one question.
      expect(questions.flatMap((one) => (one.kind === 'doubt' ? [one.stays.length, one.doubt.noShift] : one.kind === 'unclocked' ? [one.shifts.length] : [])).sort()).toEqual([1, 2, false]);
    }
  });

  const day = FIRST - ((weekday('2027-01-01') + 7) % 7) * 24 * HOUR;
  const moments = [
    ...[0, 1, 2, 3, 4, 5, 6].map((dow) => [day + (7 + dow) * 24 * HOUR + ((dow * 5 + 9) % 24) * HOUR, 'Europe/Berlin'] as const),
    // Around the days the clocks change, and the turn of a year.
    ...['2027-03-28T10:15:00Z', '2027-03-30T12:20:00Z', '2027-10-31T09:40:00Z', '2027-11-02T04:10:00Z', '2027-12-31T23:20:00Z', '2028-02-29T11:07:00Z'].map((at) => [Date.parse(at), 'Europe/Berlin'] as const),
    [Date.parse('2027-03-16T17:03:00Z'), 'America/Los_Angeles'] as const,
    [Date.parse('2027-04-05T01:30:00Z'), 'Pacific/Auckland'] as const,
    [Date.parse('2027-06-09T05:45:00Z'), 'Asia/Shanghai'] as const,
  ];
  // One test a moment: each replays every tap of the sample.
  it.each(moments.map(([now, zone]) => [new Date(now).toISOString(), zone, now] as const))('says the hours the ledger makes of its taps: %s, %s', async (_said, zone, now) => {
    await breath();
    const rows = on(now, zone);
    let clock = 0;
    const { taps, sheets: _sheets, stints, corrections, stint_versions: versions, ...rest } = rows;
    const members = rest['members']!.map(({ clock_state: _state, since: _since, ask_at: _ask, ...one }) => one);
    const real = new Kernel({ ...rest, members } as Rows, () => clock, zone);
    const byTap = new Map<unknown, unknown>();
    for (const tap of [...taps!].sort((a, b) => String(a['received_at']).localeCompare(String(b['received_at'])))) {
      const { id, ...values } = tap;
      clock = momentOf(tap['received_at'])!;
      real.tick();
      byTap.set(real.add(nobody, 'taps', { ...values, via: 'tablet' })['id'], id);
    }
    clock = now;
    real.tick();
    const seen = (row: Row): unknown[] => [row['member_id'], row['shift_id'] ?? null, row['day'], row['began_on'], momentOf(row['in_at']), momentOf(row['out_at'] ?? null), Number(row['break_minutes'] ?? 0), momentOf(row['break_since'] ?? null), Number(row['minutes'] ?? 0), row['no_break_seen'] === true, row['state'], row['question'] ?? null];
    const wanted = new Set(taps!.map((one) => one['id']));
    const fixed = corrections!.filter((one) => one['state'] === 'applied').map((one) => one['stint_id']);
    const said = stints!.filter((one) => wanted.has(one['tap_id'] as number) && !fixed.includes(one['id']!));
    for (const stint of said) {
      const made = real.tables['stints']!.find((one) => byTap.get(one['tap_id']) === stint['tap_id']);
      expect(made, `the stay of tap ${String(stint['tap_id'])}, ${new Date(now).toISOString()} ${zone}`).toBeDefined();
      expect(seen(stint as Row), `${new Date(now).toISOString()} ${zone}`).toEqual(seen(made!));
    }
    expect(real.tables['stints']!.filter((one) => one['state'] !== 'void').length, `as many stays, ${new Date(now).toISOString()} ${zone}`).toBe(said.length + fixed.length);
    // What was corrected: the first version is the taps', the second what the correction says.
    for (const id of fixed) {
      const [first, second] = versions!.filter((one) => one['stint_id'] === id);
      const made = real.tables['stints']!.find((one) => byTap.get(one['tap_id']) === stints!.find((stint) => stint['id'] === id)!['tap_id'])!;
      expect(first!['minutes']).toBe(made['minutes']);
      const { id: _id, state: _state, stint_id: _stint, decided_at: _at, ...asked } = corrections!.find((one) => one['stint_id'] === id)!;
      const row = real.add(nobody, 'corrections', { ...asked, stint_id: made['id'] ?? null } as Row);
      Object.assign(row, { state: 'applied' });
      real.ask('hours', 'correct', 'applied', { table: 'corrections', row: String(row['id']) }, { member: row['member_id']!, person: row['person_id']!, stint: made['id']!, what: 'times', day: row['day']!, came: row['in_at']!, left: row['out_at']!, pause: row['break_minutes']!, why: row['reason']! }, true);
      expect(second!['minutes']).toBe(made['minutes']);
      expect(made['version']).toBe(2);
    }
  });

  it('says every made-up word in all eight languages', () => {
    const texts = (locale: string): string[] => [...on(FIRST, 'UTC', locale)['jobs']!, ...on(FIRST, 'UTC', locale)['shift_templates']!].map((one) => String(one['name']));
    const english = texts('en-US');
    for (const locale of ['de-DE', 'fr-FR', 'cs-CZ', 'da-DK', 'ar-EG', 'zh-CN', 'zh-TW']) expect(texts(locale).filter((one, index) => one === english[index] && !one.startsWith('Café')), locale).toEqual([]);
  });
});
