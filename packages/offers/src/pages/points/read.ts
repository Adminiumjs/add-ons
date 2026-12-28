/** What the Points screen reads beside its own rows: the apps that give points, and what each reward's thing costs now. */
import { useEffect, useMemo, useState } from 'react';

import { api, useRecords, type DataError, type DataRow } from '../shared/host.ts';
import { connectionOf, mapped, thingAt, type Mapped, type Thing } from '../shared/things.ts';
import type { Reward } from './back.ts';

const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true';
export const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));

/** The rewards with their price of today. A price the reader may not look up is the one kept when the reward was saved. */
export function useRewards(): { rewards: readonly Reward[]; what: Mapped | null; loading: boolean; error: DataError | null; refetch: () => void } {
  const list = useRecords('points_rewards', { sort: [{ column: 'position', direction: 'asc' }, { column: 'id', direction: 'asc' }], pageSize: 199 });
  const [what, setWhat] = useState<Mapped | null>(null);
  const [now, setNow] = useState<Readonly<Record<string, Thing | null | undefined>>>({});
  useEffect(() => {
    let live = true;
    mapped().then(
      (next) => (live ? setWhat(next) : undefined),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);
  const asked = useMemo(() => [...new Set(list.rows.filter((row) => row['worth'] === 'thing').map((row) => `${text(row['source_table'])} ${text(row['source_row'])}`))], [list.rows]);
  const askedKey = asked.join('\n');
  useEffect(() => {
    if (what === null || askedKey === '') return undefined;
    let live = true;
    void Promise.all(
      askedKey.split('\n').map(async (key) => {
        const [ref = '', row = ''] = key.split(' ');
        const table = what.what.find((one) => one.ref === ref);
        // A table no app names any more: whether the thing is there is not for this screen to say.
        return [key, table === undefined ? undefined : await thingAt(what.connectionId, table.table, row)] as const;
      }),
    ).then((found) => (live ? setNow(Object.fromEntries(found)) : undefined));
    return () => {
      live = false;
    };
  }, [what, askedKey]);
  const rewards = list.rows.map((row): Reward => {
    const thing = row['worth'] === 'thing';
    const found = thing ? now[`${text(row['source_table'])} ${text(row['source_row'])}`] : undefined;
    const kept = row['value'] === null || row['value'] === undefined ? null : Number(row['value']);
    return {
      id: text(row['id']),
      row,
      name: text(row['name']),
      points: Number(row['points'] ?? 0),
      thing,
      worth: thing && found?.price !== undefined ? Number(found.price) : kept,
      app: thing ? text(row['app']) || null : null,
      active: yes(row['active']),
      gone: found === null,
    };
  });
  return { rewards, what, loading: list.loading, error: list.error, refetch: list.refetch };
}

export interface Earning {
  table: string;
  label: string;
  app: string | null;
  enabled: boolean;
}
/** The tables whose finished orders earn points, one row a table. */
export function useEarning(): readonly Earning[] | null {
  const [earning, setEarning] = useState<readonly Earning[] | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const connectionId = await connectionOf();
      const reply = await api.get<{ postings: { table: string; tableLabel: string; owner: string | null; action: string; enabled: boolean; state: string }[] }>(`/api/v1/ledgers/offers/points/postings?connectionId=${encodeURIComponent(connectionId)}`);
      const found = new Map<string, Earning>();
      for (const posting of reply.postings ?? []) {
        if (posting.action !== 'points-earn') continue;
        const had = found.get(posting.table);
        const on = posting.enabled && posting.state !== 'off' && posting.state !== 'unavailable';
        found.set(posting.table, { table: posting.table, label: posting.tableLabel, app: posting.owner, enabled: on || had?.enabled === true });
      }
      return [...found.values()];
    })().then(
      (next) => (live ? setEarning(next) : undefined),
      () => (live ? setEarning([]) : undefined),
    );
    return () => {
      live = false;
    };
  }, []);
  return earning;
}

export interface Settings {
  row: DataRow;
  id: string | number;
  state: 'off' | 'on' | 'ending';
}
export function settingsOf(rows: readonly DataRow[]): Settings | null {
  const row = rows[0];
  if (row === undefined) return null;
  const state = row['points_state'];
  return { row, id: row['id'] as string | number, state: state === 'on' || state === 'ending' ? state : 'off' };
}
