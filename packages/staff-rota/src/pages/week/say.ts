/** THE WEEK IN WORDS: days and weeks as the reader's language writes them, and the sentence of each warning. */
import type { Warning } from '../../rules/index.ts';
import { addDays, dayNumber } from '../../shared/time.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import type { Note, SetUp } from './data.ts';
import { clockAt, hm } from './when.ts';

export interface Say {
  /** `Mon 14` */
  head: (day: string) => string;
  /** `Mon` */
  short: (day: string) => string;
  /** `Mon 14 Jun` */
  day: (day: string) => string;
  /** `Monday 14 June`, for somebody who listens. */
  long: (day: string) => string;
  /** `14–20 June` */
  week: (from: string) => string;
  /** `Thu to Fri 18 Jun` */
  days: (from: string, to: string) => string;
  /** `Wed 9 Jun, 09:20` */
  moment: (zone: string, at: number, day: string) => string;
  list: (names: readonly string[]) => string;
}

export function sayIn(t: AddOnTranslate, locale: string): Say {
  const at = (day: string): Date => new Date(dayNumber(day) * 86_400_000);
  const format = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
  const [weekday, number, date, dateLong, weekdayLong] = [format({ weekday: 'short' }), format({ day: 'numeric' }), format({ day: 'numeric', month: 'short' }), format({ day: 'numeric', month: 'long' }), format({ weekday: 'long' })];
  const names = new Intl.ListFormat(locale, { type: 'conjunction' });
  const day = (one: string): string => `${weekday.format(at(one))} ${date.format(at(one))}`;
  return {
    head: (one) => `${weekday.format(at(one))} ${number.format(at(one))}`,
    short: (one) => weekday.format(at(one)),
    day,
    long: (one) => `${weekdayLong.format(at(one))} ${dateLong.format(at(one))}`,
    week: (from) => dateLong.formatRange(at(from), at(addDays(from, 6))),
    days: (from, to) => (from === to ? day(from) : t('week.days', '{from} to {to}', { from: weekday.format(at(from)), to: day(to) })),
    moment: (zone, moment, on) => `${day(on)}, ${clockAt(zone, moment)}`,
    list: (all) => names.format(all),
  };
}

/** The sentence of a warning: the rule and its numbers, never what to do. */
export function warningText(t: AddOnTranslate, warning: Warning, jobName: (jobId: string) => string): string {
  const { rule, values } = warning;
  const count = Number(values['shifts'] ?? 0);
  const [is, set] = [values['is'], values['set']];
  const [isLong, setLong] = [hm(Number(is)), hm(Number(set))];
  switch (rule) {
    case 'away':
      return t('week.rule.away', '{count, plural, one {Away. A shift is planned} other {Away. # shifts are planned}}', { count });
    case 'twice':
      return t('week.rule.twice', 'Two shifts at the same time');
    case 'busy':
      return t('week.rule.busy', 'Already busy at this time');
    case 'left':
      return t('week.rule.left', '{count, plural, one {Does not work here by then. A shift is planned} other {Does not work here by then. # shifts are planned}}', { count });
    case 'cannot':
      return t('week.rule.cannot', 'Cannot work at this time');
    case 'untrained':
      return t('week.rule.untrained', 'Not trained for {job}', { job: jobName(String(values['job'])) });
    case 'day':
      return t('week.rule.day', '{is} in the day, {set} is set', { is: isLong, set: setLong });
    case 'dayMost':
      return t('week.rule.dayMost', '{is} in the day, {set} is the most', { is: isLong, set: setLong });
    case 'dayWithBreaks':
      return t('week.rule.dayWithBreaks', '{is} with breaks, under 18 {set} is the most', { is: isLong, set: setLong });
    case 'rest':
      return t('week.rule.rest', 'Rest {is}, at least {set} is set', { is: isLong, set: setLong });
    case 'break':
      return t('week.rule.break', 'Break {is}, {set} is set for more than {after}', { is: isLong, set: setLong, after: hm(Number(values['after'])) });
    case 'unbroken':
      return t('week.rule.unbroken', '{is} without a break, {set} is the most', { is: isLong, set: setLong });
    case 'youngFrom':
      return t('week.rule.youngFrom', 'From {is}, under 18 from {set} is set', { is: String(is), set: String(set) });
    case 'youngUntil':
      return t('week.rule.youngUntil', 'Until {is}, under 18 until {set} is set', { is: String(is), set: String(set) });
    case 'week':
      return t('week.rule.week', '{is} in the week, {set} is set', { is: isLong, set: setLong });
    case 'weekDays':
      return t('week.rule.weekDays', '{is} days in the week, under 18 {set} are set', { is: Number(is), set: Number(set) });
    case 'sunday':
      return t('week.rule.sunday', 'No day off in the six days after Sunday');
    case 'late':
      return t('week.rule.late', '{is, plural, =0 {No full day between hearing of it and the shift, {set} are set} one {# full day between hearing of it and the shift, {set} are set} other {# full days between hearing of it and the shift, {set} are set}}', { is: Number(is), set: Number(set) });
  }
}

/** Whom and when a warning is about. */
export function warningTitle(t: AddOnTranslate, say: Say, setUp: SetUp, warning: Warning): string {
  const name = setUp.members.find((one) => one.personId === warning.personId)?.name;
  if (name === undefined) return t('week.warning.everybody', 'The first shift, {day}', { day: say.day(warning.day) });
  if (warning.rule === 'week' || warning.rule === 'weekDays') return t('week.warning.week', '{name}, the week', { name });
  return t('week.warning.day', '{name}, {day}', { name, day: say.days(warning.day, warning.until) });
}

export const span = (shift: { zone: string; startsAt: number; endsAt: number }): string => `${clockAt(shift.zone, shift.startsAt)}–${clockAt(shift.zone, shift.endsAt)}`;

/** A shift as somebody reads it in a sentence: the day, the times and the job. */
export const shiftText = (say: Say, zone: string, shift: { day: string; startsAt: number; endsAt: number; jobName: string | null }): string => `${say.day(shift.day)}, ${span({ zone, ...shift })}${shift.jobName === null ? '' : `, ${shift.jobName}`}`;

/**
 * What became of a shift, as its person reads it, in their own language: from
 * the note and the shift as it is now. `now` is left out where they do not
 * read the shift any more.
 */
export function changeText(t: AddOnTranslate, say: Say, zone: string, note: Pick<Note, 'change' | 'was'>, now: { day: string; startsAt: number; endsAt: number; jobName: string | null } | null): string {
  const [before, after] = [note.was === null ? null : shiftText(say, zone, note.was), now === null ? null : shiftText(say, zone, now)];
  if (note.change === 'cancelled' && before !== null) return t('week.told.cancelled', 'This shift is cancelled: {before}', { before });
  if ((note.change === 'taken' || after === null) && before !== null) return t('week.told.gone', 'You do not have this shift any more: {before}', { before });
  if (after === null) return t('week.told.none', 'You do not have this shift any more.');
  if (note.change === 'given' || before === null) return t('week.told.new', 'You have a new shift: {after}', { after });
  return t('week.told.changed', 'Your shift has changed: {after}. It was: {before}', { after, before });
}
