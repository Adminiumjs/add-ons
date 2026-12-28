/**
 * "I'm still working", said to the question when somebody left. It changes no
 * hours, so it is kept on this phone alone: the clock shows them at work
 * again, and the question is not put to them until the day is over.
 */
import { HOUR } from '../../shared/time.ts';

const KEY = 'staff-rota-still';
/** A stay this long is a forgotten clock-out, whatever was said in it. */
const HOLDS = 16 * HOUR;

function read(now: number): Record<string, number> {
  try {
    const held: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return held === null || typeof held !== 'object' ? {} : Object.fromEntries(Object.entries(held).filter((one): one is [string, number] => typeof one[1] === 'number' && now - one[1] < HOLDS));
  } catch {
    return {};
  }
}
export const stillAt = (now: number): ReadonlySet<string> => new Set(Object.keys(read(now)));
export function sayStill(stintId: string, now: number): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...read(now), [stintId]: now }));
  } catch {
    // A phone that keeps nothing asks again: no hours depend on it.
  }
}
