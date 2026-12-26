/**
 * THE WARNINGS. One pure function over the shifts of some days as a page has
 * read them: no request, no clock, no database. A warning says which rule it
 * is about and with which numbers, and never stops anybody.
 *
 * The same code judges a week as it is planned and hours as they were worked
 * (`worked`): what cannot be known of a shift that has not been worked yet
 * (when its break was) is asked of worked hours only.
 *
 * The numbers come from `../shared/numbers.ts`, the days and zones from
 * `../shared/time.ts`: the same as the hours are worked out with, so a week
 * and its hours can never disagree about a break.
 */
import { breakCounted, breakWanted, type WorkNumbers } from '../shared/numbers.ts';
import { addDays, dayAt, dayNumber, MINUTE, minutesBetween, offsetAt, weekday } from '../shared/time.ts';

export { ADVICE_IS_NONE, PRESETS, type PresetKey } from './presets.ts';

/** A shift, or a stay really worked: the rules read both alike. */
export interface PlannedShift {
  id: string;
  memberId: string | null;
  personId: string | null;
  /** The place's own day, and its time zone: a person's two places may be in two. */
  day: string;
  zone: string;
  startsAt: number;
  endsAt: number;
  breakMinutes: number;
  jobId?: string | null;
  /** Where it is, to say so where a person has two places. */
  placeId?: string;
  /** Worked hours: when the breaks were, each from and to. */
  breaks?: readonly (readonly [number, number])[];
}

export const RULES = ['twice', 'busy', 'away', 'left', 'cannot', 'untrained', 'day', 'dayMost', 'dayWithBreaks', 'rest', 'break', 'unbroken', 'youngFrom', 'youngUntil', 'week', 'weekDays', 'sunday', 'late'] as const;
export type Rule = (typeof RULES)[number];

export interface Warning {
  /** The sentence it is, by its name. */
  rule: Rule;
  level: 'red' | 'amber';
  /** Whom it is about; null for one about the whole week. */
  personId: string | null;
  /** The day it is about, and the last one where it is about several. */
  day: string;
  until: string;
  shiftIds: readonly string[];
  /** What the sentence fills in: minutes, days or times of day. */
  values: Readonly<Record<string, string | number>>;
  /** The same warning with the same numbers has the same key: "I know" is kept by it, and a new number asks again. */
  key: string;
}

export interface Absence {
  personId: string;
  first: string;
  last: string;
  /** Half a day away: only the morning, or only the afternoon, of the first or the last day. */
  firstPart?: 'full' | 'am' | 'pm';
  lastPart?: 'full' | 'am' | 'pm';
  /** Away from this time on the first day, and until this one on the last. */
  from?: string;
  to?: string;
}

export interface CannotWork {
  personId: string;
  /** 0 for Monday to 6 for Sunday, or one day: with `until`, every day from it to that one. */
  weekday?: number;
  day?: string;
  from?: string;
  to?: string;
  /** The last day it holds. */
  until?: string;
}

export interface WeekToCheck {
  /** Everything known, the days before and after included: a rest reaches over the edge of a week. */
  shifts: readonly PlannedShift[];
  numbersOf: (personId: string, day: string) => WorkNumbers;
  /** The days asked about. Left out: every day there is a shift on. */
  from?: string;
  to?: string;
  /** The shifts asked about, where others are known too (another place's): those count for a sum or a rest, and are not warned of by themselves. */
  about?: (shift: PlannedShift) => boolean;
  /** Hours really worked, and not a week to come. */
  worked?: boolean;
  away?: readonly Absence[];
  cannot?: readonly CannotWork[];
  /** Whether the person of a shift has another one then that is not among these: all that is known of it is that it is there. */
  busy?: (shift: PlannedShift) => boolean;
  /** Whether somebody can do a job; left out, nobody is asked. */
  trained?: (shift: PlannedShift) => boolean;
  /** The day somebody stops working here, or `''` for somebody who does no longer. */
  leftOn?: (shift: PlannedShift) => string | null;
  /** When the people hear of these shifts, and the days of notice set. */
  notice?: { days: number; toldOn: (shift: PlannedShift) => string | null; /** One warning for each shift (a week that is out already), and not one for the whole week. */ each?: boolean };
  /** Sundays want a day off after them. */
  sundays?: boolean;
}

