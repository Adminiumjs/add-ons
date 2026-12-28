/** Every warning, with the figures it must say; and what must stay quiet. */
import { describe, expect, it } from 'vitest';

import { workNumbers } from '../shared/numbers.ts';
import { addDays, dayBegins, HOUR, MINUTE, offsetAt } from '../shared/time.ts';
import { fullDaysBetween, PRESETS, RULES, warningsOf, type PlannedShift, type PresetKey, type WeekToCheck } from './index.ts';

const ZONE = 'Europe/Berlin';
/** A time on the place's clock, as a moment. */
const at = (day: string, time: string): number => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const asUtc = dayBegins('UTC', day) + h * HOUR + m * MINUTE;
  const guess = asUtc - (offsetAt(ZONE, asUtc) ?? 0) * MINUTE;
  return asUtc - (offsetAt(ZONE, guess) ?? 0) * MINUTE;
};
let made = 0;
const shift = (personId: string | null, day: string, from: string, to: string, breakMinutes = 0, more: Partial<PlannedShift> = {}): PlannedShift => {
  made += 1;
  return { id: `s${String(made)}`, memberId: personId, personId, day, zone: ZONE, startsAt: at(day, from), endsAt: at(to <= from ? addDays(day, 1) : day, to), breakMinutes, jobId: 'bar', placeId: 'A', ...more };
};
const MON = '2027-06-14';
const [TUE, WED, THU, FRI, SAT, SUN] = [1, 2, 3, 4, 5, 6].map((n) => addDays(MON, n)) as [string, string, string, string, string, string];
const judge = (shifts: readonly PlannedShift[], more: Partial<WeekToCheck> = {}, preset: PresetKey = 'de', young: readonly string[] = []) =>
  warningsOf({ shifts, from: MON, to: SUN, numbersOf: (person) => workNumbers(PRESETS[preset], young.includes(person)), ...more });
const said = (...args: Parameters<typeof judge>) => judge(...args).map((one) => [one.rule, one.values]);

describe('hours, breaks and rest', () => {
  it('an ordinary week says nothing', () => {
    expect(said([MON, TUE, WED, THU, FRI].map((day) => shift('lena', day, '06:00', '14:30', 30)))).toEqual([]);
  });
  it('a day over eight hours, and one over ten', () => {
    expect(said([shift('a', MON, '08:00', '17:00', 30)])).toEqual([['day', { is: 510, set: 480 }]]);
    const [most] = judge([shift('a', MON, '08:00', '19:15', 45)]);
    expect([most!.rule, most!.level, most!.values]).toEqual(['dayMost', 'red', { is: 630, set: 600 }]);
  });
  it('two shifts of one day are one day of work, and what lies between them is a break', () => {
    expect(said([shift('a', MON, '06:00', '10:00'), shift('a', MON, '12:00', '17:00')])).toEqual([['day', { is: 540, set: 480 }]]);
  });
  it('a break too short for the length: six hours exactly need none', () => {
    expect(said([shift('a', MON, '08:00', '14:00')])).toEqual([]);
    expect(said([shift('a', MON, '08:00', '14:30')])).toEqual([['break', { is: 0, set: 30, after: 360 }]]);
    expect(said([shift('a', MON, '08:00', '18:00', 30)])).toEqual([['day', { is: 570, set: 480 }], ['break', { is: 30, set: 45, after: 540 }]]);
  });
  it('rest names both shifts and both numbers, over midnight too', () => {
    const [late, early] = [shift('jon', THU, '14:00', '20:00'), shift('jon', FRI, '04:00', '10:00')];
    const [rest] = judge([early, late]);
    expect([rest!.rule, rest!.day, rest!.until, rest!.values, rest!.shiftIds]).toEqual(['rest', THU, FRI, { is: 480, set: 660 }, [late.id, early.id]]);
    expect(said([shift('jon', THU, '18:00', '02:00', 30), shift('jon', FRI, '12:00', '18:00')])).toEqual([['rest', { is: 600, set: 660 }]]);
    expect(said([shift('jon', THU, '18:00', '01:00', 30), shift('jon', FRI, '12:00', '18:00')])).toEqual([]);
  });
  it('rest reaches over both edges of the week and over places', () => {
    const before = shift('a', addDays(MON, -1), '16:00', '22:00', 0, { placeId: 'B' });
    expect(said([before, shift('a', MON, '06:00', '12:00')])).toEqual([['rest', { is: 480, set: 660 }]]);
    expect(said([shift('a', SUN, '16:00', '22:00'), shift('a', addDays(SUN, 1), '06:00', '12:00')])).toEqual([['rest', { is: 480, set: 660 }]]);
    // Two days beside this week are not this week's.
    expect(said([shift('a', addDays(MON, -2), '16:00', '22:00'), shift('a', addDays(MON, -1), '06:00', '12:00'), shift('a', TUE, '06:00', '12:00')])).toEqual([]);
  });
  it('the night the clocks change is as long as it is', () => {
    const [forward, back] = ['2027-03-27', '2027-10-30'];
    const long = (day: string) => warningsOf({ shifts: [shift('a', day, '22:00', '07:00', 30)], from: day, to: day, numbersOf: () => workNumbers(PRESETS.de, false) }).map((one) => [one.rule, one.values['is']]);
    // Nine hours on the clock: eight in March, ten in October.
    expect(long(forward)).toEqual([]);
    expect(long(back)).toEqual([['day', 570], ['break', 30]]);
    const rest = (day: string) => warningsOf({ shifts: [shift('a', day, '14:00', '20:00'), shift('a', addDays(day, 1), '07:00', '12:00')], from: day, to: addDays(day, 1), numbersOf: () => workNumbers(PRESETS.de, false) }).map((one) => [one.rule, one.values['is']]);
    expect(rest(forward)).toEqual([['rest', 600]]);
    expect(rest(back)).toEqual([]);
  });
  it('a week over 48 hours counts every place, and the same sum is the same warning', () => {
    const week = (id: string) => [MON, TUE, WED, THU, FRI, SAT].map((day, i) => shift('kai', day, '06:00', '14:30', 0, { placeId: i === 0 ? 'B' : 'A', id: `${id}${String(i)}` }));
    const one = judge(week('x')).filter((warning) => warning.rule === 'week');
    expect(one.map((warning) => warning.values)).toEqual([{ is: 3060, set: 2880 }]);
    expect(judge(week('y')).find((warning) => warning.rule === 'week')!.key).toBe(one[0]!.key);
  });
});

