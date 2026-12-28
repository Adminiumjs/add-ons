/** What a screen of the office reads, kept as it stands while others work on it too, and one save at a time. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useLiveTable as follow, useRecords, type AddOnTranslate, type DataError, type DataRow } from '../../shared/host.ts';
import { findPlaces, linkLate, Meanwhile, NoSignIn } from './acts.ts';
import { loadShop, type Followed } from './load.ts';
import { refusalOf, type Ports } from './ports.ts';
import type { Shop, Stop } from './rows.ts';

const PAGE = 199;
/** What two reads of the same list must agree in. */
const signOf = (rows: readonly DataRow[], columns: readonly string[]): string =>
  rows
    .slice(0, PAGE)
    .map((row) => columns.map((column) => (typeof row[column] === 'object' && row[column] !== null ? JSON.stringify(row[column]) : String(row[column] ?? ''))).join('|'))
    .join('\n');
const NOTHING: Followed = { table: 'stops', filter: [], columns: [], rows: [] };

/** One list, watched. Says when what others see is no longer what this screen shows. */
function useFollowed(one: Followed | undefined, quiet: boolean, changed: (sign: string) => void): void {
  const at = one ?? NOTHING;
  const on = one !== undefined && !quiet;
  follow(at.table, { enabled: on });
  const now = useRecords(at.table, { filter: at.filter, sort: [{ column: 'id', direction: 'asc' }], pageSize: PAGE, enabled: on });
  const seen = !on || now.loading || now.error !== null ? null : signOf(now.rows as readonly DataRow[], at.columns);
  const shown = useMemo(() => signOf(at.rows, at.columns), [at]);
  const asked = useRef('');
  const say = useRef(changed);
  say.current = changed;
  useEffect(() => {
    if (seen === null || seen === shown || seen === asked.current) return;
    // Once it has come to rest: a round of sixty stops being filled is sixty changes.
    const timer = setTimeout(() => {
      asked.current = seen;
      say.current(seen);
    }, 400);
    return () => clearTimeout(timer);
  }, [seen, shown]);
}

export interface OfficeRead<T> {
  shop: Shop | null;
  data: T | null;
  error: DataError | null;
  reload: () => Promise<void>;
  retry: () => void;
  hold: (on: boolean) => void;
}

