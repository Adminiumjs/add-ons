/**
 * THE SAMPLE AT A CERTAIN MOMENT: its directives read as Adminium reads them,
 * for a moment, a time zone and a language. For the tests, which add it around
 * the year, and for the demo, which has no Adminium.
 */
import { addDays, dayAt, HOUR, iso, MINUTE, momentIn, timeAt } from '../src/shared/clock.ts';
import { weekdayOf } from '../src/shared/days.ts';
import { REASONS } from '../src/manifest/seeds.ts';
import type { Bundle, Row } from './bundle.ts';
import { TOWNS } from './facts.ts';

export type Value = string | number | boolean | null | Record<string, unknown>;
export type Values = Record<string, Value>;
export type Rows = Record<string, Values[]>;
export interface Moment {
  now: number;
  zone: string;
  locale: string;
}
const ANCHORS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const lasts = (duration: string): number => {
  const found = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(duration);
  if (found === null) throw new Error(`no such duration: ${duration}`);
  return (Number(found[1] ?? 0) * 24 + Number(found[2] ?? 0)) * HOUR + Number(found[3] ?? 0) * MINUTE;
};
/** The next full half hour of the clock on the wall, and never past midnight. */
function onGrid(zone: string, at: number, grid: number): number {
  const time = timeAt(zone, at);
  const past = Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + (at % MINUTE) / MINUTE;
  const wanted = Math.min(Math.ceil(past / grid) * grid, 1440);
  const day = dayAt(zone, at);
  return wanted === 1440 ? momentIn(zone, addDays(day, 1), '00:00') : momentIn(zone, day, `${String(Math.floor(wanted / 60)).padStart(2, '0')}:${String(wanted % 60).padStart(2, '0')}`);
}

/** A town is kept with what the list of places says of it. */
export function townOf(id: number): Record<string, unknown> | null {
  const found = Object.values(TOWNS).find((one) => one.id === id);
  return found === undefined ? null : { lat: found.lat, lng: found.lng, by: 'town', placeId: id, name: found.town, country: 'DE' };
}

/** The rows by their table, each with the number it has here; `seeded` are the rows that are there already and are only filled. */
export function resolveSample(bundle: Bundle, { now, zone, locale }: Moment): Rows {
  const today = dayAt(zone, now);
  const keys = new Map<string, number>(REASONS.map((one, at) => [`reason-${one.code}`, at + 1]));
  const dayOf = (one: Row): string => {
    if (typeof one['@month'] === 'number') {
      const month = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + one['@month'];
      const first = `${String(Math.floor(month / 12))}-${String((month % 12) + 1).padStart(2, '0')}-01`;
      return addDays(first, Number(one['@dom']) - 1);
    }
    const days = Number(one['@day']);
    if (one['@week'] !== true) return addDays(today, days);
    let shift = ANCHORS.indexOf(bundle.weekAnchor) - (weekdayOf(today) - 1);
    if (shift > 3) shift -= 7;
    if (shift < -3) shift += 7;
    return addDays(today, shift + days);
  };
  const read = (value: unknown): Value => {
    if (typeof value !== 'object' || value === null) return value as Value;
    const one = value as Row;
    if (typeof one['@ref'] === 'string') {
      const key = keys.get(one['@ref']);
      if (key === undefined) throw new Error(`"${one['@ref']}" was not written`);
      return key;
    }
    if (typeof one['@asset'] === 'string') return one['@asset'];
    if (typeof one['@ago'] === 'string') return iso(now - lasts(one['@ago']));
    if (typeof one['@in'] === 'string') return iso(onGrid(zone, now + lasts(one['@in']), Number(one['@grid'])));
    if (typeof one['@t'] === 'object') return (one['@t'] as Record<string, string>)[locale] ?? (one['@t'] as Record<string, string>)['en-US']!;
    if (typeof one['placeId'] === 'number') return townOf(one['placeId']);
    if (typeof one['lat'] === 'number') return { ...one, by: 'exact' };
    if (!Object.keys(one).some((key) => key.startsWith('@'))) return one;
    const day = dayOf(one);
    return typeof one['@time'] === 'string' ? iso(momentIn(zone, day, one['@time'])) : day;
  };
  const out: Rows = {};
  for (const { ref, rows } of bundle.tables) {
    out[ref] = rows.map((row, at) => {
      const { '@label': label, '@byStay': stay, '@onlyIfEmpty': _only, '@fillEmpty': _fill, ...plain } = row;
      let columns: Row = plain;
      if (stay !== undefined) {
        const { from, to, before, during, after } = stay as Record<'from' | 'to' | 'before' | 'during' | 'after', Row>;
        columns = { ...plain, ...(now < Date.parse(String(read(from))) ? before : now < Date.parse(String(read(to))) ? during : after) };
      }
      if (typeof label === 'string') keys.set(label, at + 1);
      return { id: at + 1, ...Object.fromEntries(Object.entries(columns).map(([name, value]) => [name, read(value)])) };
    });
  }
  return out;
}