describe('under 18', () => {
  it('has its own hours, breaks, rest and times of day', () => {
    expect(said([shift('ben', THU, '16:30', '20:30')], {}, 'de', ['ben'])).toEqual([['youngUntil', { is: '20:30', set: '20:00' }]]);
    expect(said([shift('ben', THU, '05:30', '09:30')], {}, 'de', ['ben'])).toEqual([['youngFrom', { is: '05:30', set: '06:00' }]]);
    expect(said([shift('ben', THU, '08:00', '13:00')], {}, 'de', ['ben'])).toEqual([['break', { is: 0, set: 30, after: 270 }]]);
    expect(said([shift('ben', THU, '08:00', '19:00', 180)], {}, 'de', ['ben'])).toEqual([['dayWithBreaks', { is: 660, set: 600 }]]);
    expect(said([shift('ben', THU, '14:00', '18:00'), shift('ben', FRI, '06:00', '10:00')], {}, 'de', ['ben'])).toEqual([]);
    expect(said([shift('ben', THU, '16:00', '19:00'), shift('ben', FRI, '06:00', '10:00')], {}, 'de', ['ben'])).toEqual([['rest', { is: 660, set: 720 }]]);
  });
  it('a night is after the time allowed, whatever the clock says at its end', () => {
    expect(said([shift('ben', THU, '19:00', '01:00')], {}, 'de', ['ben']).filter(([rule]) => rule === 'youngUntil')).toEqual([['youngUntil', { is: '01:00', set: '20:00' }]]);
  });
  it('six days are one too many', () => {
    expect(said([MON, TUE, WED, THU, FRI, SAT].map((day) => shift('ben', day, '08:00', '12:00')), {}, 'de', ['ben'])).toEqual([['weekDays', { is: 6, set: 5 }]]);
  });
});

