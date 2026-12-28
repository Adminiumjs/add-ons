/**
 * COUNTS AND SUMS, added up by the database and never here: the same route
 * the dashboard's own tiles ask, with the reader's own grants. A figure the
 * reader may not have is left out, and the screen draws nothing for it.
 */
import { useCallback, useEffect, useState } from 'react';

import { api } from './host.ts';
import { connectionOf } from './things.ts';

export interface Ask {
  table: string;
  /** The column added up; absent, rows are counted. */
  sum?: string;
  where?: readonly { column: string; op: 'eq' | 'neq' | 'gt' | 'gte' | 'lt' | 'lte' | 'in' | 'is_null' | 'not_null'; value?: unknown }[];
}
interface Reply {
  results: Record<string, { ok: true; result: { value?: number | string | null } } | { ok: false }>;
}

/** Each figure by its name; null for one that could not be had. Null as a whole while they are read. */
export function useFigures<Name extends string>(asks: Readonly<Record<Name, Ask>>, enabled = true): { figures: Readonly<Record<Name, number | null>> | null; refetch: () => void } {
  const [figures, setFigures] = useState<Readonly<Record<Name, number | null>> | null>(null);
  const [turn, setTurn] = useState(0);
  const key = JSON.stringify(asks);
  useEffect(() => {
    if (!enabled) return undefined;
    let live = true;
    const named = JSON.parse(key) as Record<Name, Ask>;
    const names = Object.keys(named) as Name[];
    void (async () => {
      const none = Object.fromEntries(names.map((name) => [name, null])) as Record<Name, number | null>;
      try {
        const connectionId = await connectionOf();
        const reply = await api.post<Reply>('/api/v1/widget-data/batch', {
          requests: names.map((name) => {
            const ask = named[name];
            return {
              instanceId: name,
              descriptor: { kind: 'table-query', connectionId, source: { addOn: 'offers', name: ask.table, type: 'table' }, shape: 'single-metric', aggregations: [ask.sum === undefined ? { fn: 'count', alias: 'n' } : { fn: 'sum', column: ask.sum, alias: 'n' }], filters: ask.where ?? [] },
            };
          }),
        });
        if (!live) return;
        setFigures(
          Object.fromEntries(
            names.map((name) => {
              const one = reply.results?.[name];
              return [name, one === undefined || !one.ok ? null : Number(one.result.value ?? 0) || 0];
            }),
          ) as Record<Name, number | null>,
        );
      } catch {
        if (live) setFigures(none);
      }
    })();
    return () => {
      live = false;
    };
  }, [key, turn, enabled]);
  const refetch = useCallback(() => setTurn((at) => at + 1), []);
  return { figures, refetch };
}
