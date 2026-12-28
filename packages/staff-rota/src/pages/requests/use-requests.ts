/** The requests of the places somebody makes the week of, read again when one comes in, is answered, or a shift it is about changes. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAccess, useLiveTable, useRecords, useWrite, type DataError, type DataRow } from '../shared/host.ts';
import { signatureOf } from '../week/check.ts';
import { loadSetUp, shiftIn, type SetUp } from '../week/data.ts';
import { Refusal, refusalOf, type Ports } from '../week/ports.ts';
import { usePorts } from '../week/use-ports.ts';
import { useSigned } from '../week/use-week.ts';
import type { RequestPorts } from './acts.ts';
import { keyIn, loadRequests, type Loaded } from './data.ts';

export function useRequestPorts(): RequestPorts {
  const ports: Ports = usePorts();
  const write = useWrite('requests');
  const latest = useRef(write);
  latest.current = write;
  return useMemo(
    () => ({
      ...ports,
      answer: async (id, from, values) => {
        let result;
        try {
          [result] = await latest.current.updateEach([id], values, { from });
        } catch (caught) {
          throw new Refusal(refusalOf(caught));
        }
        if (result?.ok === true) return;
        throw new Refusal(result !== undefined && 'error' in result ? result.error : { code: 'CLIENT_ERROR', message: '' });
      },
    }),
    [ports],
  );
}

export interface RequestsRead {
  setUp: SetUp | null;
  loaded: Loaded | null;
  error: DataError | null;
  retry: () => void;
  reload: () => Promise<void>;
}

export function useRequests(ports: Ports, now: number): RequestsRead {
  const { signed, error: unsigned, again } = useSigned();
  const access = useAccess();
  const planner = access.canCreate('places');
  const [setUp, setSetUp] = useState<SetUp | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  useEffect(() => {
    if (signed === null || !access.ready) return;
    let here = true;
    loadSetUp(ports, { userId: signed.userId, planner }).then(
      (read) => here && setSetUp(read),
      (caught: unknown) => here && setError(refusalOf(caught)),
    );
    return () => {
      here = false;
    };
  }, [ports, signed, planner, access.ready, turn]);

  const works = setUp !== null && setUp.places.length > 0;
  useLiveTable('requests', { enabled: works });
  useLiveTable('shifts', { enabled: works });
  // Those that have begun are over: Adminium says so in its own time, and nobody can answer them any more.
  const since = useMemo(() => new Date(Math.floor(now / 60_000) * 60_000).toISOString(), [works, Math.floor(now / 600_000)]);
  const rows = useRecords('requests', { filter: [{ column: 'state', op: 'in', value: ['asked', 'agreed', 'approved'] }, { column: 'begins_at', op: 'gt', value: since }], sort: [{ column: 'begins_at', direction: 'asc' }], pageSize: 199, enabled: works });
  const ids = useMemo(() => [...new Set((rows.rows as readonly DataRow[]).flatMap((row) => [row['shift_id'], row['other_shift_id']]).filter((id) => id != null).map(String))].sort(), [rows.rows]);
  const shifts = useRecords('shifts', { filter: [{ column: 'id', op: 'in', value: ids.map(keyIn) as never }], pageSize: 199, enabled: works && ids.length > 0 });
  const mark = rows.loading || (ids.length > 0 && shifts.loading) ? null : `${(rows.rows as readonly DataRow[]).map((row) => `${String(row['id'])}:${String(row['state'])}`).join(' ')}|${signatureOf((shifts.rows as readonly DataRow[]).map((row) => shiftIn(row, () => 'UTC')))}`;

  const latest = useRef({ setUp, rows: rows.rows as readonly DataRow[] });
  latest.current = { setUp, rows: rows.rows as readonly DataRow[] };
  const count = useRef(0);
  const reload = useCallback(async (): Promise<void> => {
    const { setUp: at, rows: found } = latest.current;
    if (at === null) return;
    // Of two reads on their way the later one counts.
    const mine = (count.current += 1);
    try {
      const read = await loadRequests(ports, at, found);
      if (mine === count.current) {
        setLoaded(read);
        setError(null);
      }
    } catch (caught) {
      if (mine === count.current) setError(refusalOf(caught));
    }
  }, [ports]);
  useEffect(() => {
    if (setUp !== null && (mark !== null || !works)) void reload();
  }, [setUp, mark, works, reload]);

  return {
    setUp,
    loaded,
    error: unsigned ?? error ?? rows.error,
    retry: () => {
      setError(null);
      again();
      rows.refetch();
      setTurn((one) => one + 1);
    },
    reload,
  };
}
