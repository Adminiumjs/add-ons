/** THE NUMBERS A WARNING IS MEASURED BY, as somebody reads, types and checks them. */
import { PRESETS, type PresetKey } from '../../../rules/presets.ts';
import type { AddOnTranslate, DataRow } from '../../shared/host.ts';
import { asHours, hoursOf, minutesIn } from '../names.ts';
import type { Values } from '../ports.ts';
import { hm, timeOf } from '../../week/when.ts';

type Kind = 'hours' | 'minutes' | 'days' | 'time';
export interface NumberOf {
  column: string;
  kind: Kind;
  /** The least and the most Adminium takes. */
  from: number;
  to: number;
}
const hours = (column: string, to = 24): NumberOf => ({ column, kind: 'hours', from: 0, to });
const minutes = (column: string, to = 240): NumberOf => ({ column, kind: 'minutes', from: 0, to });
const time = (column: string): NumberOf => ({ column, kind: 'time', from: 0, to: 0 });

export interface NumberLine {
  key: string;
  label: string;
  grown: readonly NumberOf[];
  young: readonly NumberOf[];
  /** Not a rule of any country: our own sample. */
  own?: boolean;
}
export const linesIn = (t: AddOnTranslate): readonly NumberLine[] => [
  { key: 'day', label: t('setup.n.day', 'Hours in a day'), grown: [hours('day_hours')], young: [hours('y_day_hours')] },
  { key: 'most', label: t('setup.n.most', 'At most in a day'), grown: [hours('day_hours_most')], young: [] },
  { key: 'span', label: t('setup.n.span', 'At most in a day, breaks counted'), grown: [], young: [hours('y_day_with_breaks')] },
  { key: 'week', label: t('setup.n.week', 'Hours in a week'), grown: [hours('week_hours', 168)], young: [hours('y_week_hours', 168)] },
  { key: 'days', label: t('setup.n.days', 'Days in a week'), grown: [], young: [{ column: 'y_week_days', kind: 'days', from: 1, to: 7 }] },
  { key: 'rest', label: t('setup.n.rest', 'Rest between two shifts'), grown: [hours('rest_hours')], young: [hours('y_rest_hours')] },
  { key: 'break1', label: t('setup.n.break1', 'Break when longer than'), grown: [hours('break_1_after'), minutes('break_1_minutes')], young: [hours('y_break_1_after'), minutes('y_break_1_minutes')] },
  { key: 'break2', label: t('setup.n.break2', 'Longer break when longer than'), grown: [hours('break_2_after'), minutes('break_2_minutes')], young: [hours('y_break_2_after'), minutes('y_break_2_minutes')] },
  { key: 'without', label: t('setup.n.without', 'Longest time without a break'), grown: [hours('longest_without_break')], young: [hours('y_longest_without_break')] },
  { key: 'piece', label: t('setup.n.piece', 'Shortest piece of a break'), grown: [minutes('break_piece', 60)], young: [] },
  { key: 'ask', label: t('setup.n.ask', 'Ask about a missing break only from'), grown: [minutes('break_ask_after', 60)], young: [], own: true },
  { key: 'between', label: t('setup.n.between', 'Not before, not after'), grown: [], young: [time('y_from'), time('y_to')] },
  { key: 'notice', label: t('setup.n.notice', 'Told before a shift'), grown: [{ column: 'notice_days', kind: 'days', from: 0, to: 60 }], young: [] },
];
/** Every one of them, by its column: what somebody looks at is what is kept as looked at. */
export const COLUMNS: readonly string[] = ['day_hours', 'day_hours_most', 'week_hours', 'rest_hours', 'break_1_after', 'break_1_minutes', 'break_2_after', 'break_2_minutes', 'break_piece', 'break_ask_after', 'longest_without_break', 'y_day_hours', 'y_day_with_breaks', 'y_week_hours', 'y_week_days', 'y_rest_hours', 'y_break_1_after', 'y_break_1_minutes', 'y_break_2_after', 'y_break_2_minutes', 'y_longest_without_break', 'y_from', 'y_to', 'notice_days'];

/** A number as it stands in its field. */
export const shown = (of: Pick<NumberOf, 'kind'>, value: unknown): string => (value === null || value === undefined ? '' : of.kind === 'hours' ? hm(minutesIn(value) ?? 0) : of.kind === 'time' ? String(value) : String(Number(value)));
/** What somebody typed, as the column keeps it; null where it is no such number. */
export function typedNumber(of: NumberOf, typed: string): number | string | null {
  if (of.kind === 'time') return timeOf(typed);
  if (of.kind === 'hours') {
    const read = hoursOf(typed);
    return typeof read === 'number' && read <= of.to * 60 ? asHours(read) : null;
  }
  const read = /^\d{1,3}$/.test(typed.trim()) ? Number(typed) : NaN;
  return read >= of.from && read <= of.to ? read : null;
}

const same = (a: unknown, b: unknown): boolean => String(a) === String(b) || (a !== null && b !== null && a !== '' && b !== '' && Number(a) === Number(b));
export const presetIn = (settings: DataRow): PresetKey | 'own' | null => (['de', 'uk', 'own'] as const).find((one) => one === settings['preset']) ?? null;
/** A set of numbers taken whole. "My own" changes no number: it only says that these are the business's. */
export const presetValues = (preset: PresetKey | 'own'): Values => ({ preset, ...(preset === 'own' ? {} : PRESETS[preset]) });
/** One number changed by hand makes them the business's own. */
export const changedValues = (settings: DataRow, column: string, value: number | string): Values => ({ [column]: value, ...(presetIn(settings) === 'own' || same(settings[column], value) ? {} : { preset: 'own' }) });

export interface Checked {
  on: string;
  by: string | null;
  /** What was changed since somebody looked: the column, then and now. */
  since: readonly { column: string; then: unknown; now: unknown }[];
}
export function checkedIn(settings: DataRow): Checked | null {
  const on = settings['numbers_checked_on'];
  if (typeof on !== 'string' || on === '') return null;
  let then: Record<string, unknown> = {};
  try {
    then = JSON.parse(String(settings['numbers_checked'] ?? '{}')) as Record<string, unknown>;
  } catch {
    // Nothing is known of how they stood: nothing is said to have changed.
  }
  return { on: on.slice(0, 10), by: settings['numbers_checked_by'] === null || settings['numbers_checked_by'] === undefined ? null : String(settings['numbers_checked_by']), since: COLUMNS.filter((column) => column in then && !same(then[column], settings[column])).map((column) => ({ column, then: then[column], now: settings[column] })) };
}
/** "I have checked them": the day, and the numbers as they stand now. Who it was is Adminium's to write. */
export const checkValues = (settings: DataRow, today: string): Values => ({ numbers_checked_on: today, numbers_checked: JSON.stringify(Object.fromEntries(COLUMNS.map((column) => [column, typeof settings[column] === 'string' && !Number.isNaN(Number(settings[column])) ? Number(settings[column]) : (settings[column] ?? null)]))) });
