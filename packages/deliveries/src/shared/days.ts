/**
 * WHEN AND WHERE A SHOP DELIVERS: the days it goes out, the days it is closed,
 * its fixed windows and the postcodes of its areas. No screen and no read in
 * here: the set-up keeps them and the office asks them, by the same rules.
 */
import { addDays, isDay } from './clock.ts';

export interface Window {
  id: string;
  from: string;
  to: string;
}
export interface Closed {
  id: string;
  day: string;
  name: string;
}
export interface Area {
  id: string;
  name: string;
  /** As it was typed: "37170, 3718*, 37190-37199". */
  codes: string;
  /** The days it is driven to, 1 for Monday; empty: whenever the shop goes out. */
  days: string;
  active: boolean;
}
export interface Law {
  openDays: string;
  windows: readonly Window[];
  closed: readonly Closed[];
  areas: readonly Area[];
}
export const EVERY_DAY = '1234567';
/** A shop that has said nothing: any day, any place, no fixed window. */
export const NO_LAW: Law = { openDays: EVERY_DAY, windows: [], closed: [], areas: [] };

type Rows = readonly Readonly<Record<string, unknown>>[];
const said = (row: Rows[number], column: string): string => (row[column] === null || row[column] === undefined ? '' : String(row[column]));
const isOn = (row: Rows[number]): boolean => row['active'] === undefined || row['active'] === true || row['active'] === 1 || row['active'] === '1';
/** What a shop keeps of it, as its rows give it. */
export const lawIn = (openDays: unknown, rows: { windows: Rows; closed: Rows; areas: Rows }): Law => ({
  openDays: typeof openDays === 'string' && openDays !== '' ? openDays : NO_LAW.openDays,
  windows: rows.windows.map((row): Window => ({ id: said(row, 'id'), from: said(row, 'starts').slice(0, 5), to: said(row, 'ends').slice(0, 5) })).sort((a, b) => a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  closed: rows.closed.map((row): Closed => ({ id: said(row, 'id'), day: said(row, 'day').slice(0, 10), name: said(row, 'name') })).sort((a, b) => a.day.localeCompare(b.day)),
  areas: rows.areas.map((row): Area => ({ id: said(row, 'id'), name: said(row, 'name'), codes: said(row, 'postcodes'), days: said(row, 'days'), active: isOn(row) })),
});

/** 1 for Monday to 7 for Sunday. */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
/** The days in their order, each once. */
export const daysIn = (text: string): string => [...EVERY_DAY].filter((one) => text.includes(one)).join('');

/* ── postcodes ───────────────────────────────────────────────────────── */

const flat = (code: string): string => code.toUpperCase().replace(/[\s-]+/g, '');
export interface Codes {
  read: ((code: string) => boolean)[];
  /** Parts that say no postcode. */
  odd: string[];
}
/** "37170", "3718*" for all that begin so, "37190-37199" for a row of them. */
export function codesOf(text: string): Codes {
  const out: Codes = { read: [], odd: [] };
  for (const part of text.split(/[,;\n]+/).map((one) => one.trim()).filter((one) => one !== '')) {
    const row = /^(\d{3,6}) ?(?:-|–|bis|to) ?(\d{3,6})$/.exec(part);
    if (row !== null && row[1]!.length === row[2]!.length && row[1]! <= row[2]!) {
      const [, from = '', to = ''] = row;
      out.read.push((code) => code.length === from.length && code >= from && code <= to);
    } else if (/^[A-Z\d][A-Z\d ]*\*?$/i.test(part) && /\d/.test(part)) {
      const start = flat(part.replace('*', ''));
      out.read.push(part.endsWith('*') ? (code) => code.startsWith(start) : (code) => code === start);
    } else out.odd.push(part);
  }
  return out;
}
export const covers = (area: Pick<Area, 'codes'>, postcode: string): boolean => codesOf(area.codes).read.some((is) => is(flat(postcode)));
/** The first area a postcode lies in. Null: in none of them. Undefined: the shop has no areas, it drives everywhere. */
export function areaOf(law: Law, postcode: string): Area | null | undefined {
  const used = law.areas.filter((one) => one.active);
  if (used.length === 0) return undefined;
  return used.find((one) => covers(one, postcode)) ?? null;
}

/* ── days ────────────────────────────────────────────────────────────── */

export type Shut = { why: 'weekday' } | { why: 'closed'; name: string } | { why: 'area'; area: Area };
/** Why nothing goes out on a day, to this area where one is named; null when it does. */
export function shutOn(law: Law, day: string, area?: Area | null): Shut | null {
  const closed = law.closed.find((one) => one.day === day);
  if (closed !== undefined) return { why: 'closed', name: closed.name };
  if (law.openDays !== '' && !law.openDays.includes(String(weekdayOf(day)))) return { why: 'weekday' };
  if (area !== undefined && area !== null && area.days !== '' && !area.days.includes(String(weekdayOf(day)))) return { why: 'area', area };
  return null;
}
/** The first day from `day` on, that day included, on which it goes out. Null where none comes within a year. */
export function nextOpen(law: Law, day: string, area?: Area | null): string | null {
  for (let at = 0; at < 366; at += 1) if (shutOn(law, addDays(day, at), area) === null) return addDays(day, at);
  return null;
}

/** The next days it goes out on, from `day` on. A shop that never does is offered the plain ones. */
export function nextDays(law: Law, day: string, count: number): string[] {
  const out: string[] = [];
  for (let next = nextOpen(law, day); next !== null && out.length < count; next = nextOpen(law, addDays(next, 1))) out.push(next);
  return out.length > 0 ? out : Array.from({ length: count }, (_, at) => addDays(day, at));
}

/* ── windows ─────────────────────────────────────────────────────────── */

const minutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const isTime = (text: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
/** Whether a time of day lies in it. */
export const inWindow = (one: Pick<Window, 'from' | 'to'>, time: string): boolean => minutes(time) >= minutes(one.from) && minutes(time) <= minutes(one.to);
export type WindowOdd = 'time' | 'order' | 'same';
/** What is wrong with a window somebody typed; null when nothing is. Windows may overlap: a morning and a whole day can stand beside each other. */
export function oddWindow(typed: Pick<Window, 'from' | 'to'>, others: readonly Pick<Window, 'from' | 'to'>[]): WindowOdd | null {
  if (!isTime(typed.from) || !isTime(typed.to)) return 'time';
  if (minutes(typed.to) - minutes(typed.from) < 15) return 'order';
  return others.some((one) => one.from === typed.from && one.to === typed.to) ? 'same' : null;
}
/** The fixed window a van's time falls into: the shortest that holds it, else the nearest. Null where the shop has none: the window is then laid around the time. */
export function windowFor(law: Law, time: string): Window | null {
  const at = minutes(time);
  const far = (one: Window): number => (at < minutes(one.from) ? minutes(one.from) - at : at >= minutes(one.to) ? at - minutes(one.to) + 1 : 0);
  return [...law.windows].sort((a, b) => far(a) - far(b) || minutes(a.to) - minutes(a.from) - (minutes(b.to) - minutes(b.from)) || a.from.localeCompare(b.from))[0] ?? null;
}

/** Whether somebody is there on a day: not away, and one of the days they usually drive. */
export type Off = 'away' | 'weekday' | 'notNow' | null;
export function offOn(one: { active: boolean; days: string; awayFrom: string | null; awayTo: string | null }, day: string): Off {
  if (!one.active) return 'notNow';
  if (one.awayFrom !== null && one.awayFrom <= day && (one.awayTo === null || one.awayTo >= day)) return 'away';
  return one.days !== '' && !one.days.includes(String(weekdayOf(day))) ? 'weekday' : null;
}
export const isSpan = (from: string, to: string): boolean => isDay(from) && (to === '' || (isDay(to) && to >= from));
