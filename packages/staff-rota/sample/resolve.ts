/**
 * THE SAMPLE ON A CERTAIN DAY: its directives read as Adminium reads them, for
 * a moment, a time zone and a language. For the tests, which add it on every
 * day of a year, and for the demo, which has no Adminium.
 */
import { addDays, dayAt, dayNumber, dayOf, isoOf, monthEnd, offsetAt, weekday } from '../src/shared/time.ts';
import type { Bundle, Row } from './bundle.ts';

export type Value = string | number | boolean | null;
export type Rows = Record<string, Record<string, Value>[]>;
export interface Moment {
  now: number;
  zone: string;
  locale: string;
}
const ANCHORS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const MINUTE = 60_000;

/** A time on the clock of a zone. One that the clocks skip is the first after it. */
const known = new Map<string, number>();
export function instantOf(zone: string, day: string, clock: string): number {
  const key = `${zone} ${day} ${clock}`;
  const held = known.get(key);
  if (held !== undefined) return held;
  const wall = dayNumber(day) * 86_400_000 + (Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5))) * MINUTE;
  const guess = wall - offsetAt(zone, wall)! * MINUTE;
  const at = wall - offsetAt(zone, guess)! * MINUTE;
  known.set(key, at);
  return at;
}
const lasts = (duration: string): number => {
  const found = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?$/.exec(duration);
  if (found === null) throw new Error(`no such duration: ${duration}`);
  return ((Number(found[1] ?? 0) * 24 + Number(found[2] ?? 0)) * 60 + Number(found[3] ?? 0)) * MINUTE;
};

export function resolveSample(bundle: Bundle, { now, zone, locale }: Moment): Rows {
  const today = dayAt(zone, now)!;
  const keys = new Map<string, number>();
  const dayOfDirective = (one: Row): string => {
    if (typeof one['@month'] === 'number') {
      const month = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 + one['@month'];
      const first = `${String(Math.floor(month / 12))}-${String((month % 12) + 1).padStart(2, '0')}-01`;
      return [addDays(first, Number(one['@dom']) - 1), monthEnd(first)].sort()[0]!;
    }
    const days = Number(one['@day']);
    if (one['@week'] === true) {
      let shift = ANCHORS.indexOf(bundle.weekAnchor) - weekday(today);
      if (shift > 3) shift -= 7;
      if (shift < -3) shift += 7;
      return addDays(today, shift + days);
    }
    if (one['@workdays'] === true) {
      let at = dayNumber(today);
      while (weekday(dayOf(at)) > 4) at += 1;
      for (let left = Math.abs(days); left > 0; ) if (weekday(dayOf((at += Math.sign(days)))) < 5) left -= 1;
      return dayOf(at);
    }
    return addDays(today, days);
  };
  const read = (value: unknown): Value => {
    if (typeof value !== 'object' || value === null) return value as Value;
    const one = value as Row;
    if (typeof one['@ref'] === 'string') {
      const key = keys.get(one['@ref']);
      if (key === undefined) throw new Error(`"${one['@ref']}" was not written`);
      return key;
    }
    if (typeof one['@ago'] === 'string') return isoOf(now - lasts(one['@ago']));
    if (typeof one['@t'] === 'object') return (one['@t'] as Record<string, string>)[locale] ?? (one['@t'] as Record<string, string>)['en-US']!;
    const day = dayOfDirective(one);
    return typeof one['@time'] === 'string' ? isoOf(instantOf(zone, day, one['@time'])) : day;
  };
  const out: Rows = {};
  for (const { ref, rows } of bundle.tables) {
    out[ref] = [];
    for (const row of rows) {
      const { '@label': label, '@byStay': stay, '@onlyIfEmpty': _only, '@fillEmpty': _fill, ...plain } = row;
      let columns: Row = plain;
      if (stay !== undefined) {
        const { from, to, before, during, after } = stay as Record<'from' | 'to' | 'before' | 'during' | 'after', Row | undefined>;
        const [begins, ends] = [Date.parse(String(read(from))), Date.parse(String(read(to)))];
        const { '@skip': skip, ...more } = (now < begins ? before : now < ends ? during : after) ?? {};
        if (skip === true) continue;
        columns = { ...columns, ...more };
      }
      const id = out[ref].length + 1;
      out[ref].push({ id, ...Object.fromEntries(Object.entries(columns).map(([name, value]) => [name, read(value)])) });
      if (typeof label === 'string') keys.set(label, id);
    }
  }
  return out;
}
