/**
 * WHERE A CASE IS PLAYED. The cases with their figures are written once
 * (`hours.ts`) and played twice: on a small stand-in that runs the built file
 * as Adminium does (`little.ts`), and on a real Adminium on three databases
 * (`src/contract/hours.contract.test.ts`).
 */
export type Row = Record<string, unknown>;
export type Kind = 'in' | 'break' | 'back' | 'out';

export interface TapMore {
  via?: 'tablet' | 'phone';
  late?: boolean;
  breakSaid?: boolean;
  doubt?: 'before-seen' | 'ahead' | 'clock';
  /** The day the sender says it is; worked out right when left out. */
  on?: string;
  key?: string;
}
export interface Correction {
  stint?: unknown;
  what?: 'times' | 'no-break' | 'not-work';
  day: string;
  in?: string;
  out?: string;
  pause?: number;
  reason?: string;
}

/** One person, with a membership at each place they work at. */
export type Person = Record<'A' | 'B', unknown>;

export interface Stage {
  /** Now, from here on. What was to happen by itself until then has happened. */
  at(moment: string): Promise<void>;
  person(name: string, places?: readonly ('A' | 'B')[], under18Until?: string): Promise<Person>;
  shift(member: unknown, starts: string, ends: string): Promise<unknown>;
  tap(member: unknown, kind: Kind, saidAt: string, more?: TapMore): Promise<unknown>;
  /** Asked, and applied by somebody else who may. */
  correct(member: unknown, correction: Correction): Promise<unknown>;
  approve(sheet: unknown): Promise<void>;
  /** The numbers of the place. */
  settings(values: Row): Promise<void>;
  stints(member: unknown): Promise<Row[]>;
  versions(stint: unknown): Promise<Row[]>;
  sheets(member: unknown): Promise<Row[]>;
  member(member: unknown): Promise<Row>;
  taps(member: unknown): Promise<Row[]>;
}

const berlin = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
/** A moment by the clock on a wall in Berlin: `2026-12-28 09:00`. In the hour that is there twice, the first one. */
export function wall(text: string): string {
  const want = Date.parse(`${text.replace(' ', 'T')}:00Z`);
  for (const offset of [120, 60]) {
    const at = want - offset * 60_000;
    const part = Object.fromEntries(berlin.formatToParts(at).map((one) => [one.type, Number(one.value)]));
    if (Date.UTC(part['year']!, part['month']! - 1, part['day'], part['hour'], part['minute']) === want) return new Date(at).toISOString();
  }
  throw new Error(`no such time in Berlin: ${text}`);
}
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' });
export const berlinDay = (moment: string): string => DAY.format(new Date(moment));
export const dayBefore = (day: string, days = 1): string => new Date(Date.parse(`${day}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
/** Hours and minutes, as a screen says them. */
export const said = (minutes: unknown): string => `${String(Math.floor(Number(minutes) / 60))}:${String(Number(minutes) % 60).padStart(2, '0')}`;
export const day = (value: unknown): string => String(value).slice(0, 10);
/** A moment from a row, whatever form a database gives it. */
export const instant = (value: unknown): string | null => (value === null || value === undefined ? null : new Date(typeof value === 'string' && !/[Zz]|[+-]\d\d(:?\d\d)?$/.test(value) ? `${value.replace(' ', 'T')}Z` : (value as string)).toISOString());
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1';
/** Those that count: what was taken back is history. */
export const live = (rows: readonly Row[]): Row[] => rows.filter((row) => row['state'] !== 'void');
