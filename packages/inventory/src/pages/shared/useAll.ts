/**
 * EVERY ROW OF A LIST, for a screen that says "empty" or "nothing here".
 *
 * A list is answered a page at a time, 199 rows at most. A screen that only
 * shows rows may stop there and say so; one that concludes something from a
 * row not being there must have read them all, and says nothing before it has.
 */
import { useEffect, useMemo, useState } from 'react';

import { asDataError, listAll, useRead, type DataError, type DataRow } from './host.ts';

type Asked = NonNullable<Parameters<typeof listAll>[2]>;

export interface All {
  rows: readonly DataRow[];
  /** Not read to the end yet: nothing can be said of what is missing. */
  loading: boolean;
  error: DataError | null;
  refetch: () => void;
}

const NONE: readonly DataRow[] = [];

/** All the rows a question answers; none, and not loading, while there is nothing to ask (`on`). */
export function useAll(table: string, options: Asked, on = true): All {
  const read = useRead();
  const [turn, setTurn] = useState(0);
  const [got, setGot] = useState<{ key: string; rows: readonly DataRow[]; error: DataError | null } | null>(null);
  const key = JSON.stringify([table, options]);
  useEffect(() => {
    if (!on) return undefined;
    let live = true;
    listAll(read, table, options)
      .then((rows) => (live ? setGot({ key, rows, error: null }) : undefined))
      .catch((caught: unknown) => (live ? setGot({ key, rows: NONE, error: asDataError(caught) }) : undefined));
    return () => {
      live = false;
    };
    // The question is its text: the object is new on every draw.
  }, [read, key, on, turn]);
  const answered = on && got !== null && got.key === key;
  return useMemo(() => ({ rows: answered ? got.rows : NONE, loading: on && !answered, error: answered ? got.error : null, refetch: () => setTurn((n) => n + 1) }), [answered, got, on]);
}
