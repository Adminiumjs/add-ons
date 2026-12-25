/** THE HOURS IN WORDS: the sentence of each question and rule, and who said what. */
import type { Warning } from '../../rules/index.ts';
import { addDays } from '../../shared/time.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { hm } from '../week/when.ts';
import { sayIn, type Say } from '../week/say.ts';
import { memberOf, type Member, type SetUp } from './data.ts';
import type { Field } from './work.ts';

/** The words of the rota's week, with this section's own for a stretch of days. */
export function saysIn(t: AddOnTranslate, locale: string): Say {
  const say = sayIn(t, locale);
  return { ...say, days: (from, to) => (from === to ? say.day(from) : t('hours.days', '{from} to {to}', { from: say.short(from), to: say.day(to) })) };
}

/** What people call somebody: the first word of the short name. */
export const first = (name: string): string => name.split(/\s+/)[0] ?? name;

/** The account behind something, as this reader may know it. */
export function whoIs(t: AddOnTranslate, setUp: SetUp, userId: string | null): string {
  if (userId === null) return t('hours.who.nobody', 'Somebody');
  if (userId === setUp.reader.userId) return t('hours.who.you', 'You');
  return setUp.members.find((one) => one.userId === userId)?.name ?? t('hours.who.planner', 'A planner');
}

/** Who says yes to somebody's own hours: the other lead, where there is exactly one. */
export function whoApproves(t: AddOnTranslate, setUp: SetUp, member: Member): string {
  const others = setUp.members.filter((one) => one.placeId === member.placeId && one.lead && one.active && one.id !== member.id && one.userId !== null);
  return others.length === 1 ? t('hours.own.who', '{who} or a planner approves this', { who: others[0]!.name }) : others.length === 0 ? t('hours.own.planner', 'A planner approves this') : t('hours.own.other', 'Another lead or a planner approves this');
}

/** The sentence of a rule over worked hours: the numbers, never what to do. */
export function ruleText(t: AddOnTranslate, { rule, values }: Warning): string {
  const [is, set] = [hm(Number(values['is'])), hm(Number(values['set']))];
  const said = { is: String(values['is']), set: String(values['set']) };
  switch (rule) {
    case 'rest':
      return t('hours.rule.rest', '{is} rest, {set} is set.', { is, set });
    case 'day':
      return t('hours.rule.day', '{is} in the day, {set} is set.', { is, set });
    case 'dayMost':
      return t('hours.rule.dayMost', '{is} in the day, {set} is the most.', { is, set });
    case 'dayWithBreaks':
      return t('hours.rule.dayWithBreaks', '{is} with breaks, under 18 {set} is the most.', { is, set });
    case 'unbroken':
      return t('hours.rule.unbroken', '{is} without a break, {set} is the most.', { is, set });
    case 'youngFrom':
      return t('hours.rule.youngFrom', 'From {is}, under 18 from {set} is set.', said);
    case 'youngUntil':
      return t('hours.rule.youngUntil', 'Until {is}, under 18 until {set} is set.', said);
    case 'week':
      return t('hours.rule.week', '{is} in the week, {set} is set.', { is, set });
    case 'weekDays':
      return t('hours.rule.weekDays', '{is} days in the week, under 18 {set} are set.', said);
    case 'sunday':
      return t('hours.rule.sunday', 'No day off in the six days after Sunday.');
    default:
      return t('hours.rule.twice', 'At work twice at the same time.');
  }
}
/** When a rule was broken: a night between two days, a day, or the week. */
export function ruleWhen(t: AddOnTranslate, say: Say, warning: Warning, weekOf: string): string {
  if (warning.rule === 'week' || warning.rule === 'weekDays') return t('hours.rule.whole', 'the week {span}', { span: say.week(weekOf) });
  return say.days(warning.day, warning.until);
}

export function fieldWord(t: AddOnTranslate, field: Field): string {
  if (field === 'in') return t('hours.in', 'In');
  if (field === 'out') return t('hours.out', 'Out');
  return field === 'break' ? t('hours.break', 'Break') : t('hours.work', 'Work');
}

/** A press of the clock, by its button. */
export const actWord = (t: AddOnTranslate, act: string): string => (act === 'in' ? t('hours.in', 'In') : act === 'out' ? t('hours.out', 'Out') : act === 'break' ? t('hours.break', 'Break') : t('hours.back', 'Back'));

export const difference = (minutes: number): string => (minutes === 0 ? '0:00' : `${minutes > 0 ? '+' : '−'}${hm(Math.abs(minutes))}`);

/** `31 May – 6 June`, for any two days. */
export function spanIn(locale: string): (from: string, to: string, year?: boolean) => string {
  const format = (year: boolean): Intl.DateTimeFormat => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  const [plain, whole] = [format(false), format(true)];
  const at = (day: string): Date => new Date(`${day}T00:00:00Z`);
  return (from, to, year = false) => (from === to ? (year ? whole : plain).format(at(from)) : (year ? whole : plain).formatRange(at(from), at(to)));
}

export const nameOf = (setUp: SetUp, memberId: string | null): string => memberOf(setUp, memberId)?.name ?? '';
export const nextDay = (day: string): string => addDays(day, 1);
