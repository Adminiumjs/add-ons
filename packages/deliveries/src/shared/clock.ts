/**
 * DAYS AND MOMENTS, for every screen. A day is `YYYY-MM-DD`, a moment a number of
 * milliseconds since 1970. The clock on the wall is the reader's: whoever puts
 * rounds together sits where the vans stand.
 */
export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const DAY_MS = 24 * HOUR;

/** How every screen writes a time of day, in every language: 08:05, 14:00. As Adminium's own screens do. */
export const CLOCK = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' } as const;

const two = (value: number): string => String(value).padStart(2, '0');
const utc = (day: string): number => {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};
const dayIn = (at: number): string => new Date(at).toISOString().slice(0, 10);

export const addDays = (day: string, days: number): string => dayIn(utc(day) + days * DAY_MS);
export const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(utc(value)) && dayIn(utc(value)) === value;
export const iso = (at: number): string => new Date(at).toISOString();

/** A moment as a row gives it: read alike by the phone, the office and the ledger. */
export { momentOf } from './times.ts';

const clocks = new Map<string, Intl.DateTimeFormat>();
/** What the clock on the wall says, as if it were UTC. */
function wall(zone: string, at: number): number {
  let clock = clocks.get(zone);
  if (clock === undefined) {
    clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    clocks.set(zone, clock);
  }
  const part = Object.fromEntries(clock.formatToParts(at).map((one) => [one.type, Number(one.value)]));
  return Date.UTC(part['year']!, part['month']! - 1, part['day'], part['hour'], part['minute'], part['second']);
}

export const zoneHere = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
export const dayAt = (zone: string, at: number): string => dayIn(wall(zone, at));
export const timeAt = (zone: string, at: number): string => {
  const now = new Date(wall(zone, at));
  return `${two(now.getUTCHours())}:${two(now.getUTCMinutes())}`;
};
/** The moment a clock there says `HH:MM` on a day. */
export function momentIn(zone: string, day: string, time: string): number {
  const [h = 0, m = 0] = time.split(':').map(Number);
  const asked = utc(day) + h * HOUR + m * MINUTE;
  const guess = asked - (wall(zone, asked) - asked);
  return asked - (wall(zone, guess) - guess);
}
/** The same time of day on another day. */
export const onDay = (zone: string, at: number, day: string): number => momentIn(zone, day, timeAt(zone, at));
export const ceilTo = (at: number, minutes: number): number => Math.ceil(at / (minutes * MINUTE)) * minutes * MINUTE;
export const floorTo = (at: number, minutes: number): number => Math.floor(at / (minutes * MINUTE)) * minutes * MINUTE;
