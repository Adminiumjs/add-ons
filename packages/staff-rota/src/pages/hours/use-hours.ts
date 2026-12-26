/** What a page about hours shows, read again whenever a tap, a correction or an approval changes it: by anybody, on any device. */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAccess, useLiveTable, useRecords, type DataError, type DataFilter, type DataRow } from '../shared/host.ts';
import { useSigned } from '../week/use-week.ts';
import { loadSetUp, type SetUp } from './data.ts';
import { refusalOf, type Ports } from './ports.ts';

export interface HoursRead<T> {
  setUp: SetUp | null;
  data: T | null;
  /** The moment of the newest read or minute: what is late is measured against it. */
  now: number;
  error: DataError | null;
  /** Reads again; settles when the page shows it. */
  reload: () => Promise<void>;
  retry: () => void;
  /** While this page saves, it follows nothing and reads for itself afterwards. */
  hold: (on: boolean) => void;
}

const holds = (column: string): readonly DataFilter[] => [{ column, op: 'notEmpty' }];

/** One small question a table, asked again when the table moves: the newest row, and nothing of the others. */
function useNewest(table: string, column: string, enabled: boolean): string | null {
  const read = useRecords(table, { filter: column === 'id' ? [] : holds(column), sort: [{ column, direction: 'desc' }], pageSize: 1, enabled });
  if (!enabled || read.loading) return null;
  if (read.error !== null) return 'closed';
  const row = (read.rows as readonly DataRow[])[0];
  return row === undefined ? 'none' : `${String(row['id'])}:${String(row[column])}`;
}

export function useHours<T>(ports: Ports, load: (setUp: SetUp, now: number) => Promise<T>, key: string | null): HoursRead<T> {
  const access = useAccess();
  const planner = access.canCreate('places');
  const { signed, error: signedError, again } = useSigned();
  const userId = signed?.userId ?? null;
  const [setUp, setSetUp] = useState<SetUp | null>(null);
  const [data, setData] = useState<{ key: string; read: T } | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [quiet, setQuiet] = useState(false);
  const latest = useRef({ load, setUp });
  latest.current = { load, setUp };
  const count = useRef(0);

  useEffect(() => {
    let left = Date.now();
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    // Somebody coming back after a while finds new people and numbers.
    const back = (): void => {
      if (document.visibilityState === 'hidden') left = Date.now();
      else if (Date.now() - left > 60_000) setTurn((one) => one + 1);
    };
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, []);

  useEffect(() => {
    if (userId === null || !access.ready) return;
    let here = true;
    loadSetUp(ports, { userId, planner }).then(
      (read) => here && setSetUp(read),
      (caught: unknown) => here && setError(refusalOf(caught)),
    );
    return () => {
      here = false;
    };
  }, [ports, userId, planner, access.ready, turn]);

  const reload = useCallback(async (): Promise<void> => {
    const known = latest.current.setUp;
    if (known === null || key === null) return;
    const mine = (count.current += 1);
    try {
      const at = Date.now();
      const read = await latest.current.load(known, at);
      // Of two reads on their way the later one counts.
      if (mine !== count.current) return;
      setData({ key, read });
      setNow(at);
      setError(null);
    } catch (caught) {
      if (mine === count.current) setError(refusalOf(caught));
    }
  }, [key]);
  useEffect(() => void reload(), [reload, setUp]);

  const shown = data !== null && data.key === key ? data.read : null;
  const follow = shown !== null && !quiet;
  for (const table of ['stint_versions', 'corrections', 'sheets', 'taps']) useLiveTable(table, { enabled: shown !== null });
  const pulse = [useNewest('stint_versions', 'id', follow), useNewest('corrections', 'id', follow), useNewest('corrections', 'decided_at', follow), useNewest('sheets', 'approved_at', follow), useNewest('taps', 'id', follow)];
  const beat = pulse.includes(null) ? null : pulse.join(' ');
  const last = useRef<string | null>(null);
  useEffect(() => {
    // After a save of its own the page has read already: what is newest then is where it goes on from.
    if (!follow) last.current = null;
    if (beat === null || beat === last.current) return;
    const first = last.current === null;
    last.current = beat;
    if (first) return;
    const timer = setTimeout(() => void reload(), 400);
    return () => clearTimeout(timer);
  }, [beat, follow, reload]);

  const failed = signedError ?? error;
  return { setUp, data: shown, now, error: failed, reload, hold: setQuiet, retry: useCallback(() => (again(), setError(null), setTurn((one) => one + 1)), [again]) };
}
