/**
 * EVERYTHING ONE BATCH'S PAGE SHOWS BUT ITS LIST OF MOVEMENTS, read at once
 * and read again after an act. A part the reader may not read is left out; it
 * never keeps the rest of the page away.
 */
import { api, listAll, type DataRow, type Reads, type UseAccessResult } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';
import { sumsOf, unnamedOf, type Sums, type Unnamed } from './figures.ts';
import type { Facts } from './touches.ts';

export interface Loaded {
  batch: DataRow;
  item: DataRow | null;
  levels: DataRow[];
  /** The checks, the newest first. */
  marks: DataRow[];
  /** What is set aside of this very batch. */
  held: DataRow[];
  sums: Sums;
  /** The movements that name no paper, counted by the app that keeps the number. */
  unnamed: Unnamed;
  /** What the apps are called, by their key. */
  apps: Readonly<Record<string, string>>;
  /** The movement it came in with. */
  first: DataRow | null;
  connectionId: string;
}

const MARKS = 50;
export const CAME: readonly string[] = ['opening', 'received', 'made'];
export const WENT: readonly string[] = ['sold', 'returned', 'used', 'consumed', 'written_off', 'sent_back', 'adjusted'];

export interface Kit {
  connectionId?: string;
  tables?: Record<string, { id?: string }>;
  /** The tables of apps that book in Inventory, as rows name them (`<app>:<table>`), and what the app is called where Adminium says so. */
  hosts?: readonly { tableRef?: string; app?: string }[];
}

export const appsIn = (kit: Kit): Record<string, string> => Object.fromEntries((kit.hosts ?? []).flatMap(({ tableRef, app }) => (app === undefined || tableRef === undefined || !tableRef.includes(':') ? [] : [[tableRef.slice(0, tableRef.indexOf(':')), app]])));

/** Null: there is no such batch, or not any more. */
export async function loadBatch(read: Reads, access: Pick<UseAccessResult, 'canRead'>, id: string): Promise<Loaded | null> {
  const batch = await read.get('batches', id).catch((caught: unknown) => {
    if ((caught as { code?: string }).code === 'NOT_FOUND') return null;
    throw caught;
  });
  if (batch === null) return null;
  const [item, levels, marks, kit] = await Promise.all([
    access.canRead('items') ? read.get('items', text(batch['item_id'])).catch(() => null) : null,
    listAll(read, 'levels', { filter: [{ column: 'batch_id', op: 'eq', value: id }], sort: [{ column: 'place_name', direction: 'asc' }, { column: 'id', direction: 'asc' }], columns: ['id', 'stock_point_id', 'place_id', 'place_name', 'spot_id', 'spot_code', 'qty', 'set_aside', 'held_back'] }),
    access.canRead('batch_marks') ? read.list('batch_marks', { filter: [{ column: 'batch_id', op: 'eq', value: id }], sort: [{ column: 'id', direction: 'desc' }], pageSize: MARKS }).then((answer) => [...answer.rows]) : [],
    api.get<Kit>('/api/v1/add-ons/inventory/kit').catch((): Kit => ({})),
  ]);
  const ids = levels.map((level) => text(level['id']));
  const connectionId = kit.connectionId ?? '';
  const movements = kit.tables?.['movements']?.id;
  const moves = access.canRead('movements') && ids.length > 0;
  const [held, sums, unnamed, first] = await Promise.all([
    access.canRead('reservations') && ids.length > 0 ? listAll(read, 'reservations', { filter: [{ column: 'level_id', op: 'in', value: ids }, { column: 'state', op: 'eq', value: 'held' }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'id', direction: 'asc' }], columns: ['id', 'level_id', 'for_label', 'qty', 'source_table', 'source_row'] }, 200) : [],
    moves && movements !== undefined ? sumsOf({ connectionId, movements }, ids) : { qty: {}, count: {} },
    moves && movements !== undefined ? unnamedOf({ connectionId, movements }, ids, [...CAME, ...WENT, 'moved_out']) : [],
    moves ? read.list('movements', { filter: [{ column: 'level_id', op: 'in', value: ids }, { column: 'kind', op: 'in', value: [...CAME] }], sort: [{ column: 'id', direction: 'asc' }], pageSize: 1, columns: ['id', 'kind', 'by', 'at', 'source_table', 'source_row'] }).then((answer) => answer.rows[0] ?? null) : null,
  ]);
  return { batch, item, levels, marks, held, sums, unnamed, apps: appsIn(kit), first, connectionId };
}

/** What a stop or a release will touch: read when the question is asked, not before. */
export async function loadFacts(read: Reads, access: Pick<UseAccessResult, 'canRead'>, itemId: string, levels: readonly DataRow[]): Promise<Facts> {
  const item = { column: 'item_id', op: 'eq', value: itemId } as const;
  const [points, holds] = await Promise.all([
    listAll(read, 'stock_points', { filter: [item], columns: ['id', 'on_hand', 'reserved', 'blocked', 'blocked_aside', 'available'] }),
    access.canRead('reservations') ? listAll(read, 'reservations', { filter: [item, { column: 'state', op: 'in', value: ['held', 'waiting', 'ordered'] }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'id', direction: 'asc' }], columns: ['id', 'stock_point_id', 'level_id', 'state', 'qty', 'aside', 'waits', 'for_label'] }) : [],
  ]);
  return { levels, points, holds };
}
