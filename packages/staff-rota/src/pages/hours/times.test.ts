/** Times somebody types, in the nights the clocks change too, and what taps alone would say. */
import { describe, expect, it } from 'vitest';

import { wall } from '../../cases/stage.ts';
import { goesFrom, goesOn } from '../../shared/keeping.ts';
import { addDays, dayNumber, dayOf } from '../../shared/time.ts';
import { loadOld } from './old-hours/old.ts';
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
    people: [{ id: 1, short_name: 'Ada', user_id: 'u-1' }, { id: 2, short_name: 'Bo', user_id: null }],
    sheets: [['1', '2025-05-26', '2025-05-31', 480], ['1', '2025-06-01', '2025-06-01', 60], ['2', '2025-05-26', '2025-05-31', 300], ['1', '2027-05-31', '2027-05-31', 420]].map(([person, from, to, minutes], i) => ({ id: i + 1, person_id: person, member_id: person, from_day: from, to_day: to, minutes, state: 'approved', questions: 0, running: 0 })),
  };
  const read = (settings: Record<string, unknown>, now: string) => loadOld({ list: async (table) => (table === 'settings' ? [{ id: 1, keep_years: 2, ...settings }] : (rows[table] ?? [])) as never }, Date.parse(now));

  it('go on the day after so many years, and never before a week after somebody said yes', async () => {
    const unsaid = await read({}, '2027-05-31T22:30:00Z');
    expect([unsaid.keep, unsaid.agreed, unsaid.inForce]).toEqual([2, null, false]);
    // Nobody has said yes: the days are those they would go on if somebody did today.
    expect(unsaid.next).toEqual([
      { personId: '1', name: 'Ada', from: '2025-05-26', to: '2025-06-01', weeks: 2, minutes: 540, on: '2027-06-08' },
      { personId: '2', name: 'Bo', from: '2025-05-26', to: '2025-05-31', weeks: 1, minutes: 300, on: '2027-06-08' },
    ]);
    expect(unsaid.years).toEqual([{ year: '2025', people: 2, minutes: 840, goes: ['2027-06-08', '2027-06-08'] }, { year: '2027', people: 1, minutes: 420, goes: ['2029-06-01', '2029-06-01'] }]);
    const said = await read({ keep_agreed: 2, keep_agreed_by: 'u-1', keep_agreed_at: '2027-01-04T09:00:00.000Z' }, '2027-05-20T10:00:00Z');
    expect([said.inForce, said.agreed?.who, said.next.map((one) => [one.name, one.to, one.on])]).toEqual([true, 'Ada', [['Ada', '2025-05-31', '2027-06-01'], ['Bo', '2025-05-31', '2027-06-01'], ['Ada', '2025-06-01', '2027-06-02']]]);
  });

  it('a yes is to the years that were set: with others nothing goes', async () => {
    const other = await read({ keep_years: 3, keep_agreed: 2, keep_agreed_at: '2027-01-04T09:00:00.000Z' }, '2027-05-20T10:00:00Z');
    expect([other.agreed?.years, other.inForce, other.next]).toEqual([2, false, []]);
  });

  it('the day is the first on which Adminium’s calendar has the years behind it', () => {
    expect([goesFrom('2027-05-31', 2), goesFrom('2027-12-31', 3), goesFrom('2028-02-28', 2), goesFrom('2026-02-28', 2)]).toEqual(['2029-06-01', '2031-01-01', '2030-03-01', '2028-03-01']);
    expect([goesOn('2025-05-31', 2, '2027-05-30'), goesOn('2025-05-31', 2, '2027-01-04')]).toEqual(['2027-06-07', '2027-06-01']);
    // Against the rule itself: removed in the first night whose cutoff, so many years back, is past the day.
    const cutoff = (day: string, years: number): string => {
      const [y, m, d] = day.split('-').map(Number) as [number, number, number];
      const last = new Date(Date.UTC(y - years, m, 0)).getUTCDate();
      return new Date(Date.UTC(y - years, m - 1, Math.min(d, last))).toISOString().slice(0, 10);
    };
    for (let kept = dayNumber('2026-01-01'); kept < dayNumber('2030-01-01'); kept += 1) {
      for (const years of [2, 3, 4]) {
        const goes = goesFrom(dayOf(kept), years);
        expect(dayOf(kept) < cutoff(goes, years), goes).toBe(true);
        expect(dayOf(kept) < cutoff(addDays(goes, -1), years), goes).toBe(false);
      }
    }
  });
});
