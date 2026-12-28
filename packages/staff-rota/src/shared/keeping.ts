/**
 * HOW LONG HOURS ARE KEPT, and the day they go. Adminium takes them out in the
 * night, by the calendar of UTC: a row goes in the first night in which the day
 * it is kept from lies more than so many years back. It counts and tells a week
 * ahead before it removes for the first time.
 */
import { addDays } from './time.ts';

/** A shift nobody clocked is asked about for so many days: until the pay of the month before is made. */
export const ASKED_BACK = 45;
/** How far back open weeks are asked about; a stay without an end is asked about however old it is. */
export const BACK = 70;

/** Whether this add-on's old hours go by themselves yet: only once the manifest says how long they are kept. */
export const REMOVES = false;
/** From the yes to the first night in which something goes. */
export const AHEAD = 8;

/** So many years on; the 29th of February is the 1st of March where there is none. */
export function yearsOn(day: string, years: number): string {
  const year = Number(day.slice(0, 4)) + years;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return `${String(year).padStart(4, '0')}${day.slice(4) === '-02-29' && !leap ? '-03-01' : day.slice(4)}`;
}

/** The first day on which what is kept from a day may be gone. */
export const goesFrom = (keptFrom: string, years: number): string => yearsOn(addDays(keptFrom, 1), years);
/** The day it does go: never before a week after somebody said yes. */
export const goesOn = (keptFrom: string, years: number, saidOn: string): string => [goesFrom(keptFrom, years), addDays(saidOn, AHEAD)].sort()[1]!;
