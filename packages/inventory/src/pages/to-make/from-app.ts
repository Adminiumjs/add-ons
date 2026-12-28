/**
 * WHETHER AN APP BOOKS THIS ITEM'S GOODS IN ITSELF.
 *
 * Goods an app has booked in and somebody then books by hand are there
 * twice. So before a booking by hand the item's last goods made are looked
 * at: they name the row they were written for, and a row of another maker's
 * table is an app's. A warning comes of it, never a refusal.
 */
import { listAll, type DataRow, type Reads } from '../shared/host.ts';
import { milli, text } from '../shared/amounts.ts';

export interface FromApp {
  /** The item's last goods made came in from an app. */
  last: boolean;
  /** Of each batch that came in from an app: the last amount, and when. */
  batches: ReadonlyMap<string, { qty: number; at: string }>;
}

export const NOT_KNOWN: FromApp = { last: false, batches: new Map() };
const LEVELS = 1000;
const ROWS = 100;

const byApp = (row: DataRow): boolean => text(row['source_table']) !== '' && !text(row['source_table']).startsWith('inventory:');

export async function fromApp(read: Reads, itemId: string): Promise<FromApp> {
  const levels = await listAll(read, 'levels', { filter: [{ column: 'item_id', op: 'eq', value: itemId }], sort: [{ column: 'id', direction: 'desc' }], columns: ['id', 'batch_id'] }, LEVELS);
  if (levels.length === 0) return NOT_KNOWN;
  const batchOf = new Map(levels.map((level) => [text(level['id']), text(level['batch_id'])]));
  const { rows } = await read.list('movements', {
    filter: [{ column: 'level_id', op: 'in', value: [...batchOf.keys()] }, { column: 'kind', op: 'eq', value: 'made' }, { column: 'qty', op: 'gt', value: 0 }],
    sort: [{ column: 'id', direction: 'desc' }],
    pageSize: ROWS,
    columns: ['id', 'level_id', 'qty', 'at', 'source_table'],
  });
  const batches = new Map<string, { qty: number; at: string }>();
  for (const row of rows) {
    const batch = batchOf.get(text(row['level_id'])) ?? '';
    if (byApp(row) && batch !== '' && !batches.has(batch)) batches.set(batch, { qty: milli(row['qty']), at: text(row['at']) });
  }
  return { last: rows[0] !== undefined && byApp(rows[0]), batches };
}
