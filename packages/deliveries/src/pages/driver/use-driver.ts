/** The time, the rows, and whether anything gets through. */
import dataKit from '@adminium/add-on-contracts/runtime/data';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useLiveTable, useLocaleTag, useRecords, type DataError, type DataRow } from '../shared/host.ts';
import { idOf, type Round, type Rows, roundsOf, type Stop, stopsOf, text, yes } from './round.ts';
import { momentOf } from './clock.ts';
import { ask, NAMED, type Question } from './ports.ts';
import { usePhone, type Phone } from './phone.ts';

/** The time, looked at often enough, and at once when the phone is taken out again. */
export function useNow(every = 10_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const look = (): void => setNow(Date.now());
    const timer = setInterval(look, every);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [every]);
  return now;
}

/** Whether a read failed because nothing came back, and not because Adminium said no. */
export const lost = (error: DataError | null): boolean => error !== null && ['CLIENT_ERROR', 'INTERNAL', 'UPSTREAM_ERROR', 'BAD_GATEWAY', 'SERVICE_UNAVAILABLE'].includes(error.code);

interface List {
  rows: readonly DataRow[];
  loading: boolean;
  error: DataError | null;
  /** When these rows were read, where they are ones the phone kept. */
  asOf: Date | null;
  refetch: () => void;
}
const nothing: readonly DataRow[] = [];
const NONE: Question = { table: 'runs', filter: [] };

/** Four pages of a list, the most a full round needs: each is asked only when the one before it was full. */
function usePlain(_name: string, question: Question | null, _ends: boolean): List {
  const { table, filter, sort } = question ?? NONE;
  const on = question !== null;
  const options = { filter, ...(sort === undefined ? {} : { sort }), pageSize: NAMED };
  const first = useRecords(table, { ...options, enabled: on });
  const second = useRecords(table, { ...options, page: 2, enabled: on && first.hasMore });
  const third = useRecords(table, { ...options, page: 3, enabled: on && first.hasMore && second.hasMore });
  const fourth = useRecords(table, { ...options, page: 4, enabled: on && first.hasMore && second.hasMore && third.hasMore });
  const pages = [first, second, third, fourth];
  // What was on the screen stays there while the next answer is on its way: a stop more changes the question.
  const last = useRef<{ table: string; rows: readonly DataRow[] } | null>(null);
  const rows = on ? (first.hasMore ? pages.flatMap((page) => page.rows) : first.rows) : nothing;
  if (!on) last.current = null;
  else if (!first.loading && first.error === null) last.current = { table, rows };
  const shown = on && (first.loading || first.error !== null) && last.current !== null ? last.current.rows : rows;
  return {
    rows: shown,
    loading: on && first.loading && last.current === null,
    error: on ? first.error : null,
    asOf: null,
    refetch: () => {
      for (const [at, page] of pages.entries()) if (on && (at === 0 || pages[at - 1]!.hasMore)) page.refetch();
    },
  };
}

type UseKept = (name: string, options: { table: string; filter: Question['filter']; sort?: Question['sort']; enabled: boolean; until?: (rows: readonly DataRow[]) => Date | null }) => List & { live: boolean };
const useKept = (dataKit as unknown as { useKept?: UseKept }).useKept;
/** Where Adminium keeps a page for the time without a signal, the list is one of those kept; a round that is over is not. */
function useKeptRows(name: string, question: Question | null, ends: boolean): List {
  const { table, filter, sort } = question ?? NONE;
  const on = question !== null;
  const read = useKept!(name, { table, filter, ...(sort === undefined ? {} : { sort }), enabled: on, ...(ends ? { until: () => new Date(0) } : {}) });
  return { rows: on ? read.rows : nothing, loading: on && read.loading, error: on ? read.error : null, asOf: read.live ? null : read.asOf, refetch: read.refetch };
}
const useRows = useKept === undefined ? usePlain : useKeptRows;

export interface Van {
  id: string;
  name: string;
  plate: string;
  /** It must not leave the yard. */
  barred: boolean;
}
export interface VanFault {
  id: string;
  vanId: string;
  text: string;
  mustStop: boolean;
  fixed: boolean;
  since: number | null;
  by: string;
  answerBy: string;
  answer: string;
}
export interface Reason {
  id: string;
  code: string;
  name: string;
  again: boolean;
  needsPhoto: boolean;
}
export interface Shop {
  name: string;
  phone: string;
  /** What is asked for at the door. */
  door: 'name' | 'signature' | 'none';
  left: 'photo' | 'note';
  amounts: boolean;
  /** Whether the shop's mails go at all: that the van has left, that the driver is on the way. */
  tellsLeft: boolean;
  tellsNext: boolean;
}

/** A reason in the reader's language, else as the shop calls it. */
export function namedIn(row: DataRow, locale: string): string {
  let names: unknown = row['names'];
  if (typeof names === 'string') {
    try {
      names = JSON.parse(names);
    } catch {
      names = null;
    }
  }
  const all = names !== null && typeof names === 'object' ? (names as Record<string, unknown>) : {};
  const found = all[locale] ?? all[Object.keys(all).find((tag) => tag.split('-')[0] === locale.split('-')[0]) ?? ''];
  return typeof found === 'string' && found !== '' ? found : text(row['name']);
}

