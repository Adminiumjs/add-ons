/** The ports over the dashboard's own data kit. */
import { useMemo, useRef } from 'react';

import { api, asDataError, listAll, useAccess, useRead, useWrite, type EachResult, type Writes } from '../../shared/host.ts';
import { Refusal, type Ports } from './ports.ts';

/** Whatever the kit throws, as a refusal with Adminium's code. Too many requests in a minute are waited out: nobody who brings five hundred orders should be left with half of them. */
async function said<T>(act: () => Promise<T>, tries = 14): Promise<T> {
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

/** A call that failed as a whole hands every row the very same error: it is thrown on, so that it is waited out or said once. */
function ran(results: readonly EachResult[]): readonly EachResult[] {
  const first = results[0];
  if (first !== undefined && 'error' in first && !first.ok && results.every((one) => !one.ok && (('error' in one && one.error === first.error) || 'notRun' in one)) && (results.length > 1 || first.error.code === 'RATE_LIMITED' || first.error.code === 'CLIENT_ERROR')) throw first.error;
  return results;
}

const calls = api as unknown as Record<'get' | 'post' | 'put' | 'delete', (path: string, body?: unknown) => Promise<unknown>>;
/** Tables that are there on every install, and those of a later version of the add-on. */
export type Table = 'settings' | 'depots' | 'vehicles' | 'vehicle_faults' | 'drivers' | 'fail_reasons' | 'runs' | 'stops' | 'stop_items' | 'addresses' | 'windows' | 'closed_days' | 'areas';

/** The same ports on every draw: the kit hands new objects while it saves, and a screen that keyed its reading on those would read without end. */
export function usePorts(): Ports {
  const read = useRead();
  const access = useAccess();
  // A table this install does not have yet cannot be asked for: its place is held by one that is there.
  const there = (table: Table): Table => (access.canRead(table) ? table : 'settings');
  const at: Record<Table, Writes> = {
    settings: useWrite('settings'),
    depots: useWrite('depots'),
    vehicles: useWrite('vehicles'),
    vehicle_faults: useWrite('vehicle_faults'),
    drivers: useWrite('drivers'),
    fail_reasons: useWrite('fail_reasons'),
    runs: useWrite('runs'),
    stops: useWrite('stops'),
    stop_items: useWrite('stop_items'),
    addresses: useWrite('addresses'),
    windows: useWrite(there('windows')),
    closed_days: useWrite(there('closed_days')),
    areas: useWrite(there('areas')),
  };
  const latest = useRef(at);
  latest.current = at;
  return useMemo<Ports>(() => {
    const to = (table: string): Writes => latest.current[table as Table];
    return {
      list: (table, filter = []) => said(() => listAll(read, table, { filter, sort: [{ column: 'id', direction: 'asc' }] })),
      get: (table, key) => said(() => read.get(table, key)),
      create: async (table, values) => (await said(() => to(table).create(values))).row,
      createEach: async (table, rows) =>
        (await said(async () => ran(await to(table).createEach(rows)))).map((one) => (one.ok ? { ok: true, key: String(one.row?.['id'] ?? one.key) } : 'notRun' in one ? { ok: false, notRun: true } : { ok: false, ...('error' in one ? { error: one.error } : {}) })),
      update: async (table, key, values) => (await said(() => to(table).update(key, values))).row,
      remove: (table, key) => said(() => to(table).remove(key)),
      ask: (method, path, body) => said(() => (method === 'GET' || method === 'DELETE' ? calls[method === 'GET' ? 'get' : 'delete'](path) : calls[method === 'POST' ? 'post' : 'put'](path, body))),
    };
  }, [read]);
}
