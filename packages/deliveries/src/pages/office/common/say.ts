/** How the office says days, times, places and what became of a stop. */
import { useMemo } from 'react';

import { money, useAccess, useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { joined } from '../../shared/marks.ts';
import { leftPlace } from '../../shared/names.ts';
import type { Item, LateAct, Said, Shop, Stop, Why } from './rows.ts';
import { CLOCK, dayAt, zoneHere } from './time.ts';
import { sumOf } from './way.ts';

export interface Say {
  locale: string;
  zone: string;
  /** Fri 12 Mar */
  day: (day: string) => string;
  /** Friday */
  weekday: (day: string) => string;
  time: (at: number) => string;
  span: (from: number, to: number) => string;
  /** A day and a time, of one moment. */
  moment: (at: number) => string;
  number: (value: number) => string;
  list: (words: readonly string[]) => string;
}

export function sayIn(locale: string, zone: string): Say {
  const day = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' });
  const weekday = new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' });
  const time = new Intl.DateTimeFormat(locale, { timeZone: zone, ...CLOCK });
  const moment = new Intl.DateTimeFormat(locale, { timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', ...CLOCK });
  const number = new Intl.NumberFormat(locale);
  const list = new Intl.ListFormat(locale, { type: 'conjunction' });
  const at = (value: string): Date => new Date(`${value}T00:00:00Z`);
  return {
    locale,
    zone,
    day: (value) => day.format(at(value)),
    weekday: (value) => weekday.format(at(value)),
    time: (value) => time.format(value),
    // Over midnight each end says its day.
    span: (from, to) => (dayAt(zone, from) === dayAt(zone, to) ? `${time.format(from)}–${time.format(to)}` : `${moment.format(from)} – ${moment.format(to)}`),
    moment: (value) => moment.format(value),
    number: (value) => number.format(value),
    list: (words) => list.format(words),
  };
}
export function useSay(): Say {
  const locale = useLocaleTag();
  return useMemo(() => sayIn(locale, zoneHere()), [locale]);
}

/** A stop's own currency before the shop's: an order may come in another one. Where neither is known the figure stands bare. */
export function useAmounts(): { of: (stop: Pick<Stop, 'open' | 'currency'>) => string; sum: (stops: readonly Pick<Stop, 'open' | 'currency'>[]) => string } {
  const locale = useLocaleTag();
  const shops = (useAccess() as { currency?: string | null }).currency ?? null;
  return useMemo(
    () => ({
      of: (stop) => money(stop.open, locale, stop.currency || shops),
      // Two currencies are two sums.
      sum: (stops) => {
        const paid = stops.filter((one) => one.open !== null);
        const kinds = [...new Set(paid.map((one) => one.currency || shops))];
        return kinds.length === 0 ? money('0', locale, shops) : kinds.map((kind) => money(sumOf(paid.filter((one) => (one.currency || shops) === kind).map((one) => one.open)) ?? '0', locale, kind)).join(' + ');
      },
    }),
    [locale, shops],
  );
}

export const nameOf = (t: AddOnTranslate, stop: Pick<Stop, 'name' | 'reference'>): string => stop.name || stop.reference || t('shared.office.noName', 'No name');
export const vanName = (t: AddOnTranslate, shop: Shop, id: string | null): string => shop.vans.find((one) => one.id === id)?.name ?? t('shared.office.noVan', 'No van yet');
export const driverName = (shop: Shop, userId: string | null): string | null => (userId === null ? null : (shop.drivers.find((one) => one.userId === userId)?.name ?? null));
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] ?? name;

/** A reason in the reader's language, as the shop named it. */
export function reasonName(shop: Shop, by: { id?: string | null; code?: string }, locale: string): string {
  const reason = shop.reasons.find((one) => (by.id !== undefined && by.id !== null ? one.id === by.id : one.code === by.code));
  if (reason === undefined) return by.code ?? '';
  return reason.names[locale] ?? Object.entries(reason.names).find(([tag]) => tag.split('-')[0] === locale.split('-')[0])?.[1] ?? reason.name;
}

/** How much of something arrived broken, and how much not at all. */
export const damagedWords = (t: AddOnTranslate, count: number): string => t('shared.office.damaged', '{count, plural, one {# damaged} other {# damaged}}', { count });
export const missingWords = (t: AddOnTranslate, count: number): string => t('shared.office.missing', '{count, plural, one {# missing} other {# missing}}', { count });

export const notWantedWords = (t: AddOnTranslate, count: number): string => t('shared.office.notWanted', '{count, plural, one {# not wanted} other {# not wanted}}', { count });
/** What lacked of a thing at the door, and why; empty where nothing did. */
export const lackedWords = (t: AddOnTranslate, item: Pick<Item, 'damaged' | 'short' | 'notWanted'>): string => joined(t, item.damaged > 0 ? damagedWords(t, item.damaged) : '', item.short === 0 ? '' : item.notWanted ? notWantedWords(t, item.short) : missingWords(t, item.short));
export const partWords = (t: AddOnTranslate, part: { in: number; all: number }): string => t('shared.office.part', '{some} of {all} handed over', { some: part.in, all: part.all });

/** Why a phone's word was not counted. */
export function whyWords(t: AddOnTranslate, why: Why): string {
  switch (why) {
    case 'already':
      return t('shared.office.why.already', 'Somebody else had said what became of it');
    case 'moved':
      return t('shared.office.why.moved', 'It was not on this driver’s round any more');
    case 'over':
      return t('shared.office.why.over', 'The round had ended');
    case 'mistake':
      return t('shared.office.why.mistake', '“Handed over” was pressed by mistake');
    case 'not_after_all':
      return t('shared.office.why.notAfterAll', 'Not handed over after all');
    case 'other':
      return '';
  }
}

/** What a hand-over says, with who took it. */
export function handedOver(t: AddOnTranslate, said: Pick<Said, 'kind' | 'byCustomer' | 'toName' | 'leftAt' | 'leftWhere'>, name: string): string {
  if (said.kind === 'neighbour') return said.toName === '' ? t('shared.office.neighbour', 'A neighbour took it') : t('shared.office.neighbourNamed', 'A neighbour took it: {name}', { name: said.toName });
  if (said.kind === 'left') {
    const place = leftPlace(t, said);
    return place === '' ? t('shared.office.left', 'Left there') : t('shared.office.leftWhere', 'Left there: {place}', { place });
  }
  if (said.kind === 'counter') return t('shared.office.counter', 'Collected at the counter');
  const who = said.byCustomer ? name : said.toName;
  return who === '' ? t('shared.office.door', 'Handed over at the door') : t('shared.office.took', '{name} took it', { name: who });
}

/** What a phone said too late, or beside the stop, put together from its parts. */
export function lateWords(t: AddOnTranslate, shop: Shop, act: LateAct, name: string, locale: string): string {
  if (act.kind === 'handover') return handedOver(t, { ...act, kind: act.how }, name);
  if (act.why === 'mistake') return whyWords(t, 'not_after_all');
  const reason = act.kind === 'try' ? reasonName(shop, { id: act.reasonId ?? '' }, locale) : '';
  return reason === '' ? lateKind(t, act.kind) : reason;
}
export function lateKind(t: AddOnTranslate, kind: LateAct['kind']): string {
  if (kind === 'handover') return t('shared.office.late.handover', 'Handed over');
  if (kind === 'try') return t('shared.office.late.try', 'Could not deliver');
  return kind === 'start' ? t('shared.office.late.start', 'Started the round') : t('shared.office.late.finish', 'Finished the round');
}

/** How a stop ended, from the one word that is kept on it. It never says more than that word does. */
export function outcomeOf(t: AddOnTranslate, shop: Shop | null, stop: Pick<Stop, 'state' | 'outcome'>, locale: string): string {
  if (stop.state === 'delivered') {
    const part = /^(\d+)\/(\d+)$/.exec(stop.outcome);
    if (part !== null) return partWords(t, { in: Number(part[1]), all: Number(part[2]) });
    if (stop.outcome === 'neighbour') return t('shared.office.neighbour', 'A neighbour took it');
    if (stop.outcome === 'left') return t('shared.office.left', 'Left there');
    if (stop.outcome === 'counter') return t('shared.office.counter', 'Collected at the counter');
    return t('shared.office.door', 'Handed over at the door');
  }
  if (stop.state !== 'failed' || stop.outcome === '') return '';
  if (shop !== null) return reasonName(shop, { code: stop.outcome }, locale);
  switch (stop.outcome) {
    case 'nobody_there':
      return t('shared.office.reason.nobodyThere', 'Nobody there');
    case 'wrong_address':
      return t('shared.office.reason.wrongAddress', 'Address is wrong');
    case 'refused':
      return t('shared.office.reason.refused', 'Not accepted');
    case 'damaged':
      return t('shared.office.reason.damaged', 'Damaged');
    case 'no_access':
      return t('shared.office.reason.noAccess', 'Could not get in');
    case 'out_of_time':
      return t('shared.office.reason.outOfTime', 'Could not reach in time');
    case 'called_back':
      return t('shared.office.reason.calledBack', 'Called back by the shop');
    default:
      return stop.outcome;
  }
}
