/** What is kept, by year, and what goes when: read from the weeks, whose hours, stays and taps all go in one night. */
import { goesOn } from '../../../shared/keeping.ts';
import { numberIn } from '../../../shared/numbers.ts';
import { addDays, isoOf, momentOf } from '../../../shared/time.ts';
import { sheetIn, type Sheet } from '../data.ts';
import type { Ports } from '../ports.ts';
import { sum } from '../work.ts';

export interface Kept {
  year: string;
  people: number;
  minutes: number;
  /** The first and the last day on which hours of this year go. */
  goes: readonly [string, string];
}
/** One person's weeks that go in the same night. */
export interface Going {
  personId: string;
  name: string;
  from: string;
  to: string;
  weeks: number;
  minutes: number;
  on: string;
}
export interface OldRead {
  /** The settings' own row; null where nobody has set anything up. */
  settingsId: string | null;
  keep: number;
  /** The years somebody said yes to, who and when. In force only while they are the years that are set. */
  agreed: { years: number; who: string | null; at: number | null } | null;
  inForce: boolean;
  /** What goes next, or would if somebody said yes today: the soonest first. */
  next: readonly Going[];
  years: readonly Kept[];
}

/** So far ahead what goes next is listed: a month, after the week in which nothing goes yet. */
export const LISTED_DAYS = 38;

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/** Out of the weeks, which are cut where a month ends: no week is in two years. */
export async function loadOld(ports: Pick<Ports, 'list'>, now: number): Promise<OldRead> {
  const [settings, people, rows] = await Promise.all([ports.list('settings'), ports.list('people'), ports.list('sheets', [{ column: 'minutes', op: 'gt', value: 0 }])]);
  const set = settings[0] ?? {};
  const keep = Math.max(2, numberIn(set, 'keep_years', 2));
  const years = numberIn(set, 'keep_agreed', 0);
  const agreed = years === 0 ? null : { years, who: text(people.find((row) => text(row['user_id']) !== '' && text(row['user_id']) === text(set['keep_agreed_by']))?.['short_name']) || null, at: momentOf(set['keep_agreed_at']) };
  const inForce = agreed !== null && agreed.years === keep;
  // The nights are Adminium's, by the calendar of UTC.
  const today = isoOf(now).slice(0, 10);
  const said = inForce && agreed.at !== null ? isoOf(agreed.at).slice(0, 10) : today;
  // One that is overdue goes tonight, not on a day that is over.
  const on = (sheet: Sheet): string => [goesOn(sheet.to, keep, said), addDays(today, inForce ? 1 : 0)].sort()[1]!;
  const all = rows.map(sheetIn);
  const names = new Map(people.map((row) => [String(row['id']), text(row['short_name'])]));
  const going = new Map<string, Going>();
  for (const sheet of [...all].sort((a, b) => a.from.localeCompare(b.from))) {
    const day = on(sheet);
    if (day > addDays(today, LISTED_DAYS)) continue;
    const at = `${day} ${sheet.personId}`;
    const had = going.get(at);
    going.set(at, had === undefined ? { personId: sheet.personId, name: names.get(sheet.personId) ?? '', from: sheet.from, to: sheet.to, weeks: 1, minutes: sheet.minutes, on: day } : { ...had, to: sheet.to > had.to ? sheet.to : had.to, weeks: had.weeks + 1, minutes: had.minutes + sheet.minutes });
  }
  return {
    settingsId: settings[0] === undefined ? null : String(settings[0]['id']),
    keep,
    agreed,
    inForce,
    next: [...going.values()].sort((a, b) => a.on.localeCompare(b.on) || a.name.localeCompare(b.name) || a.from.localeCompare(b.from)),
    years: [...new Set(all.map((one) => one.from.slice(0, 4)))].sort().map((year): Kept => {
      const own = all.filter((one) => one.from.startsWith(year));
      const days = own.map(on).sort();
      return { year, people: new Set(own.map((one) => one.personId)).size, minutes: sum(own, (one) => one.minutes), goes: [days[0]!, days.at(-1)!] };
    }),
  };
}

/** Says yes to the years that were on the page, or takes it back. Somebody who changed the years meanwhile is not overruled: the yes is to those shown. */
export const agree = (ports: Pick<Ports, 'update'>, settingsId: string, years: number | null): Promise<unknown> => ports.update('settings', settingsId, { keep_agreed: years });
