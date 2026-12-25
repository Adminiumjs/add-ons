/** What is kept, by year, and from when it may go. */
import { numberIn } from '../../../shared/numbers.ts';
import { addDays, dayAt, monthEnd, monthStart } from '../../../shared/time.ts';
import { sheetIn, type Sheet } from '../data.ts';
import type { Ports } from '../ports.ts';
import { sum } from '../work.ts';

export interface Kept {
  year: string;
  people: number;
  minutes: number;
  /** Minutes old enough to go, and the last day there is. */
  old: number;
  last: string;
}
export interface OldRead {
  keep: number;
  /** Hours from before this day may go: the first of a month, so that no month is taken apart. */
  before: string;
  people: number;
  minutes: number;
  years: readonly Kept[];
}

const yearsBack = (day: string, years: number): string => `${String(Number(day.slice(0, 4)) - years).padStart(4, '0')}${day.slice(4)}`;

/** Out of the weeks, which are cut where a month ends: no week is in two years. */
export async function loadOld(ports: Pick<Ports, 'list'>, now: number): Promise<OldRead> {
  const [settings, places, rows] = await Promise.all([ports.list('settings'), ports.list('places'), ports.list('sheets', [{ column: 'minutes', op: 'gt', value: 0 }])]);
  const keep = Math.max(2, numberIn(settings[0] ?? {}, 'keep_years', 2));
  const today = dayAt(String(places[0]?.['time_zone'] ?? 'UTC'), now) ?? dayAt('UTC', now)!;
  const before = yearsBack(monthStart(today), keep);
  const all = rows.map(sheetIn);
  const old = all.filter((one) => one.to < before);
  const people = (sheets: readonly Sheet[]): number => new Set(sheets.map((one) => one.personId)).size;
  const minutes = (sheets: readonly Sheet[]): number => sum(sheets, (one) => one.minutes);
  const years = [...new Set(all.map((one) => one.from.slice(0, 4)))].sort().map((year): Kept => {
    const own = all.filter((one) => one.from.startsWith(year));
    return { year, people: people(own), minutes: minutes(own), old: minutes(own.filter((one) => one.to < before)), last: own.map((one) => one.to).sort().at(-1)! };
  });
  return { keep, before, people: people(old), minutes: minutes(old), years };
}
/** The first day on which the hours of a month may go. */
export const goesFrom = (last: string, keep: number): string => yearsBack(addDays(monthEnd(last), 1), -keep);
