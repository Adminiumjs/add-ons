/** A week's hours as their person reads them: in the pieces that are approved, with what was asked and answered about each stay. */
import { addDays, dayAt, HOUR, isoOf, momentOf } from '../../shared/time.ts';
import type { AddOnTranslate, DataRow } from '../shared/host.ts';
import { listed, turned } from '../shared/marks.ts';
import { clockAt, hm, momentAt } from '../week/when.ts';
import { stayIn, takenBack, type Correction, type Stay } from './mine.ts';
import { keyIn, type Values } from './ports.ts';

export type SheetState = 'open' | 'approved' | 'changed';
export interface Piece {
  from: string;
  to: string;
  state: SheetState;
  stays: readonly Stay[];
  minutes: number;
  /** Asked for, on days where nothing is noted at all. */
  missing: readonly Correction[];
}

/** A week that a month ends in is two pieces, each approved and paid on its own. */
export function piecesOf(first: string, sheetRows: readonly DataRow[], stays: readonly Stay[], corrections: readonly Correction[]): readonly Piece[] {
  const last = addDays(first, 6);
  const pieces = new Map<string, { from: string; to: string; states: SheetState[] }>();
  for (const row of sheetRows) {
    const [from, to] = [String(row['from_day']).slice(0, 10), String(row['to_day']).slice(0, 10)];
    const state = (['open', 'approved', 'changed'] as const).find((one) => one === row['state']) ?? 'open';
    const had = pieces.get(from);
    if (had === undefined) pieces.set(from, { from, to, states: [state] });
    else had.states.push(state);
  }
  if (pieces.size === 0) pieces.set(first, { from: first, to: last, states: ['open'] });
  const all = [...pieces.values()].sort((a, b) => a.from.localeCompare(b.from));
  const pieceFor = (day: string): number => Math.max(0, all.filter((one) => one.from <= day).length - 1);
  const shown = stays.filter((stay) => stay.state !== 'void' && !takenBack(stay)).sort((a, b) => a.day.localeCompare(b.day) || (a.inAt ?? 0) - (b.inAt ?? 0));
  return all
    .map(({ from, to, states }, i): Piece => {
      const own = shown.filter((stay) => pieceFor(stay.day) === i);
      return {
        from,
        to,
        state: states.includes('changed') ? 'changed' : states.includes('open') ? 'open' : 'approved',
        stays: own,
        minutes: own.reduce((sum, stay) => sum + (stay.state === 'done' ? stay.minutes : 0), 0),
        missing: corrections.filter((one) => one.stintId === null && one.state !== 'applied' && one.state !== 'withdrawn' && pieceFor(one.day) === i),
      };
    })
    .filter((piece, _i, every) => piece.stays.length + piece.missing.length > 0 || every.length === 1);
}

export interface Version {
  stintId: string;
  version: number;
  correctionId: string | null;
  stay: Pick<Stay, 'inAt' | 'outAt' | 'breakMinutes' | 'minutes'>;
}
export const versionsIn = (rows: readonly DataRow[]): readonly Version[] =>
  rows.map((row) => ({ stintId: String(row['stint_id']), version: Number(row['version']), correctionId: row['correction_id'] == null ? null : String(row['correction_id']), stay: { inAt: momentOf(row['in_at']), outAt: momentOf(row['out_at']), breakMinutes: stayIn(row).breakMinutes, minutes: stayIn(row).minutes } })).sort((a, b) => a.version - b.version);
/** What stood there before a correction was taken over. */
export function beforeOf(versions: readonly Version[], correction: Correction): Version['stay'] | null {
  const own = versions.filter((one) => one.stintId === correction.stintId);
  const at = own.findIndex((one) => one.correctionId === correction.id);
  return at > 0 ? own[at - 1]!.stay : null;
}

/** "Out 14:00 → 14:25": only what is another one. */
export function differenceText(t: AddOnTranslate, zone: string, before: Pick<Stay, 'inAt' | 'outAt' | 'breakMinutes'> | null, asked: Pick<Correction, 'what' | 'inAt' | 'outAt' | 'breakMinutes'>): string {
  if (asked.what === 'not-work') return t('me.diff.notWork', 'this was not work');
  if (asked.what === 'no-break') return t('me.diff.noBreak', 'there was no break');
  const at = (moment: number | null): string => (moment === null ? '–' : clockAt(zone, moment));
  const parts = [
    before !== null && at(before.inAt) === at(asked.inAt) ? null : t('me.diff.in', 'In {change}', { change: before === null || before.inAt === null ? at(asked.inAt) : turned(t, at(before.inAt), at(asked.inAt)) }),
    before !== null && at(before.outAt) === at(asked.outAt) ? null : t('me.diff.out', 'Out {change}', { change: before === null || before.outAt === null ? at(asked.outAt) : turned(t, at(before.outAt), at(asked.outAt)) }),
    before === null || before.breakMinutes === asked.breakMinutes ? null : t('me.diff.break', 'Break {change}', { change: turned(t, hm(before.breakMinutes), hm(asked.breakMinutes)) }),
  ].filter((one) => one !== null);
  return parts.length === 0 ? t('me.diff.same', 'the times as they are') : listed(t, parts);
}

/** The first moment after another at which the clock shows a time: across midnight, and in the night an hour is there twice. */
export function firstAfter(zone: string, after: number, time: string): number {
  const day = dayAt(zone, after) ?? dayAt('UTC', after)!;
  const plain = momentAt(zone, day, time);
  const all = [plain, ...(clockAt(zone, plain + HOUR) === time ? [plain + HOUR] : []), momentAt(zone, addDays(day, 1), time)];
  return all.find((at) => at > after) ?? all.at(-1)!;
}
/** A time as typed: where it says what stood there already, the very moment that stood there. */
export const momentFor = (zone: string, day: string, time: string, had: number | null): number => (had !== null && clockAt(zone, had) === time ? had : momentAt(zone, day, time));

export const correctionValues = (stay: Pick<Stay, 'memberId' | 'day'> & { id: string | null }, what: Correction['what'], times: { inAt: number; outAt: number; breakMinutes: number } | null, reason: string): Values => ({
  member_id: keyIn(stay.memberId),
  ...(stay.id === null ? {} : { stint_id: keyIn(stay.id) }),
  what,
  day: stay.day,
  ...(times === null ? {} : { in_at: isoOf(times.inAt), out_at: isoOf(times.outAt), break_minutes: times.breakMinutes }),
  reason: reason.trim(),
});