describe('what stands against a shift', () => {
  it('away is one warning for all its days, and half a day is half a day', () => {
    const shifts = [MON, TUE, WED, THU].map((day) => shift('nora', day, '10:00', '16:00'));
    const [away, ...more] = judge(shifts, { away: [{ personId: 'nora', first: '2027-06-07', last: WED }] });
    expect([away!.rule, away!.day, away!.until, away!.values, more]).toEqual(['away', MON, WED, { shifts: 3 }, []]);
    const half = (from: string, to: string) => said([shift('nora', WED, from, to)], { away: [{ personId: 'nora', first: MON, last: WED, lastPart: 'am' }] }).length;
    expect([half('13:00', '18:00'), half('10:00', '14:00'), half('12:00', '18:00')]).toEqual([0, 1, 0]);
    // A night that runs into the first day away.
    expect(said([shift('nora', TUE, '22:00', '06:00', 30)], { away: [{ personId: 'nora', first: WED, last: WED }] }).map(([rule]) => rule)).toEqual(['away']);
    expect(said([shift('nora', TUE, '16:00', '00:00', 30)], { away: [{ personId: 'nora', first: WED, last: WED }] })).toEqual([]);
  });
  it('cannot work: every Wednesday evening, until a day', () => {
    const cannot = [{ personId: 'tom', weekday: 2, from: '18:00', to: '22:00', until: WED }];
    const quiet = (day: string, from: string, to: string) => said([shift('tom', day, from, to)], { cannot }).length;
    expect([quiet(WED, '14:00', '20:00'), quiet(WED, '12:00', '18:00'), quiet(THU, '14:00', '20:00'), quiet(addDays(WED, 7), '14:00', '20:00')]).toEqual([1, 0, 0, 0]);
    expect(said([shift('tom', FRI, '14:00', '20:00')], { cannot: [{ personId: 'tom', day: FRI }] })).toEqual([['cannot', {}]]);
  });
  it('two at once, untrained, and somebody who has left', () => {
    const [twice] = judge([shift('mia', FRI, '08:00', '14:00', 0, { placeId: 'B' }), shift('mia', FRI, '12:00', '16:00')]);
    expect([twice!.rule, twice!.level]).toEqual(['twice', 'red']);
    expect(said([shift('mia', FRI, '08:00', '12:00'), shift('mia', FRI, '12:00', '14:00')])).toEqual([]);
    expect(said([shift('viktor', FRI, '08:00', '12:00'), shift('viktor', SAT, '08:00', '12:00')], { trained: () => false })).toEqual([['untrained', { job: 'bar' }]]);
    expect(said([shift('ali', TUE, '08:00', '12:00'), shift('ali', THU, '08:00', '12:00')], { leftOn: () => WED })).toEqual([['left', { shifts: 1 }]]);
  });
  it('told too late counts the full days between, once for the whole week', () => {
    expect([fullDaysBetween('2027-06-09', MON), fullDaysBetween('2027-06-10', MON), fullDaysBetween(MON, MON)]).toEqual([4, 3, 0]);
    const shifts = ['a', 'b', 'c'].map((who) => shift(who, MON, '08:00', '12:00'));
    expect(said(shifts, { notice: { days: 4, toldOn: () => '2027-06-09' } })).toEqual([]);
    expect(said(shifts, { notice: { days: 4, toldOn: () => '2027-06-10' } })).toEqual([['late', { is: 3, set: 4 }]]);
    expect(said(shifts, { notice: { days: 4, toldOn: () => '2027-06-10', each: true } }).length).toBe(3);
    expect(said(shifts, { notice: { days: PRESETS.uk['notice_days'] as number, toldOn: () => MON } })).toEqual([]);
  });
  it('a Sunday without a day off in the six days after it', () => {
    const sunday = shift('a', addDays(MON, -1), '10:00', '14:00');
    const after = (days: readonly string[]) => said([sunday, ...days.map((day) => shift('a', day, '14:00', '18:00'))], { sundays: true });
    expect(after([MON, TUE, WED, THU, FRI, SAT])).toEqual([['sunday', {}]]);
    expect(after([MON, TUE, WED, FRI, SAT])).toEqual([]);
  });
  it('nobody on it, nothing to warn about', () => {
    expect(said([shift(null, MON, '00:00', '23:00')])).toEqual([]);
  });
});

describe('hours really worked', () => {
  const worked = (shifts: readonly PlannedShift[]) => said(shifts, { worked: true, away: [{ personId: 'a', first: MON, last: SUN }], trained: () => false });
  it('a clean week that went long: 10:10 and a rest of 8:45', () => {
    const breaks = [[at(MON, '18:00'), at(MON, '18:45')]] as const;
    expect(worked([shift('a', MON, '13:15', '00:10', 45, { breaks }), shift('a', TUE, '08:55', '12:00', 0, { breaks: [] })])).toEqual([['dayMost', { is: 610, set: 600 }], ['rest', { is: 525, set: 660 }]]);
  });
  it('three short breaks are none, and a break after seven hours came too late', () => {
    const short = [['10:00', '10:10'], ['12:00', '12:10'], ['14:00', '14:10']].map(([a, b]) => [at(MON, a!), at(MON, b!)] as const);
    expect(worked([shift('a', MON, '09:00', '16:00', 30, { breaks: short })])).toEqual([['break', { is: 0, set: 30, after: 360 }], ['unbroken', { is: 420, set: 360 }]]);
    expect(worked([shift('a', MON, '08:00', '16:30', 30, { breaks: [[at(MON, '15:00'), at(MON, '15:30')]] })])).toEqual([['unbroken', { is: 420, set: 360 }]]);
  });
  it('a few minutes over six hours are not asked about', () => {
    expect(worked([shift('a', MON, '08:00', '14:05', 0, { breaks: [] })])).toEqual([]);
    expect(worked([shift('a', MON, '08:00', '14:06', 0, { breaks: [] })]).length).toBe(2);
  });
});

describe('the two sets of numbers', () => {
  it('the same week under each: a break of 20 minutes, and nine hours a day', () => {
    const shifts = [shift('a', MON, '08:00', '17:20', 20)];
    expect(said(shifts).map(([rule]) => rule)).toEqual(['day', 'break']);
    expect(said(shifts, {}, 'uk')).toEqual([]);
  });
  it('set the same columns, all of them the settings’ own', async () => {
    const { SETUP } = await import('../manifest/tables/setup.ts');
    const columns = (SETUP.find((one) => one['ref'] === 'settings') as unknown as { columns: { ref: string }[] }).columns.map((one) => one.ref);
    expect(Object.keys(PRESETS.uk)).toEqual(Object.keys(PRESETS.de));
    expect(Object.keys(PRESETS.de).filter((name) => !columns.includes(name))).toEqual([]);
  });
  it('a key names its rule', () => {
    for (const warning of judge([shift('a', MON, '08:00', '19:15')])) expect(RULES.some((rule) => warning.key.startsWith(`${rule}|`))).toBe(true);
  });
});
