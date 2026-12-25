/** How these pages say days, numbers and lengths of time. */
import { useMemo } from 'react';

import { useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { dayAt, zoneHere } from '../../../import/time.ts';

const DAY = 86_400_000;
export interface Say {
  locale: string;
  zone: string;
  /** Fri 12 Mar; with its year where that is not the one of `today`. */
  day: (day: string) => string;
  /** The day of a moment. */
  dayOf: (at: number | null) => string;
  month: (day: string) => string;
  weekday: (day: string, how?: 'long' | 'short') => string;
  number: (value: number) => string;
  time: (clock: string) => string;
  span: (from: string, to: string) => string;
  list: (words: readonly string[]) => string;
}
export function sayIn(locale: string, zone: string, today: string): Say {
  const make = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', ...options });
  const near = make({ weekday: 'short', day: 'numeric', month: 'short' });
  const far = make({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  const month = make({ month: 'long', year: 'numeric' });
  const names = { long: make({ weekday: 'long' }), short: make({ weekday: 'short' }) };
  const clock = make({ hour: 'numeric', minute: '2-digit' });
  const number = new Intl.NumberFormat(locale);
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  const at = (day: string): Date => new Date(`${day}T00:00:00Z`);
  const time = (value: string): Date => new Date(`2027-01-01T${value}:00Z`);
  // The year is only said where somebody could take it for another one.
  const day = (value: string): string => (Math.abs(at(value).getTime() - at(today).getTime()) > 300 * DAY ? far : near).format(at(value));
  return {
    locale,
    zone,
    day,
    dayOf: (value) => (value === null ? '' : day(dayAt(zone, value))),
    month: (value) => month.format(at(value)),
    weekday: (value, how = 'long') => names[how].format(at(value)),
    number: (value) => number.format(value),
    time: (value) => clock.format(time(value)),
    span: (from, to) => clock.formatRange(time(from), time(to)),
    list: (words) => list.format(words),
  };
}
export const today = (): string => dayAt(zoneHere(), Date.now());
export function useSay(): Say {
  const locale = useLocaleTag();
  const now = today();
  return useMemo(() => sayIn(locale, zoneHere(), now), [locale, now]);
}
export const daysUntil = (day: string, from: string): number => Math.round((Date.parse(day) - Date.parse(from)) / DAY);

/** "in 9 days", "today", "3 days over". */
export function untilWords(t: AddOnTranslate, days: number, say: Say): string {
  if (days === 0) return t('shared.setup.today', 'today');
  if (days === 1) return t('shared.setup.tomorrow', 'tomorrow');
  if (days > 1) return t('shared.setup.inDays', 'in {n} days', { n: say.number(days) });
  if (days === -1) return t('shared.setup.oneOver', '1 day over');
  return t('shared.setup.daysOver', '{n} days over', { n: say.number(-days) });
}
/** The first day of the week where the reader lives, 1 for Monday. */
export function weekStart(locale: string): number {
  const known = new Intl.Locale(locale) as unknown as { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
  return (known.getWeekInfo?.() ?? known.weekInfo)?.firstDay ?? 1;
}
