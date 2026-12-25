/** WHAT SETTING UP ASKS OF ADMINIUM: one save for each thing somebody changes, as the person who is signed in. */
import { useMemo, useRef } from 'react';

import { api, listAll, useRead, useTreeWrite, useWrite, type DataFilter, type DataRow, type DataValue, type TreeNode } from '../shared/host.ts';
import { said } from '../hours/use-ports.ts';

export type Values = Readonly<Record<string, DataValue>>;
const TABLES = ['settings', 'places', 'jobs', 'people', 'members', 'person_private', 'member_private', 'member_jobs', 'away'] as const;
export type SetupTable = (typeof TABLES)[number];

export interface SetupPorts {
  list: (table: string, filter?: readonly DataFilter[]) => Promise<readonly DataRow[]>;
  create: (table: SetupTable, values: Values) => Promise<DataRow>;
  update: (table: SetupTable, key: string, values: Values) => Promise<DataRow>;
  remove: (table: SetupTable, key: string) => Promise<void>;
  /** Somebody with everything that hangs on them: all of it or nothing. */
  createPerson: (tree: TreeNode) => Promise<DataRow>;
  /** Who has an account here, by name. */
  accounts: () => Promise<readonly { id: string; name: string }[]>;
  /** The names behind some accounts, those that ended included. */
  namesOf: (ids: readonly string[]) => Promise<ReadonlyMap<string, string>>;
  /** Who is signed in. */
  me: () => Promise<{ id: string; name: string }>;
}

const get = (api as { get: (path: string) => Promise<unknown> }).get;
export const peopleIn = (reply: unknown): { id: string; name: string }[] => {
  const { people } = (reply ?? {}) as { people?: unknown };
  return Array.isArray(people) ? people.filter((one: { sample?: unknown }) => one.sample !== true).map((one: { id: unknown; name: unknown }) => ({ id: String(one.id), name: String(one.name) })) : [];
};
export const meIn = (reply: unknown): { id: string; name: string } => {
  const user = (reply as { data?: { user?: { id?: unknown; name?: unknown } } } | null)?.data?.user;
  return { id: String(user?.id ?? ''), name: typeof user?.name === 'string' ? user.name : '' };
};

export function useSetupPorts(): SetupPorts {
  const read = useRead();
  // One hook for each table, in an order that never changes.
  const writes = Object.fromEntries(TABLES.map((table) => [table, useWrite(table)])) as Record<SetupTable, ReturnType<typeof useWrite>>;
  const tree = useTreeWrite('people');
  const latest = useRef({ writes, tree });
  latest.current = { writes, tree };
  return useMemo<SetupPorts>(
    () => ({
      list: (table, filter = []) => said(() => listAll(read, table, { filter, sort: [{ column: 'id', direction: 'asc' }] }, 20_000)),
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
