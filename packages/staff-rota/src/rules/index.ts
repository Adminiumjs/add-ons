/**
 * THE WARNINGS. One pure function per sentence, over a week as the page has
 * read it: no request, no clock, no database. A warning never stops anybody.
 *
 * The numbers come from `../shared/numbers.ts`, the days and zones from
 * `../shared/time.ts`: the same as the hours are worked out with, so a week
 * and its hours can never disagree about a break.
 */
import type { WorkNumbers } from '../shared/numbers.ts';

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
}
export interface Warning {
  /** The sentence it is, by its name. */
  rule: string;
  level: 'red' | 'amber';
  shiftIds: readonly string[];
  /** What the sentence fills in. */
  values: Readonly<Record<string, string | number>>;
}
export interface WeekToCheck {
  shifts: readonly PlannedShift[];
  numbersOf: (personId: string, day: string) => WorkNumbers;
}

/** Filled by whoever writes the rules. */
export function warningsOf(_week: WeekToCheck): readonly Warning[] {
  return [];
}
