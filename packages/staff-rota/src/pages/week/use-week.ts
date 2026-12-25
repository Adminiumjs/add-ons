/** The week a screen shows, read again whenever somebody changes it: on this tablet, on the other one, or in a phone's request. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { api, useAccess, useLiveTable, useRecords, type DataError, type DataRow } from '../shared/host.ts';
import { signatureOf } from './check.ts';
import { loadSetUp, loadWeek, shiftIn, weekIn, type Place, type SetUp, type WeekData } from './data.ts';
import { refusalOf, type Ports } from './ports.ts';
import { addDays } from '../../shared/time.ts';

export interface Signed {
  userId: string;
}

const get = (api as { get: (path: string) => Promise<unknown> }).get;

/** What this Adminium is called, for a printed page; nothing where nobody gave it a name. */
export const houseName = (): Promise<string> =>
  get('/api/v1/branding').then(
    (reply) => {
      const name = (reply as { data?: { appName?: unknown } } | null)?.data?.appName;
      return typeof name === 'string' && name !== 'Adminium' ? name : '';
    },
    () => '',
  );

export function useSigned(): { signed: Signed | null; error: DataError | null; again: () => void } {
  const [signed, setSigned] = useState<Signed | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    let here = true;
    get('/api/v1/bootstrap')
      .then((reply) => here && setSigned({ userId: String((reply as { data?: { user?: { id?: unknown } } }).data?.user?.id ?? '') }))
      .catch((caught: unknown) => here && setError(refusalOf(caught)));
    return () => {
      here = false;
    };
  }, [turn]);
  return { signed, error, again: useCallback(() => (setError(null), setTurn((now) => now + 1)), []) };
}

export interface WeekRead {
  setUp: SetUp | null;
  data: WeekData | null;
  error: DataError | null;
  /** Reads again; settles when the screen shows it. */
  reload: () => Promise<void>;
  retry: () => void;
  /** While this screen saves it follows nothing: every save would have three lists read again, and it reads for itself once it is done. */
  hold: (on: boolean) => void;
}

/** What two reads of the same weeks must agree in. */
const markOf = (weeks: readonly { id: string; state: string; known: unknown; sent: unknown }[], shifts: Parameters<typeof signatureOf>[0]): string => `${weeks.map((week) => `${week.id}:${week.state}:${JSON.stringify(week.known)}`).sort().join(' ')}|${signatureOf(shifts)}`;

