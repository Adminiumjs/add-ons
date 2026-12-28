/**
 * WHAT THE DRIVER HAS SEEN OF THE ROUND, so that a stop put on it at noon, an
 * address the shop corrected and a stop taken off are said once and plainly.
 * Kept on this phone only; numbers and times, never an address.
 */
import { useCallback, useEffect, useState } from 'react';

import type { Drafts } from './draft.ts';
import type { Stop } from './round.ts';

interface Record_ {
  /** Each stop, and when the shop had last changed it. */
  stops: Record<string, number>;
  recalled: string[];
}
export interface Seen {
  isNew: (stop: Stop) => boolean;
  isChanged: (stop: Stop) => boolean;
  /** The driver has read that it is not to be delivered. */
  knowsRecall: (stop: Stop) => boolean;
  /** Stops that were on the round and are not any more. */
  gone: number;
  look: (stop: Stop) => void;
  /** The stops that are gone are known to be gone. */
  settle: () => void;
}

export function useSeen(drafts: Drafts, run: string | null, stops: readonly Stop[], known: boolean): Seen {
  const [held, setHeld] = useState<{ run: string; record: Record_ } | null>(null);
  const record = held !== null && held.run === run ? held.record : null;
  const keep = useCallback(
    (next: Record_) => {
      if (run === null) return;
      setHeld({ run, record: next });
      void drafts.write(`seen:${run}`, next);
    },
    [drafts, run],
  );
  const first = known && stops.length > 0;
  useEffect(() => {
    if (run === null || !first || record !== null) return;
    let on = true;
    void drafts.read<Record_>(`seen:${run}`).then((found) => {
      if (!on) return;
      if (found !== null) setHeld({ run, record: found });
      else keep({ stops: Object.fromEntries(stops.map((stop) => [stop.id, stop.changedAt ?? 0])), recalled: [] });
    });
    return () => {
      on = false;
    };
    // Read once for each round: the stops are taken as they are at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, first, record === null]);
  const here = new Set(stops.map((stop) => stop.id));
  return {
    isNew: (stop) => record !== null && record.stops[stop.id] === undefined,
    isChanged: (stop) => record !== null && record.stops[stop.id] !== undefined && !stop.recalled && (stop.changedAt ?? 0) > record.stops[stop.id]!,
    knowsRecall: (stop) => record?.recalled.includes(stop.id) === true,
    gone: record === null || !known ? 0 : Object.keys(record.stops).filter((id) => !here.has(id)).length,
    look: (stop) => {
      if (record === null) return;
      const [at, recalled] = [stop.changedAt ?? 0, stop.recalled && !record.recalled.includes(stop.id)];
      if (record.stops[stop.id] === at && !recalled) return;
      keep({ stops: { ...record.stops, [stop.id]: at }, recalled: recalled ? [...record.recalled, stop.id] : record.recalled });
    },
    settle: () => {
      if (record !== null) keep({ ...record, stops: Object.fromEntries(Object.entries(record.stops).filter(([id]) => here.has(id))) });
    },
  };
}