export const workedMinutes = (shift: PlannedShift): number => minutesBetween(shift.startsAt, shift.endsAt) - shift.breakMinutes;
const overlap = (a: PlannedShift, b: PlannedShift): boolean => a.startsAt < b.endsAt && b.startsAt < a.endsAt;
const two = (value: number): string => String(value).padStart(2, '0');

/** The time of day on the place's clock. */
export function clockAt(zone: string, at: number): string {
  const minutes = Math.floor(at / MINUTE) + (offsetAt(zone, at) ?? 0);
  const ofDay = ((minutes % 1440) + 1440) % 1440;
  return `${two(Math.floor(ofDay / 60))}:${two(ofDay % 60)}`;
}

/** Days lying whole between the day somebody hears of it and the day itself: what a term of notice counts. */
export const fullDaysBetween = (toldOn: string, day: string): number => Math.max(0, dayNumber(day) - dayNumber(toldOn) - 1);

/** The hours of a day somebody away is not there, as a part of the day: noon divides it. */
/** From when to when somebody is away on one of the days of an absence. */
export function awayOnDay(away: Omit<Absence, 'personId'>, day: string): [string, string] {
  const parts = [day === away.first ? away.firstPart : 'full', day === away.last ? away.lastPart : 'full'];
  const [from, to] = parts.includes('pm') ? ['12:00', '24:00'] : parts.includes('am') ? ['00:00', '12:00'] : ['00:00', '24:00'];
  return [day === away.first ? (away.from ?? from) : from, day === away.last ? (away.to ?? to) : to];
}

function awayThen(shift: PlannedShift, away: Absence): boolean {
  const lastDay = dayAt(shift.zone, shift.endsAt - 1) ?? shift.day;
  if (lastDay < away.first || shift.day > away.last) return false;
  const starts = clockAt(shift.zone, shift.startsAt);
  const ends = lastDay > shift.day ? '24:00' : clockAt(shift.zone, shift.endsAt - MINUTE);
  const touches = (day: string, from: string, to: string): boolean => {
    if (day === shift.day) return starts < to && ends >= from;
    if (day === lastDay) return from === '00:00' || clockAt(shift.zone, shift.endsAt - MINUTE) >= from;
    return true;
  };
  return (lastDay === shift.day ? [shift.day] : [shift.day, lastDay]).some((day) => day >= away.first && day <= away.last && touches(day, ...awayOnDay(away, day)));
}

function cannotThen(shift: PlannedShift, cannot: CannotWork): boolean {
  if (cannot.until !== undefined && shift.day > cannot.until) return false;
  if (cannot.day !== undefined ? shift.day < cannot.day || shift.day > (cannot.until ?? cannot.day) : cannot.weekday !== weekday(shift.day)) return false;
  const starts = clockAt(shift.zone, shift.startsAt);
  const overnight = dayAt(shift.zone, shift.endsAt - 1) !== shift.day;
  const ends = overnight ? '24:00' : clockAt(shift.zone, shift.endsAt - MINUTE);
  const from = cannot.from ?? '00:00';
  const to = cannot.to === undefined || cannot.to === '00:00' ? '24:00' : cannot.to;
  // "From 22:00 to 06:00" goes on past midnight: until the end of the day, as far as this day is concerned.
  return starts < (to <= from ? '24:00' : to) && ends >= from;
}

/** A break's pieces on a day with two shifts: what lies between them is time off too. */
function piecesOf(day: readonly PlannedShift[]): number[] {
  const pieces: number[] = [];
  day.forEach((shift, i) => {
    if (shift.breaks !== undefined) pieces.push(...shift.breaks.map(([from, to]) => minutesBetween(from, to)));
    else if (shift.breakMinutes > 0) pieces.push(shift.breakMinutes);
    const next = day[i + 1];
    if (next !== undefined && next.startsAt > shift.endsAt) pieces.push(minutesBetween(shift.endsAt, next.startsAt));
  });
  return pieces;
}

