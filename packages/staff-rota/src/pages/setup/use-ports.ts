/** The ports of setting up over the dashboard's own data kit. */
import { useMemo, useRef } from 'react';

import { said } from '../hours/use-ports.ts';
import { api, listAll, useRead, useTreeWrite, useWrite } from '../shared/host.ts';
import { inUse } from '../shared/in-use.ts';
import { meIn, peopleIn, SETUP_TABLES, type SetupPorts, type SetupTable } from './ports.ts';

const get = (api as { get: (path: string) => Promise<unknown> }).get;

export function useSetupPorts(): SetupPorts {
  const read = useRead();
  // One hook for each table, in an order that never changes.
  const writes = Object.fromEntries(SETUP_TABLES.map((table) => [table, useWrite(table)])) as Record<SetupTable, ReturnType<typeof useWrite>>;
  const tree = useTreeWrite('people');
  const latest = useRef({ writes, tree });
  latest.current = { writes, tree };
  return useMemo<SetupPorts>(
    () => ({
      list: async (table, filter = []) => inUse(await said(() => listAll(read, table, { filter, sort: [{ column: 'id', direction: 'asc' }] }, 20_000)), filter),
      create: async (table, values) => (await said(() => latest.current.writes[table].create(values))).row,
      update: async (table, key, values) => (await said(() => latest.current.writes[table].update(key, values))).row,
      remove: (table, key) => said(() => latest.current.writes[table].remove(key)),
      createPerson: async (one) => (await said(() => latest.current.tree.create(one))).row,
      accounts: async () => peopleIn(await said(() => get('/api/v1/people?limit=200'))),
      namesOf: async (ids) => (ids.length === 0 ? new Map() : new Map(peopleIn(await said(() => get(`/api/v1/people?ids=${ids.map(encodeURIComponent).join(',')}`))).map((one) => [one.id, one.name]))),
      me: async () => meIn(await said(() => get('/api/v1/bootstrap'))),
    }),
    [read],
  );
}