export function useWeek(ports: Ports, userId: string | null, pick: (setUp: SetUp) => readonly Place[], day: string | null, pickKey: string): WeekRead {
  const access = useAccess();
  const planner = access.canCreate('places');
  const [setUp, setSetUp] = useState<SetUp | null>(null);
  const [data, setData] = useState<{ key: string; read: WeekData } | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  const latest = useRef({ pick, setUp });
  latest.current = { pick, setUp };
  const count = useRef(0);
  const held = useRef(false);
  const [quiet, setQuiet] = useState(false);
  const hold = useCallback((on: boolean): void => {
    held.current = on;
    setQuiet(on);
  }, []);

  // Somebody coming back after a while finds new people, jobs and numbers.
  useEffect(() => {
    let left = Date.now();
    const back = (): void => {
      if (document.visibilityState === 'hidden') left = Date.now();
      else if (Date.now() - left > 60_000) setTurn((now) => now + 1);
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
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

  const key = `${day ?? ''}|${pickKey}`;
  const reload = useCallback(async (): Promise<void> => {
    const now = latest.current.setUp;
    if (now === null || day === null) return;
    // Of two reads on their way the later one counts.
    const mine = (count.current += 1);
    try {
      const read = await loadWeek(ports, now, latest.current.pick(now), day);
      if (mine === count.current) {
        setData({ key, read });
        setError(null);
      }
    } catch (caught) {
      if (mine === count.current) setError(refusalOf(caught));
    }
  }, [ports, day, key]);
  useEffect(() => void reload(), [reload, setUp]);

  const shown = data !== null && data.key === key ? data.read : null;
  const weekIds = useMemo(() => (shown?.weeks ?? []).flatMap((one) => (one.week === null ? [] : [Number(one.week.id)])), [shown]);
  const placeIds = useMemo(() => (shown?.weeks ?? []).map((one) => Number(one.place.id)), [shown]);
  const starts = useMemo(() => [...new Set((shown?.weeks ?? []).map((one) => one.weekOf))], [shown]);
  for (const table of ['shifts', 'weeks', 'week_private', 'shift_answers']) useLiveTable(table, { enabled: shown !== null });
  const weeksNow = useRecords('weeks', { filter: [{ column: 'place_id', op: 'in', value: placeIds }, { column: 'week_of', op: 'in', value: starts }], pageSize: 50, enabled: shown !== null && !quiet });
  const keptNow = useRecords('week_private', { filter: [{ column: 'week_id', op: 'in', value: weekIds }], pageSize: 50, enabled: weekIds.length > 0 && !quiet });
  const shiftsNow = useRecords('shifts', { filter: [{ column: 'week_id', op: 'in', value: weekIds }], sort: [{ column: 'id', direction: 'asc' }], pageSize: 199, enabled: weekIds.length > 0 && !quiet });
  const more = useRecords('shifts', { filter: [{ column: 'week_id', op: 'in', value: weekIds }], sort: [{ column: 'id', direction: 'asc' }], page: 2, pageSize: 199, enabled: weekIds.length > 0 && !quiet && shiftsNow.hasMore });
  const seen = useMemo(() => {
    if (shown === null || quiet || weeksNow.loading || keptNow.loading || shiftsNow.loading || more.loading || weeksNow.error !== null || keptNow.error !== null || shiftsNow.error !== null) return null;
    const weeks = (weeksNow.rows as readonly DataRow[]).map((row) => weekIn(row, (keptNow.rows as readonly DataRow[]).find((kept) => String(kept['week_id']) === String(row['id'])))).filter((week) => shown.weeks.some((one) => one.place.id === week.placeId && one.weekOf === week.weekOf));
    const rows = weekIds.length === 0 ? [] : [...(shiftsNow.rows as readonly DataRow[]), ...(shiftsNow.hasMore ? (more.rows as readonly DataRow[]) : [])];
    return markOf(weeks, rows.map((row) => shiftIn(row, () => 'UTC')));
  }, [shown, quiet, weekIds, weeksNow.rows, weeksNow.loading, weeksNow.error, keptNow.rows, keptNow.loading, keptNow.error, shiftsNow.rows, shiftsNow.hasMore, shiftsNow.loading, shiftsNow.error, more.rows, more.loading]);
  // Read again for what the followed rows say and the screen does not: once they have come to rest, and never while this screen is saving.
  const asked = useRef('');
  useEffect(() => {
    if (shown === null || seen === null || seen === asked.current || held.current) return;
    if (markOf(shown.weeks.flatMap((one) => (one.week === null ? [] : [one.week])), shown.weeks.flatMap((one) => one.shifts).slice(0, 398)) === seen) return;
    const timer = setTimeout(() => {
      if (held.current) return;
      asked.current = seen;
      void reload();
    }, 500);
    return () => clearTimeout(timer);
  }, [seen, shown, reload]);

  // Somebody says they have seen a change: the newest such answer is another one than a moment ago.
  const newest = useRecords('shift_answers', { filter: [{ column: 'what', op: 'eq', value: 'seen' }], sort: [{ column: 'id', direction: 'desc' }], pageSize: 1, enabled: weekIds.length > 0 && !quiet });
  const newestId = newest.loading || newest.error !== null || weekIds.length === 0 || quiet ? null : String((newest.rows as readonly DataRow[])[0]?.['id'] ?? 'none');
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (newestId === null || newestId === last.current) return;
    const first = last.current === null;
    last.current = newestId;
    if (!first) void reload();
  }, [newestId, reload]);

  return { setUp, data: shown, error, reload, hold, retry: useCallback(() => (setError(null), setTurn((now) => now + 1)), []) };
}

/** The days beside a week, for a way from one to the next. */
export const beside = (day: string, by: 1 | -1): string => addDays(day, by * 7);
