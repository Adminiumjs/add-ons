/**
 * DAYS AND MOMENTS, WITH NO CLOCK. The code that works out hours has no
 * `Date` and no list of time zones, so both are here: days by arithmetic,
 * zones from `zones.ts`. A moment is a number of milliseconds since 1970; a
 * day is `YYYY-MM-DD`. Every length is worked out on moments, never on the
 * hands of a clock.
 */
import { ZONES } from './zones.ts';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
const DAY_MS = 24 * HOUR;

const two = (value: number): string => String(value).padStart(2, '0');

/** Days since 1970-01-01, on the calendar everybody uses. */
export function dayNumber(day: string): number {
  const [y = 1970, m = 1, d = 1] = day.split('-').map(Number);
  const year = m <= 2 ? y - 1 : y;
  const era = Math.floor(year / 400);
  const ofEra = year - era * 400;
  const ofYear = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  return era * 146097 + ofEra * 365 + Math.floor(ofEra / 4) - Math.floor(ofEra / 100) + ofYear - 719468;
}

export function dayOf(number: number): string {
  const z = number + 719468;
  const era = Math.floor(z / 146097);
  const ofEra = z - era * 146097;
  const yearOfEra = Math.floor((ofEra - Math.floor(ofEra / 1460) + Math.floor(ofEra / 36524) - Math.floor(ofEra / 146096)) / 365);
  const ofYear = ofEra - (365 * yearOfEra + Math.floor(yearOfEra / 4) - Math.floor(yearOfEra / 100));
  const mp = Math.floor((5 * ofYear + 2) / 153);
  const d = ofYear - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  return `${String(yearOfEra + era * 400 + (m <= 2 ? 1 : 0)).padStart(4, '0')}-${two(m)}-${two(d)}`;
}

export const addDays = (day: string, days: number): string => dayOf(dayNumber(day) + days);
/** 0 for Monday to 6 for Sunday. */
export const weekday = (day: string): number => (((dayNumber(day) + 3) % 7) + 7) % 7;

export type WeekStart = 'mon' | 'sat' | 'sun';
/** The first day of the week a day is in. */
export const weekOf = (day: string, starts: WeekStart = 'mon'): string => addDays(day, -((weekday(day) - { mon: 0, sat: 5, sun: 6 }[starts] + 7) % 7));
export const monthStart = (day: string): string => `${day.slice(0, 7)}-01`;
export const monthEnd = (day: string): string => addDays(monthStart(addDays(monthStart(day), 31)), -1);

/** A moment as a row or a door gives it: ISO text, or a database's own form, which is UTC. Null for anything else. */
export function momentOf(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string') return null;
  const found = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,9}))?)?\s*(Z|[+-]\d{2}(?::?\d{2})?)?$/i.exec(value.trim());
  if (found === null) return null;
  const [, y, m, d, hh, mm, ss = '0', part = '', zone = 'Z'] = found;
  if (Number(m) < 1 || Number(m) > 12 || Number(d) < 1 || Number(d) > 31 || Number(hh) > 24 || Number(mm) > 59) return null;
  const digits = zone.replace(/[^\d]/g, '');
  const off = zone.toUpperCase() === 'Z' ? 0 : (zone.startsWith('-') ? -1 : 1) * (Number(digits.slice(0, 2)) * 60 + Number(digits.slice(2) === '' ? 0 : digits.slice(2)));
  return dayNumber(`${y}-${m}-${d}`) * DAY_MS + Number(hh) * HOUR + (Number(mm) - off) * MINUTE + Number(ss) * 1000 + Number(part.slice(0, 3).padEnd(3, '0'));
}

/** Whether a moment says how far from UTC it is. One that does not is on some clock nobody named. */
export const saysZone = (value: string): boolean => /(Z|[+-]\d{2}(:?\d{2})?)$/i.test(value.trim().slice(10));

export function isoOf(at: number): string {
  const day = Math.floor(at / DAY_MS);
  const rest = at - day * DAY_MS;
  return `${dayOf(day)}T${two(Math.floor(rest / HOUR))}:${two(Math.floor((rest % HOUR) / MINUTE))}:${two(Math.floor((rest % MINUTE) / 1000))}.${String(rest % 1000).padStart(3, '0')}Z`;
}

/** The day a row or a door gives, whatever stands behind it. */
export const dayIn = (value: unknown): string | null => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : null);

/** What a row of the list says: the offset at the start, and each change with its moment. */
type Changes = readonly [number, readonly (readonly [number, number])[]];
const read = new Map<string, Changes>();
function changesIn(row: string): Changes {
  const known = read.get(row);
  if (known !== undefined) return known;
  const [first = '0', ...rest] = row.split(' ');
  const changes: [number, number][] = [];
  if (rest.length === 4 && !row.includes(':')) {
    // Back and forth between two offsets, so many weeks apart (`short` in scripts/zones.mjs).
    const [other = '0', start = '0', shift = '0', weeks = ''] = rest;
    let minute = parseInt(start, 36);
    changes.push([minute * MINUTE, Number(other)]);
    [...weeks].forEach((letter, i) => {
      minute += parseInt(letter, 36) * 10_080 + (i % 2 === 0 ? 1 : -1) * Number(shift);
      changes.push([minute * MINUTE, Number(i % 2 === 0 ? first : other)]);
    });
  } else {
    for (const change of rest) {
      const [minute = '', next = '0'] = change.split(':');
      changes.push([parseInt(minute, 36) * MINUTE, Number(next)]);
    }
  }
  const out: Changes = [Number(first), changes];
  read.set(row, out);
  return out;
}

/** Minutes a zone is ahead of UTC at a moment; null for a zone this list does not have. */
export function offsetAt(zone: string, at: number): number | null {
  const name = zone.split('/').join('~');
  const row = name === '' || name.includes(' ') ? undefined : ZONES.find(([names]) => ` ${names} `.includes(` ${name} `));
  if (row === undefined) return null;
  const [first, changes] = changesIn(row[1]);
  let offset = first;
  for (const [from, next] of changes) {
    if (from > at) break;
    offset = next;
  }
  return offset;
}

/** The day it is at a place at a moment; null for a zone nobody knows. */
export function dayAt(zone: string, at: number): string | null {
  const offset = offsetAt(zone, at);
  return offset === null ? null : dayOf(Math.floor((at + offset * MINUTE) / DAY_MS));
}

/** The moment a day begins at a place (UTC's for a zone nobody knows). */
export function dayBegins(zone: string, day: string): number {
  const midnight = dayNumber(day) * DAY_MS;
  const guess = midnight - (offsetAt(zone, midnight) ?? 0) * MINUTE;
  return midnight - (offsetAt(zone, guess) ?? 0) * MINUTE;
}

/** A moment to its whole minute, as every screen shows it: what is shown adds up to what is counted. */
/** The clock of a place that names none: the one of whoever looks, which is where the business is. */
export const hereZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export const toMinute = (at: number): number => Math.floor(at / MINUTE) * MINUTE;
export const minutesBetween = (from: number, to: number): number => Math.round((toMinute(to) - toMinute(from)) / MINUTE);
