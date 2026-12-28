/**
 * WHAT THE HOURS ASK OF ADMINIUM: reads and saves, one save each, as the
 * person who is signed in. The screens and the tests on a real server run the
 * same code through this, so a right that is missing shows in both.
 */
import type { DataFilter, DataRow, DataValue } from '../shared/host.ts';
import type { Changed, Values } from '../week/ports.ts';

export { Refusal, refusalOf, type Changed, type Values } from '../week/ports.ts';

export interface Ports {
  /** Every row a question answers. */
  list: (table: string, filter?: readonly DataFilter[]) => Promise<readonly DataRow[]>;
  get: (table: string, key: string) => Promise<DataRow | null>;
  create: (table: 'corrections' | 'weeks' | 'week_private', values: Values) => Promise<DataRow>;
  update: (table: 'week_private' | 'settings', key: string, values: Values) => Promise<DataRow>;
  /** Each row in a save of its own, and only from the state it was seen in. */
  changeEach: (table: 'corrections' | 'sheets' | 'shifts', keys: readonly string[], values: Values, from: string) => Promise<readonly Changed[]>;
}

/** What the pay file asks besides. */
export interface FilePorts extends Pick<Ports, 'list'> {
  /** The file's row with its lines: all of them or none. */
  createFile: (values: Values, lines: readonly Values[]) => Promise<DataRow>;
  /** More lines than one save takes. */
  /** Answers the lines Adminium had no time left for: they are not kept, and are sent again. */
  addLines: (lines: readonly Values[]) => Promise<readonly Values[]>;
  /** Puts the bytes on the row: from then on the file is there. */
  keepFile: (exportId: string, name: string, text: string) => Promise<void>;
  /** Where to fetch a file from; null for one this person does not reach. */
  addressOf: (ref: string) => Promise<string | null>;
}

/** A key as a link column takes it. */
export const key = (id: string | null): DataValue => (id === null ? null : /^\d+$/.test(id) ? Number(id) : id);

/** So many ids fit into one question. */
const AT_ONCE = 80;
/** The rows of a table that belong to any of these ids. */
export async function listIn(ports: Pick<Ports, 'list'>, table: string, column: string, ids: readonly string[], more: readonly DataFilter[] = []): Promise<readonly DataRow[]> {
  const all = [...new Set(ids)];
  const parts = Array.from({ length: Math.ceil(all.length / AT_ONCE) }, (_, i) => all.slice(i * AT_ONCE, (i + 1) * AT_ONCE));
  return (await Promise.all(parts.map((part) => ports.list(table, [{ column, op: 'in', value: part.map((one) => key(one)) as readonly DataValue[] }, ...more])))).flat();
}

/**
 * The rows of a table that belong to these memberships, of `known` this person
 * reads. For nearly all of a large house it asks for everybody's and leaves
 * the others aside: that is fewer questions than so many names at a time.
 */
export async function listOf(ports: Pick<Ports, 'list'>, known: number, table: string, ids: readonly string[], more: readonly DataFilter[] = []): Promise<readonly DataRow[]> {
  const wanted = new Set(ids);
  if (wanted.size <= AT_ONCE || wanted.size * 5 < known * 4) return listIn(ports, table, 'member_id', ids, more);
  return (await ports.list(table, more)).filter((row) => wanted.has(String(row['member_id'])));
}
