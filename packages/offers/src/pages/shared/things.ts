/**
 * THE TABLES AN OFFER CAN NAME THINGS OF, AND THEIR ROWS.
 *
 * A discount "for these items", a voucher "for a massage": the things are
 * rows of somebody else's tables — the ones a table that takes discounts says
 * its lines sell (`what`). Those tables are not this add-on's, so they are
 * read through the dashboard's own data route with the reader's own grants,
 * a page at a time, searched by the server.
 */
import { api, type DataRow } from './host.ts';

export interface WhatTable {
  /** The table's id, as the data routes take it. */
  table: string;
  /** Its stored name, as a target or a voucher keeps it. */
  ref: string;
  label: string;
  as: 'item' | 'category' | 'type';
  /** The app whose orders sell from it, by its key. */
  app?: string | null;
}

export interface Adjusted {
  table: string;
  tableLabel: string;
  owner: string | null;
  ownerName?: string;
  enabled: boolean;
  state: 'live' | 'off' | 'idle' | 'unavailable';
  adjust: Readonly<Record<string, unknown>>;
  what: readonly { table: string; ref?: string; label: string; as: string }[];
  holding: number;
}

export interface Mapped {
  connectionId: string;
  adjusts: readonly Adjusted[];
  canChange: boolean;
  /** Every table a thing can be picked from, once each. */
  what: readonly WhatTable[];
  /** Whether some table's lines carry a tag a discount can be for. */
  tags: boolean;
}

const KIT = '/api/v1/add-ons/offers/kit';

export async function connectionOf(): Promise<string> {
  return (await api.get<{ connectionId: string }>(KIT)).connectionId;
}

/** The tables that take discounts here, and what their lines sell. */
export async function mapped(): Promise<Mapped> {
  const connectionId = await connectionOf();
  const reply = await api.get<{ adjusts: Adjusted[]; canChange: boolean }>(`/api/v1/add-ons/offers/adjusts?connectionId=${encodeURIComponent(connectionId)}`);
  const what = new Map<string, WhatTable>();
  for (const adjusted of reply.adjusts) {
    for (const entry of adjusted.what) {
      if (entry.as !== 'item' && entry.as !== 'category' && entry.as !== 'type') continue;
      what.set(`${entry.table} ${entry.as}`, { table: entry.table, ref: entry.ref ?? entry.table, label: entry.label, as: entry.as, app: adjusted.owner });
    }
  }
  const tags = reply.adjusts.some((adjusted) => ((adjusted.adjust['lines'] ?? []) as { what?: { as?: string }[] }[]).some((part) => (part.what ?? []).some((entry) => entry.as === 'tag')));
  return { connectionId, adjusts: reply.adjusts, canChange: reply.canChange, what: [...what.values()], tags };
}

export interface Thing {
  key: string;
  label: string;
  /** What it costs, where its table has a column of that name. */
  price?: string;
}

/** A row's name: its first text that is not its key, else the key. */
export function nameOf(row: DataRow): string {
  for (const [column, value] of Object.entries(row)) if (column !== 'id' && typeof value === 'string' && value.trim() !== '') return value;
  return String(row['id'] ?? '');
}

/** Rows of a table things are picked from, searched by the server; twenty-five at a time. */
export async function things(connectionId: string, table: string, search: string, newest = false): Promise<Thing[]> {
  const query = new URLSearchParams({ limit: '25' });
  if (search.trim() !== '') query.set('q', search.trim());
  if (newest) query.set('order', 'id.desc');
  const reply = await api.get<{ data: DataRow[] }>(`/api/v1/data/${encodeURIComponent(connectionId)}/${encodeURIComponent(table)}?${query.toString()}`);
  return reply.data.map(thingOf).filter((thing) => thing.key !== '');
}

/** A row as a thing that can be picked: its key, its name, and its price where it has one. */
export function thingOf(row: DataRow): Thing {
  const price = row['price'];
  return { key: String(row['id'] ?? ''), label: nameOf(row), ...(price === null || price === undefined || !/^\d+(\.\d+)?$/.test(String(price)) ? {} : { price: String(price) }) };
}

/** One such row by its key: null where it is gone; undefined where the reader may not look. */
export async function thingAt(connectionId: string, table: string, key: string): Promise<Thing | null | undefined> {
  try {
    return thingOf((await api.get<{ data: DataRow }>(`/api/v1/data/${encodeURIComponent(connectionId)}/${encodeURIComponent(table)}/${encodeURIComponent(key)}`)).data);
  } catch (caught) {
    return typeof caught === 'object' && caught !== null && (caught as { code?: unknown }).code === 'NOT_FOUND' ? null : undefined;
  }
}
