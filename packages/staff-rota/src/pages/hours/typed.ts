/**
 * TIMES SOMEBODY TYPES, as moments. A time alone names no day: an end is the
 * next such time after the beginning, a beginning the one nearest to where it
 * stood. A time nobody touched stays the moment it was, to the second, in
 * the night the clocks change too.
 */
import { addDays, dayAt, HOUR, MINUTE } from '../../shared/time.ts';
import { clockAt, momentAt, timeOf } from '../week/when.ts';

/** The next moment after another at which a clock at the place shows a time. */
export function nextAfter(zone: string, after: number, time: string): number {
  const day = dayAt(zone, after) ?? '';
  const first = momentAt(zone, day, time);
  if (first > after) return first;
  // The night the clocks go back has the time a second time.
  if (first + HOUR > after && clockAt(zone, first + HOUR) === time) return first + HOUR;
  return momentAt(zone, addDays(day, 1), time);
}

/** Of the days around, the moment with this time that is nearest to another. */
export function nearestTo(zone: string, moment: number, time: string): number {
  const day = dayAt(zone, moment) ?? '';
  return [-1, 0, 1].map((by) => momentAt(zone, addDays(day, by), time)).sort((a, b) => Math.abs(a - moment) - Math.abs(b - moment))[0]!;
}

export interface Typed {
  /** The day the hours are about, where neither time stood before. */
  day: string;
  zone: string;
  inAt: number | null;
  outAt: number | null;
  /** What stands in the two fields. */
  inText: string;
  outText: string;
}
export type Problem = 'in' | 'out' | 'later' | 'break';

export function readTyped({ day, zone, inAt, outAt, inText, outText }: Typed): { inAt: number; outAt: number } | Exclude<Problem, 'later' | 'break'> {
  const [typedIn, typedOut] = [timeOf(inText), timeOf(outText)];
  if (typedIn === null) return 'in';
  if (typedOut === null) return 'out';
  const same = (moment: number | null, time: string): moment is number => moment !== null && clockAt(zone, moment) === time;
  const outStays = same(outAt, typedOut);
  const begin = same(inAt, typedIn) ? inAt : inAt !== null ? nearestTo(zone, inAt, typedIn) : outStays ? lastBefore(zone, outAt, typedIn) : momentAt(zone, day, typedIn);
  const end = outStays && outAt > begin && outAt - begin <= 24 * HOUR ? outAt : nextAfter(zone, begin, typedOut);
  return { inAt: begin, outAt: end };
}

/** The last moment before another at which a clock at the place shows a time. */
export function lastBefore(zone: string, before: number, time: string): number {
  const day = dayAt(zone, before) ?? '';
  const that = momentAt(zone, day, time);
  return that < before ? that : momentAt(zone, addDays(day, -1), time);
}

/** Whether hours can have been like that: not still to come, and longer than their break. */
export function problemIn(times: { inAt: number; outAt: number }, pause: number | null, now: number): Problem | null {
  if (times.outAt > now + 5 * MINUTE) return 'later';
  if (pause === null || pause < 0 || pause * MINUTE >= times.outAt - times.inAt) return 'break';
  return null;
}