export interface Driver {
  phone: Phone;
  now: number;
  locale: string;
  rounds: Round[];
  stopsOf: (roundId: string) => Stop[];
  van: (id: string | null) => Van | null;
  faultsOf: (vanId: string | null) => VanFault[];
  reasons: Reason[];
  reason: (id: string | null) => Reason | null;
  shop: Shop;
  /** Set while nothing gets through: since when the list is as it is. */
  asOf: number | null;
  /** The rounds are not known yet, and may never be on this phone without a signal. */
  loading: boolean;
  error: DataError | null;
  /** The stops of the rounds on show were read at least once. */
  stopsKnown: boolean;
  refetch: () => void;
}

export function useDriver(): Driver {
  const phone = usePhone();
  const now = useNow();
  const locale = useLocaleTag();
  const { lines } = phone;
  const runs = useRows('runs', useMemo(() => ask.runs(phone.person), [phone.person]), false);
  const none: Rows = { runs: runs.rows, stops: nothing, items: nothing, handovers: nothing, tries: nothing, lateActs: nothing };
  const rounds = roundsOf(none, lines);
  // Once a round is over and everything about it has reached Adminium, its stops are asked no more and shown no more.
  const wanted = rounds.filter((round) => !round.over || phone.waiting > 0).map((round) => round.id).sort().join(',');
  const ids = useMemo(() => (wanted === '' ? [] : wanted.split(',')), [wanted]);
  const over = ids.length === 0;
  const of = (question: (ids: readonly string[]) => Question): Question | null => (over ? null : question(ids));
  const stops = useRows('stops', of(ask.stops), over);
  const named = stops.rows.map((row) => text(row['id'])).join(',');
  const items = useRows('stop_items', named === '' ? null : ask.items(named.split(',')), over);
  const handovers = useRows('handovers', of(ask.handovers), over);
  const tries = useRows('tries', of(ask.tries), over);
  const lateActs = useRows('late_acts', of(ask.lateActs), over);
  const vanIds = [...new Set(rounds.map((round) => round.vanId).filter((id): id is string => id !== null))].sort();
  const vans = useRows('vehicles', vanIds.length === 0 ? null : ask.vans(vanIds), false);
  const faults = useRows('vehicle_faults', vanIds.length === 0 ? null : ask.faults(vanIds), false);
  const reasons = useRows('fail_reasons', useMemo(ask.reasons, []), false);
  const shop = useRows('settings', useMemo(ask.shop, []), false);
  for (const table of ['runs', 'stops', 'vehicle_faults', 'vehicles']) useLiveTable(table);

  const all = [runs, stops, items, handovers, tries, lateActs, vans, faults];
  const refetch = (): void => {
    for (const list of all) list.refetch();
  };
  const latest = useRef(refetch);
  latest.current = refetch;
  useEffect(() => {
    // The live line can be down without anybody knowing. Looked at again each minute, and when the phone is taken out.
    const look = (): void => {
      if (document.visibilityState !== 'hidden') latest.current();
    };
    const timer = setInterval(look, 60_000);
    document.addEventListener('visibilitychange', look);
    window.addEventListener('online', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
      window.removeEventListener('online', look);
    };
  }, []);

  const silent = phone.offline || [runs, stops].some((list) => lost(list.error) || list.asOf !== null);
  const heard = useRef(now);
  if (!silent) heard.current = now;
  const rows: Rows = { runs: runs.rows, stops: stops.rows, items: items.rows, handovers: handovers.rows, tries: tries.rows, lateActs: lateActs.rows };
  const made = reasons.rows.filter((row) => yes(row['active'])).map((row): Reason => ({ id: text(row['id']), code: text(row['code']), name: namedIn(row, locale), again: yes(row['again']), needsPhoto: yes(row['needs_photo']) }));
  const every = reasons.rows.map((row) => ({ id: text(row['id']), name: namedIn(row, locale) }));
  const said = shop.rows[0] ?? {};
  return {
    phone,
    now,
    locale,
    rounds,
    stopsOf: (id) => stopsOf(id, rows, lines),
    van: (id) => {
      const row = vans.rows.find((one) => idOf(one['id']) === id);
      return id === null || row === undefined ? null : { id, name: text(row['name']), plate: text(row['plate']), barred: yes(row['has_bar']) };
    },
    faultsOf: (id) =>
      faults.rows
        .filter((row) => id !== null && idOf(row['vehicle_id']) === id)
        .map((row) => ({ id: text(row['id']), vanId: text(row['vehicle_id']), text: text(row['text']), mustStop: yes(row['stops_use']), fixed: row['state'] === 'fixed', since: momentOf(row['created_at']), by: text(row['raised_name']), answerBy: text(row['fixed_name']), answer: text(row['fixed_note']) })),
    reasons: made,
    reason: (id) => made.find((one) => one.id === id) ?? (every.some((one) => one.id === id) ? { ...every.find((one) => one.id === id)!, code: '', again: false, needsPhoto: false } : null),
    shop: { name: text(said['business_name']), phone: text(said['phone']), door: (idOf(said['proof_door']) as Shop['door'] | null) ?? 'name', left: said['proof_left'] === 'note' ? 'note' : 'photo', amounts: said['amount_shown'] === undefined || yes(said['amount_shown']), tellsLeft: said['tell_left'] === undefined || yes(said['tell_left']), tellsNext: said['tell_next'] === undefined || yes(said['tell_next']) },
    asOf: silent ? (runs.asOf?.getTime() ?? heard.current) : null,
    loading: runs.loading,
    error: runs.rows.length === 0 ? runs.error : null,
    stopsKnown: over || (!stops.loading && (stops.error === null || stops.rows.length > 0)),
    refetch,
  };
}