/** The longest time at work without a break long enough to count. */
function longestUnbroken(shift: PlannedShift, numbers: WorkNumbers): number {
  let longest = 0;
  let from = shift.startsAt;
  for (const [start, end] of [...(shift.breaks ?? [])].sort((a, b) => a[0] - b[0])) {
    if (minutesBetween(start, end) < numbers.breakPiece) continue;
    longest = Math.max(longest, minutesBetween(from, start));
    from = end;
  }
  return Math.max(longest, minutesBetween(from, shift.endsAt));
}

const HARD: readonly Rule[] = ['dayMost', 'twice', 'busy'];
/** About a sum over the week: the same sum made of other shifts is the same warning. */
const WHOLE_WEEK: readonly Rule[] = ['week', 'weekDays'];

export function warningsOf(week: WeekToCheck): readonly Warning[] {
  const out: Warning[] = [];
  const within = (day: string): boolean => (week.from === undefined || day >= week.from) && (week.to === undefined || day <= week.to);
  const asked = (shift: PlannedShift): boolean => within(shift.day) && (week.about === undefined || week.about(shift));
  const add = (rule: Rule, personId: string | null, shifts: readonly PlannedShift[], values: Warning['values'] = {}): void => {
    const days = shifts.map((shift) => shift.day).sort();
    const shiftIds = shifts.map((shift) => shift.id);
    const said = Object.entries(values).map(([name, value]) => `${name}=${String(value)}`).join(',');
    out.push({ rule, level: HARD.includes(rule) ? 'red' : 'amber', personId, day: days[0] ?? '', until: days.at(-1) ?? '', shiftIds, values, key: [rule, personId ?? '', WHOLE_WEEK.includes(rule) ? (week.from ?? '') : personId === null ? '' : [...shiftIds].sort().join('+'), said].join('|') });
  };

  const people = new Map<string, PlannedShift[]>();
  for (const shift of week.shifts) if (shift.personId !== null) people.set(shift.personId, [...(people.get(shift.personId) ?? []), shift]);

  for (const [personId, all] of people) {
    const shifts = [...all].sort((a, b) => a.startsAt - b.startsAt || a.endsAt - b.endsAt);
    const mine = shifts.filter(asked);
    if (mine.length === 0) continue;

    if (week.worked !== true) {
      // One absence is one warning, however many shifts lie in it.
      const absent = mine.filter((shift) => (week.away ?? []).some((away) => away.personId === personId && awayThen(shift, away)));
      if (absent.length > 0) add('away', personId, absent, { shifts: absent.length });
      const left = mine.filter((shift) => {
        const last = week.leftOn?.(shift) ?? null;
        return last !== null && shift.day > last;
      });
      if (left.length > 0) add('left', personId, left, { shifts: left.length });
      for (const shift of mine) if ((week.cannot ?? []).some((one) => one.personId === personId && cannotThen(shift, one))) add('cannot', personId, [shift]);
      const jobs = new Map<string, PlannedShift[]>();
      if (week.trained !== undefined) for (const shift of mine) if (shift.jobId !== undefined && shift.jobId !== null && !week.trained(shift)) jobs.set(shift.jobId, [...(jobs.get(shift.jobId) ?? []), shift]);
      for (const [job, untrained] of jobs) add('untrained', personId, untrained, { job });
    }

    // Two at once: the pair, whichever began first.
    shifts.forEach((shift, i) => {
      for (const other of shifts.slice(i + 1)) if (overlap(shift, other) && (asked(shift) || asked(other))) add('twice', personId, [shift, other]);
    });
    // One that is not to be read here: said without where, and only where the pair above does not say it already.
    if (week.busy !== undefined) for (const shift of mine) if (week.busy(shift) && !shifts.some((other) => other !== shift && overlap(shift, other))) add('busy', personId, [shift]);

    const days = new Map<string, PlannedShift[]>();
    for (const shift of shifts) days.set(shift.day, [...(days.get(shift.day) ?? []), shift]);
    for (const [day, list] of days) {
      if (!list.some(asked)) continue;
      const numbers = week.numbersOf(personId, day);
      const minutes = list.reduce((sum, shift) => sum + workedMinutes(shift), 0);
      const young = numbers.between !== null;
      if (!young && minutes > numbers.dayHoursMost * 60) add('dayMost', personId, list, { is: minutes, set: numbers.dayHoursMost * 60 });
      else if (minutes > numbers.dayHours * 60) add('day', personId, list, { is: minutes, set: numbers.dayHours * 60 });
      const last = Math.max(...list.map((shift) => shift.endsAt));
      if (young) {
        const whole = minutesBetween(list[0]!.startsAt, last);
        if (whole > numbers.dayHoursMost * 60) add('dayWithBreaks', personId, list, { is: whole, set: numbers.dayHoursMost * 60 });
      }
      const wanted = breakWanted(minutes, numbers, week.worked === true ? numbers.askAfter : 0);
      const had = breakCounted(piecesOf(list), numbers);
      if (had < wanted) add('break', personId, list, { is: had, set: wanted, after: minutes > numbers.break2After * 60 ? numbers.break2After * 60 : numbers.break1After * 60 });
      if (week.worked === true) {
        for (const shift of list) {
          if (shift.breaks === undefined || !asked(shift)) continue;
          const unbroken = longestUnbroken(shift, numbers);
          if (unbroken > numbers.longestWithoutBreak * 60 + numbers.askAfter) add('unbroken', personId, [shift], { is: unbroken, set: numbers.longestWithoutBreak * 60 });
        }
      }
      if (numbers.between !== null) {
        for (const shift of list.filter(asked)) {
          const starts = clockAt(shift.zone, shift.startsAt);
          const ends = clockAt(shift.zone, shift.endsAt);
          if (starts < numbers.between.from) add('youngFrom', personId, [shift], { is: starts, set: numbers.between.from });
          if (dayAt(shift.zone, shift.endsAt) !== shift.day || ends > numbers.between.to) add('youngUntil', personId, [shift], { is: ends, set: numbers.between.to });
        }
      }
    }

    // Rest is what lies between two days of work: between two shifts of one day it is a break.
    let before: PlannedShift | undefined;
    for (const shift of shifts) {
      if (before !== undefined && before.day !== shift.day && shift.startsAt >= before.endsAt && (asked(shift) || asked(before))) {
        const rest = minutesBetween(before.endsAt, shift.startsAt);
        const set = week.numbersOf(personId, shift.day).restHours * 60;
        if (rest < set) add('rest', personId, [before, shift], { is: rest, set });
      }
      if (before === undefined || shift.endsAt > before.endsAt) before = shift;
    }

    const first = week.numbersOf(personId, mine[0]!.day);
    if (week.from !== undefined && week.to !== undefined) {
      const whole = shifts.filter((shift) => within(shift.day));
      const minutes = whole.reduce((sum, shift) => sum + workedMinutes(shift), 0);
      if (minutes > first.weekHours * 60) add('week', personId, whole, { is: minutes, set: first.weekHours * 60 });
      const count = new Set(whole.map((shift) => shift.day)).size;
      if (count > first.weekDays) add('weekDays', personId, whole, { is: count, set: first.weekDays });
      if (week.sundays === true) {
        for (let day = addDays(week.from, -6); day <= week.to; day = addDays(day, 1)) {
          if (weekday(day) !== 6 || !days.has(day)) continue;
          const after = Array.from({ length: 6 }, (_, i) => days.get(addDays(day, i + 1)));
          if (after.every((list) => list !== undefined) && after.some((list) => list!.some(asked))) add('sunday', personId, [days.get(day)![0]!, after[5]![0]!]);
        }
      }
    }
  }

  // Told too late is one warning for everybody it is true of, by the nearest day: it is about when a week goes out, not about a person.
  if (week.notice !== undefined && week.notice.days > 0) {
    const { days: set, toldOn } = week.notice;
    const late = week.shifts.flatMap((shift) => {
      const told = shift.personId === null || !asked(shift) ? null : toldOn(shift);
      return told === null || fullDaysBetween(told, shift.day) >= set ? [] : [{ shift, days: fullDaysBetween(told, shift.day) }];
    });
    if (week.notice.each === true) for (const { shift, days } of late) add('late', shift.personId, [shift], { is: days, set });
    else if (late.length > 0) add('late', null, late.map((one) => one.shift), { is: Math.min(...late.map((one) => one.days)), set });
  }
  return out.sort((a, b) => a.day.localeCompare(b.day) || RULES.indexOf(a.rule) - RULES.indexOf(b.rule) || a.key.localeCompare(b.key));
}
