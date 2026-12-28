/**
 * WHICH WORD ON A STOP CAME LAST: the one rule, for the driver's phone, the
 * office's screens and the ledger.
 *
 * What counts is when Adminium heard it. But one database keeps whole seconds,
 * and a phone that was without a line sends several acts within one. So all
 * times are compared by the second, on every database alike, and within one:
 * by the time of the press, then a message beside the stop after the hand-over
 * it is about, then by number, which tells only two rows of one table apart.
 */
import { momentOf } from './times.ts';

export interface Heard {
  receivedAt: number;
  saidAt: number;
  /** Said beside the stop (`late_acts`), not on it. */
  beside: boolean;
  id: number;
}
const second = (at: number): number => Math.floor(at / 1000);

/** As a row of `handovers`, `tries` or `late_acts` holds it. Only a late message names its stop by number. */
export const heardIn = (row: Readonly<Record<string, unknown>>): Heard => ({
  receivedAt: momentOf(row['received_at']) ?? momentOf(row['said_at']) ?? 0,
  saidAt: momentOf(row['said_at']) ?? 0,
  beside: 'stop_ref' in row,
  id: Number(row['id'] ?? 0),
});

/** Less than nought where `a` was said before `b`. */
export const inOrder = (a: Heard, b: Heard): number =>
  second(a.receivedAt) - second(b.receivedAt) || second(a.saidAt) - second(b.saidAt) || Number(a.beside) - Number(b.beside) || a.id - b.id;

export const sorted = <T,>(acts: readonly T[], heard: (act: T) => Heard): T[] => [...acts].sort((a, b) => inOrder(heard(a), heard(b)));
/** The word that counts; none where nothing was said. */
export const lastOf = <T,>(acts: readonly T[], heard: (act: T) => Heard): T | null => sorted(acts, heard).at(-1) ?? null;
