/** What a page reads, kept as it stands while others work on it too, and one save at a time. */
import liveKit from '@adminium/add-on-contracts/runtime/data';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useRecords, type AddOnTranslate, type DataError } from '../../shared/host.ts';
import { refusalOf, type Ports } from './ports.ts';

export interface Loaded<T> {
  data: T | null;
  error: DataError | null;
  reload: () => Promise<void>;
  retry: () => void;
}
/** Not there on an older dashboard, nor in a test: the page is then read again when somebody comes back to it. */
const follow = (liveKit as unknown as { useLiveTable?: (table: string, options?: { enabled?: boolean }) => unknown }).useLiveTable ?? ((): undefined => undefined);

/** Reads by `key`, again after every save of the page, when somebody comes back to it after a while, and when anybody changes a row of `watch`. */
export function useLoad<T>(ports: Ports, key: string, load: (ports: Ports) => Promise<T>, watch?: string): Loaded<T> {
  const [state, setState] = useState<{ key: string; data: T } | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  const count = useRef(0);
  const latest = useRef(load);
  latest.current = load;
  const reload = useCallback(async (): Promise<void> => {
    // Of two reads on their way the later one counts.
    const mine = (count.current += 1);
    try {
      const data = await latest.current(ports);
      if (mine !== count.current) return;
      setState({ key, data });
      setError(null);
    } catch (caught) {
      if (mine === count.current) setError(refusalOf(caught));
    }
  }, [ports, key]);
  useEffect(() => void reload(), [reload, turn]);
  useEffect(() => {
    let left = Date.now();
    const back = (): void => {
      if (document.visibilityState === 'hidden') left = Date.now();
      else if (Date.now() - left > 20_000) setTurn((now) => now + 1);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);
  const at = { table: watch ?? 'settings', enabled: watch !== undefined };
  follow(at.table, at);
  const seen = useRecords(at.table, { pageSize: 199, sort: [{ column: 'id', direction: 'desc' }], enabled: at.enabled });
  const sign = !at.enabled || seen.loading || seen.error !== null ? null : JSON.stringify(seen.rows);
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (sign === null || sign === last.current) return;
    // The first one is what the page has just read itself.
    if (last.current !== null) void reload();
    last.current = sign;
  }, [sign, reload]);
  const data = state !== null && state.key === key ? state.data : null;
  return { data, error: data === null ? error : null, reload, retry: useCallback(() => (setError(null), setTurn((now) => now + 1)), []) };
}

/** What Adminium's no means here, in one sentence. */
export function refusedWords(t: AddOnTranslate, error: DataError): string {
  switch (error.code) {
    case 'WRITE_CONFLICT':
    case 'ROW_CHANGED':
    case 'STATE_MOVE_REFUSED':
    case 'BOOKING_BUSY':
      return t('shared.setup.meanwhile', 'Somebody else changed this a moment ago. It now shows how it stands. Look again.');
    case 'BOOKING_TAKEN':
      return t('shared.setup.taken', 'This van is on another round at that time. Choose another one.');
    case 'RATE_LIMITED':
      return t('shared.setup.tooFast', 'Too many saves in one minute. Wait a moment and press again: what is done stays done.');
    case 'FORBIDDEN':
    case 'TABLE_FORBIDDEN':
    case 'COLUMN_FORBIDDEN':
      return t('shared.setup.forbidden', 'You do not have permission to do this.');
    case 'NOT_FOUND':
      return t('shared.setup.gone', 'This is not there any more.');
    case 'UNIQUE_VIOLATION':
      return t('shared.setup.already', 'This is there already.');
    default:
      return error.message !== '' ? error.message : t('shared.setup.other', 'This could not be saved. Try again.');
  }
}

export interface Busy {
  busy: boolean;
  /** Why the last save was refused, in words. */
  trouble: string | null;
  clear: () => void;
  /** Saves, then reads the page again. False when it was refused. */
  run: (act: () => Promise<unknown>) => Promise<boolean>;
}
export function useBusy(t: AddOnTranslate, reload: () => Promise<void>): Busy {
  const [busy, setBusy] = useState(0);
  const [trouble, setTrouble] = useState<string | null>(null);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef({ t, reload });
  latest.current = { t, reload };
  const run = useCallback((act: () => Promise<unknown>): Promise<boolean> => {
    setBusy((now) => now + 1);
    // Two quick presses are two saves, one after the other.
    const mine = line.current.then(async () => {
      setTrouble(null);
      let done = true;
      try {
        await act();
      } catch (caught) {
        setTrouble(refusedWords(latest.current.t, refusalOf(caught)));
        done = false;
      }
      await latest.current.reload();
      setBusy((now) => now - 1);
      return done;
    });
    line.current = mine;
    return mine;
  }, []);
  return { busy: busy > 0, trouble, clear: useCallback(() => setTrouble(null), []), run };
}
