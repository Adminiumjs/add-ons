/** Times somebody types, in the nights the clocks change too, and what taps alone would say. */
import { describe, expect, it } from 'vitest';

import { wall } from '../../cases/stage.ts';
import { loadOld, goesFrom } from './old-hours/old.ts';
import { lastBefore, nearestTo, nextAfter, problemIn, readTyped, type Typed } from './typed.ts';
import { clockMoved, lengthIf } from './work.ts';

const ZONE = 'Europe/Berlin';
const at = (text: string): number => Date.parse(wall(text));
const HOUR = 3_600_000;
const typed = (more: Partial<Typed>): Typed => ({ day: '2027-06-08', zone: ZONE, inAt: null, outAt: null, inText: '', outText: '', ...more });

describe('times somebody types', () => {
  it('an end is the next such time after the beginning: the same day, or the next', () => {
    expect(nextAfter(ZONE, at('2027-06-08 08:00'), '16:30')).toBe(at('2027-06-08 16:30'));
    expect(nextAfter(ZONE, at('2027-06-08 22:00'), '06:00')).toBe(at('2027-06-09 06:00'));
    expect(lastBefore(ZONE, at('2027-06-09 06:00'), '22:00')).toBe(at('2027-06-08 22:00'));
    // Moved back over midnight, it is the evening before and not the evening after.
    expect(nearestTo(ZONE, at('2027-06-09 00:10'), '23:50')).toBe(at('2027-06-08 23:50'));
  });

  it('the night the clocks go forward has seven hours from ten to six, the other one nine', () => {
    expect(nextAfter(ZONE, at('2027-03-27 22:00'), '06:00') - at('2027-03-27 22:00')).toBe(7 * HOUR);
    expect(nextAfter(ZONE, at('2027-10-30 22:00'), '06:00') - at('2027-10-30 22:00')).toBe(9 * HOUR);
    expect([clockMoved(ZONE, at('2027-03-27 22:00'), at('2027-03-28 06:00')), clockMoved(ZONE, at('2027-10-30 22:00'), at('2027-10-31 06:00')), clockMoved(ZONE, at('2027-06-08 22:00'), at('2027-06-09 06:00'))]).toEqual([1, -1, 0]);
  });

  it('a time nobody touched stays the moment it was, in the hour that is there twice too', () => {
    const second = at('2027-10-31 02:30') + HOUR;
    const read = readTyped(typed({ day: '2027-10-30', inAt: at('2027-10-30 22:00') + 41_000, outAt: second, inText: '22:00', outText: '02:30' }));
    expect(read).toEqual({ inAt: at('2027-10-30 22:00') + 41_000, outAt: second });
  });

  it('hours nobody clocked stand on the day they are written for', () => {
    expect(readTyped(typed({ inText: '22:00', outText: '6:00' }))).toEqual({ inAt: at('2027-06-08 22:00'), outAt: at('2027-06-09 06:00') });
    expect([readTyped(typed({ inText: 'soon', outText: '6:00' })), readTyped(typed({ inText: '8:00', outText: '' }))]).toEqual(['in', 'out']);
  });

  it('nothing that is still to come, and nothing shorter than its break', () => {
    const times = { inAt: at('2027-06-08 08:00'), outAt: at('2027-06-08 12:00') };
    expect([problemIn(times, 30, at('2027-06-08 18:00')), problemIn(times, 30, at('2027-06-08 11:00')), problemIn(times, 240, at('2027-06-08 18:00')), problemIn(times, null, at('2027-06-08 18:00'))]).toEqual([null, 'later', 'break', 'break']);
  });
});

it('a length shown before a save is worked out as the ledger does', () => {
  const setUp = { reader: { userId: '1', planner: true }, settings: {}, places: [], members: [] };
  expect(lengthIf(setUp, '1', '2027-06-08', at('2027-06-08 08:00') + 50_000, at('2027-06-08 16:30') + 10_000, 30)).toEqual({ minutes: 480, noBreak: false });
  expect(lengthIf(setUp, '1', '2027-06-08', at('2027-06-08 08:00'), at('2027-06-08 16:30'), 0)).toMatchObject({ noBreak: true });
});

describe('old hours', () => {
  const rows: Record<string, Record<string, unknown>[]> = {
    settings: [{ id: 1, keep_years: 2 }],
    places: [{ id: 1, time_zone: ZONE }],
    sheets: [['1', '2025-05-26', '2025-05-31', 480], ['1', '2025-06-01', '2025-06-01', 60], ['2', '2025-05-26', '2025-05-31', 300], ['1', '2027-05-31', '2027-05-31', 420]].map(([person, from, to, minutes], i) => ({ id: i + 1, person_id: person, member_id: person, from_day: from, to_day: to, minutes, state: 'approved', questions: 0, running: 0 })),
  };
  it('whole months, by the day at the place', async () => {
    const read = await loadOld({ list: async (table) => rows[table] as never }, at('2027-06-01 00:30'));
    expect(read).toEqual({ keep: 2, before: '2025-06-01', people: 2, minutes: 780, years: [{ year: '2025', people: 2, minutes: 840, old: 780, last: '2025-06-01' }, { year: '2027', people: 1, minutes: 420, old: 0, last: '2027-05-31' }] });
    expect([goesFrom('2027-05-31', 2), goesFrom('2027-12-05', 3)]).toEqual(['2029-06-01', '2031-01-01']);
  });
});
