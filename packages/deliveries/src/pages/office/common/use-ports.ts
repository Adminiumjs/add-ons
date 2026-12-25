/** The ports over the dashboard's own data kit. */
import { useMemo, useRef } from 'react';

import { api, asDataError, listAll, useRead, useWrite } from '../../shared/host.ts';
import { clockIn, NO_CLOCK } from '../../shared/mail-clock.ts';
import { Refusal, type Ports, type Table } from './ports.ts';

/** Whatever the kit throws, as a refusal with Adminium's code. Too many requests in a minute are waited out a little: nobody who puts sixty stops on a round should be left with half of them. */
async function said<T>(act: () => Promise<T>, tries = 5): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await act();
    } catch (caught) {
      const error = asDataError(caught);
      if (error.code !== 'RATE_LIMITED' || attempt >= tries) throw new Refusal(error);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

/** The same ports on every draw: the kit hands new objects while it saves, and a screen that keyed its reading on those would read without end. */
export function usePorts(): Ports {
  const read = useRead();
  const at: Record<Table, ReturnType<typeof useWrite>> = {
    runs: useWrite('runs'),
    stops: useWrite('stops'),
    stop_items: useWrite('stop_items'),
    handovers: useWrite('handovers'),
    tries: useWrite('tries'),
    late_acts: useWrite('late_acts'),
    addresses: useWrite('addresses'),
    proofs: useWrite('proofs'),
    removals: useWrite('removals'),
    messages: useWrite('messages'),
  };
  const latest = useRef(at);
  latest.current = at;
  return useMemo<Ports>(
    () => ({
      list: (table, filter = []) => said(() => listAll(read, table, { filter, sort: [{ column: 'id', direction: 'asc' }] })),
      few: async (table, filter, sort, count) => (await said(() => read.list(table, { filter, sort: [sort], page: 1, pageSize: count }))).rows,
      get: (table, key) => said(() => read.get(table, key)),
      create: async (table, values) => (await said(() => latest.current[table].create(values))).row,
      update: async (table, key, values) => (await said(() => latest.current[table].update(key, values))).row,
      changeEach: async (table, keys, values, from) =>
        (await said(() => latest.current[table].updateEach(keys, values, { from }))).map((one) => (one.ok ? { key: String(one.key), ok: true } : { key: String(one.key), ok: false, ...('error' in one ? { error: one.error } : {}) })),
      remove: (table, key) => said(() => latest.current[table].remove(key)),
      towns: (items) => said(async () => ((await calls.post('/api/v1/geo/places/match', { items })) as { data: readonly ({ id: number } | null)[] }).data.map((one) => one?.id ?? null)),
      clock: () => calls.get('/api/v1/add-ons/deliveries/kit').then(clockIn, () => NO_CLOCK),
      link: (stopId) => said(() => linkOf(stopId)),
    }),
    [read],
  );
}

const calls = api as unknown as { get: (path: string) => Promise<unknown>; post: (path: string, body: unknown) => Promise<unknown> };
/** The stops' table under the name Adminium stores it by, for the one route that asks for that. */
async function linkOf(stopId: string): Promise<string> {
  const kit = (await calls.get('/api/v1/add-ons/deliveries/kit')) as { data?: KitReply } & KitReply;
  const at = kit.data ?? kit;
  const table = at.tables?.['stops']?.id;
  const given = (await calls.post('/api/v1/status-links', { connection: at.connectionId, table, row: stopId, page: 'stop' })) as { data: { link: string } };
  return given.data.link;
}
interface KitReply {
  connectionId?: string;
  tables?: Record<string, { id?: string }>;
}