/** Reads the shop once and the screen's own rows by `key`; reads those again whenever somebody changes them, on this screen or another. */
export function useOffice<T extends { follows: readonly Followed[] }>(ports: Ports, key: string, load: (ports: Ports) => Promise<T>): OfficeRead<T> {
  const [shop, setShop] = useState<Shop | null>(null);
  const [data, setData] = useState<{ key: string; read: T } | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  const [quiet, setQuiet] = useState(false);
  const count = useRef(0);
  const latest = useRef(load);
  latest.current = load;

  useEffect(() => {
    let here = true;
    loadShop(ports).then(
      (read) => here && setShop(read),
      (caught: unknown) => here && setError(refusalOf(caught)),
    );
    return () => {
      here = false;
    };
  }, [ports, turn]);

  const reload = useCallback(async (): Promise<void> => {
    // Of two reads on their way the later one counts.
    const mine = (count.current += 1);
    try {
      const read = await latest.current(ports);
      if (mine !== count.current) return;
      setData({ key, read });
      setError(null);
    } catch (caught) {
      if (mine === count.current) setError(refusalOf(caught));
    }
  }, [ports, key]);
  useEffect(() => void reload(), [reload, turn]);

  // Somebody coming back after a while finds new vans, people and orders.
  useEffect(() => {
    let left = Date.now();
    const back = (): void => {
      if (document.visibilityState === 'hidden') left = Date.now();
      else if (Date.now() - left > 60_000) setTurn((now) => now + 1);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  const shown = data !== null && data.key === key ? data.read : null;
  const again = useCallback(() => void reload(), [reload]);
  useFollowed(shown?.follows[0], quiet, again);
  useFollowed(shown?.follows[1], quiet, again);
  useFollowed(shown?.follows[2], quiet, again);
  return { shop, data: shown, error: shown === null || shop === null ? error : null, reload, hold: setQuiet, retry: useCallback(() => (setError(null), setTurn((now) => now + 1)), []) };
}

/** Gives stops that came without a place the one their address is known by, once each while the screen is open. It is a help and no more: refused, the stops stay as they are. */
export function usePlaces(ports: Ports, stops: readonly Stop[] | undefined, reload: () => Promise<void>): void {
  const tried = useRef(new Set<string>());
  useEffect(() => {
    if (stops === undefined) return;
    const fresh = stops.filter((one) => one.place === null && one.releasedAt === null && (one.state === 'waiting' || one.state === 'planned') && !tried.current.has(`${one.id} ${one.door}`));
    if (fresh.length === 0) return;
    for (const one of fresh) tried.current.add(`${one.id} ${one.door}`);
    findPlaces(ports, fresh).then(
      (placed) => (placed > 0 ? reload() : undefined),
      () => undefined,
    );
  }, [ports, stops, reload]);
}

/** Links what phones said before such messages were linked, once while the screen is open. Refused, they stay as they are and go after their ninety days. */
export function useLateLinks(ports: Ports): void {
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    linkLate(ports).catch(() => undefined);
  }, [ports]);
}

export interface Trouble {
  title: string;
  body: string;
}
export function troubleOf(t: AddOnTranslate, caught: unknown): Trouble {
  const title = t('shared.office.notSaved', 'Not saved.');
  if (caught instanceof Meanwhile) return { title, body: t('shared.office.meanwhile', 'Somebody else changed this a moment ago. It now shows how it stands. Look again.') };
  if (caught instanceof NoSignIn) return { title, body: t('shared.office.noSignIn', '{name} has no sign-in yet: invite them in the set-up, under “Vans and drivers”.', { name: caught.who }) };
  return { title, body: refusedWords(t, refusalOf(caught)) };
}
/** What Adminium's no means here, in one sentence. */
export function refusedWords(t: AddOnTranslate, error: DataError): string {
  switch (error.code) {
    case 'WRITE_CONFLICT':
    case 'ROW_CHANGED':
    case 'BOOKING_BUSY':
      return t('shared.office.meanwhile', 'Somebody else changed this a moment ago. It now shows how it stands. Look again.');
    case 'STATE_MOVE_REFUSED':
      return t('shared.office.moved', 'It is no longer as it was here a moment ago, or something it needs is missing. It now shows how it stands.');
    case 'RATE_LIMITED':
      return t('shared.office.tooFast', 'Too many saves in one minute. Wait a moment and press again: what is done stays done.');
    case 'BOOKING_TAKEN':
      return t('shared.office.taken', 'This van or this driver is on another round at that time.');
    case 'FORBIDDEN':
    case 'TABLE_FORBIDDEN':
    case 'COLUMN_FORBIDDEN':
      return t('shared.office.forbidden', 'You do not have permission to do this.');
    case 'NOT_FOUND':
      return t('shared.office.gone', 'This is not there any more.');
    default:
      return error.message !== '' ? error.message : t('shared.office.other', 'This could not be saved. Try again.');
  }
}

export interface Busy {
  busy: boolean;
  trouble: Trouble | null;
  clear: () => void;
  /** Saves, then reads the screen again. False when it was refused. */
  run: (act: () => Promise<void>) => Promise<boolean>;
}
export function useBusy(t: AddOnTranslate, { reload, hold }: Pick<OfficeRead<unknown>, 'reload' | 'hold'>): Busy {
  const [busy, setBusy] = useState(0);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef({ t, reload });
  latest.current = { t, reload };
  const run = useCallback(
    (act: () => Promise<void>): Promise<boolean> => {
      setBusy((now) => now + 1);
      hold(true);
      // Two quick taps are two saves, one after the other: the second one sees what the first one did.
      const mine = line.current.then(async () => {
        setTrouble(null);
        let done = true;
        try {
          await act();
        } catch (caught) {
          setTrouble(troubleOf(latest.current.t, caught));
          done = false;
        }
        await latest.current.reload();
        setBusy((now) => {
          if (now === 1) hold(false);
          return now - 1;
        });
        return done;
      });
      line.current = mine;
      return mine;
    },
    [hold],
  );
  return { busy: busy > 0, trouble, clear: useCallback(() => setTrouble(null), []), run };
}
