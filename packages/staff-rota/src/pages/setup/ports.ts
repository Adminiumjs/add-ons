/** WHAT SETTING UP ASKS OF ADMINIUM: one save for each thing somebody changes, as the person who is signed in. */
import type { DataFilter, DataRow, DataValue, TreeNode } from '../shared/host.ts';

export type Values = Readonly<Record<string, DataValue>>;
export const SETUP_TABLES = ['settings', 'places', 'jobs', 'people', 'members', 'person_private', 'person_contact', 'member_private', 'member_pay', 'member_jobs', 'away', 'availability', 'messages', 'exports', 'requests'] as const;
export type SetupTable = (typeof SETUP_TABLES)[number];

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

export const peopleIn = (reply: unknown): { id: string; name: string }[] => {
  const { people } = (reply ?? {}) as { people?: unknown };
  return Array.isArray(people) ? people.filter((one: { sample?: unknown }) => one.sample !== true).map((one: { id: unknown; name: unknown }) => ({ id: String(one.id), name: String(one.name) })) : [];
};
export const meIn = (reply: unknown): { id: string; name: string } => {
  const user = (reply as { data?: { user?: { id?: unknown; name?: unknown } } } | null)?.data?.user;
  return { id: String(user?.id ?? ''), name: typeof user?.name === 'string' ? user.name : '' };
};
