/** The days, the moments and the time zones, against the ones this machine knows. */
import { describe, expect, it } from 'vitest';

// @ts-expect-error a plain script, as `npm run zones` runs it
import { offsetBy } from '../../scripts/zones.mjs';
import { breakWanted, numberIn, workNumbers } from './numbers.ts';
import { addDays, dayAt, dayBegins, dayIn, dayNumber, dayOf, isoOf, momentOf, monthEnd, monthStart, offsetAt, weekday, weekOf } from './time.ts';
import { ZONES } from './zones.ts';

describe('days', () => {
  it('count as the calendar does, for eighty years', () => {
    for (let day = -3653; day < 29220; day += 1) {
      const text = new Date(day * 86_400_000).toISOString().slice(0, 10);
      expect(dayOf(day)).toBe(text);
      expect(dayNumber(text)).toBe(day);
      expect(weekday(text)).toBe((new Date(day * 86_400_000).getUTCDay() + 6) % 7);
    }
  });

  it('know the week and the month they are in', () => {
    expect([weekOf('2027-01-02'), weekOf('2027-01-02', 'sat'), weekOf('2027-01-02', 'sun')]).toEqual(['2026-12-28', '2027-01-02', '2026-12-27']);
    expect([monthStart('2027-02-14'), monthEnd('2027-02-14'), monthEnd('2028-02-01'), monthEnd('2026-12-31'), addDays('2026-12-31', 1)]).toEqual(['2027-02-01', '2027-02-28', '2028-02-29', '2026-12-31', '2027-01-01']);
  });
});

describe('moments', () => {
  it('are read in every form a row or a door gives them', () => {
    const at = Date.UTC(2026, 11, 28, 8, 30, 15, 120);
    for (const text of ['2026-12-28T08:30:15.120Z', '2026-12-28 08:30:15.120', '2026-12-28T09:30:15.120+01:00', '2026-12-28 03:30:15.120-05', '2026-12-28T14:00:15.120+0530']) expect(momentOf(text), text).toBe(at);
    expect(isoOf(at)).toBe('2026-12-28T08:30:15.120Z');
    for (const text of ['', 'yesterday', '2026-13-01T00:00:00Z', '2026-12-28', null, undefined, {}]) expect(momentOf(text)).toBeNull();
    expect([dayIn('2026-12-28T00:00:00.000Z'), dayIn('soon'), dayIn(null)]).toEqual(['2026-12-28', null, null]);
  });
});

describe('time zones', () => {
  it('are as far from UTC as this machine says, all year round', () => {
    const wrong: string[] = [];
    for (const [names] of ZONES) {
      const zone = names.split(' ')[0]!.replaceAll('~', '/');
      const real = offsetBy(zone) as (at: number) => number;
      for (let at = Date.UTC(2026, 0, 1); at < Date.UTC(2029, 0, 1); at += 5 * 86_400_000 + 3_600_000) if (offsetAt(zone, at) !== real(at)) wrong.push(`${zone} ${isoOf(at)}`);
    }
    // A country may change its clocks between two versions of a machine: `npm run zones` writes the list again.
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it('change their clocks to the minute', () => {
    for (const [zone, at, before, after] of [['Europe/Berlin', '2027-03-28T01:00:00Z', 60, 120], ['Europe/London', '2027-10-31T01:00:00Z', 60, 0], ['America/New_York', '2027-03-14T07:00:00Z', -300, -240]] as const) {
      expect([offsetAt(zone, momentOf(at)! - 60_000), offsetAt(zone, momentOf(at)!)]).toEqual([before, after]);
    }
    expect([offsetAt('Mars/Olympus', 0), offsetAt('', 0), dayAt('Mars/Olympus', 0)]).toEqual([null, null, null]);
    expect(['2027-03-28', '2027-03-29', '2027-10-31', '2027-11-01'].map((day) => isoOf(dayBegins('Europe/Berlin', day)).slice(0, 16))).toEqual(['2027-03-27T23:00', '2027-03-28T22:00', '2027-10-30T22:00', '2027-10-31T23:00']);
    expect(dayAt('Pacific/Auckland', momentOf('2026-12-31T11:00:00Z')!)).toBe('2027-01-01');
  });
});

describe('the numbers of a place', () => {
  it('are read as a database gives them, and an empty one is where a new install starts', () => {
    expect([numberIn({ a: '4.50' }, 'a', 1), numberIn({ a: '' }, 'a', 1), numberIn({ a: null }, 'a', 1), numberIn({}, 'a', 1), numberIn({ a: 0 }, 'a', 1), numberIn({ a: 'x' }, 'a', 1)]).toEqual([4.5, 1, 1, 1, 0, 1]);
    expect([workNumbers({}, false).between, workNumbers({}, true).between]).toEqual([null, { from: '06:00', to: '20:00' }]);
  });

  it('want a break over six hours and a longer one over nine, and sooner under 18', () => {
    const [grown, young] = [workNumbers({}, false), workNumbers({}, true)];
    expect([360, 361, 540, 541].map((minutes) => breakWanted(minutes, grown))).toEqual([0, 30, 30, 45]);
    expect([270, 271, 360, 361].map((minutes) => breakWanted(minutes, young))).toEqual([0, 30, 30, 60]);
  });
});
