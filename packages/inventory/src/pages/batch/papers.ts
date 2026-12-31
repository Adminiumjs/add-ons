/**
 * THE PAPER A MOVEMENT WAS WRITTEN FOR: a delivery, a transfer, a count, or
 * the row of an app: a till's receipt, an order.
 *
 * A movement names its paper's table and row, no more. What the paper is
 * called is read where it lies, as the reader's own grants allow: a kind and
 * a number for everybody, a link and a customer's name only for somebody who
 * may open that paper. What cannot be read is left out, never an error on a
 * page somebody opened to stop goods. A movement of an app
 * that keeps its row to itself names the app and no paper (`by_app`).
 */
import { api, type AddOnTranslate, type DataRow, type Reads } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';

export interface Paper {
  words: string;
  to?: string;
  who?: string;
}

const OWN = 'inventory:';
const mark = (table: string, row: string): string => `${table} ${row}`;
export const paperOf = (papers: ReadonlyMap<string, Paper>, row: DataRow): Paper | undefined => papers.get(mark(text(row['source_table']), text(row['source_row'])));

/** A page of the dashboard this reader may open: whose rows it lists. */
interface Listing {
  slug: string;
  title: string;
  table: string;
  app: string | null;
}

/** Every page in what the dashboard starts with that lists a table of this database. */
function listingsIn(value: unknown, connectionId: string, out: Listing[] = []): Listing[] {
  if (Array.isArray(value)) for (const one of value) listingsIn(one, connectionId, out);
  else if (typeof value === 'object' && value !== null) {
    const item = value as Record<string, unknown>;
    if (typeof item['sourceTable'] === 'string' && typeof item['slug'] === 'string' && item['slug'] !== '' && item['connectionId'] === connectionId) {
      out.push({ slug: item['slug'], title: text(item['fallback']), table: item['sourceTable'], app: typeof item['appKey'] === 'string' ? item['appKey'] : null });
    } else for (const one of Object.values(item)) listingsIn(one, connectionId, out);
  }
  return out;
}

/** The page of a table named as rows name it: `<app>:<table>`, or its own id when no app made it. */
function listingOf(listings: readonly Listing[], table: string): Listing | undefined {
  const exact = listings.find((one) => one.table === table);
  const cut = table.indexOf(':');
  if (exact !== undefined || cut <= 0) return exact;
  const [app, ref] = [table.slice(0, cut), table.slice(cut + 1)];
  const bare = (id: string): string => id.slice(id.lastIndexOf('.') + 1);
  return listings.find((one) => one.app === app && (bare(one.table) === ref || bare(one.table).endsWith(`_${ref}`)));
}

const NAMES = ['number', 'code', 'title', 'name'];
const PEOPLE = ['customer_name', 'guest_name', 'client_name', 'contact_name'];
const first = (row: DataRow, columns: readonly string[]): string => columns.map((column) => text(row[column])).find((value) => value !== '') ?? '';

async function ownPapers(t: AddOnTranslate, read: Reads, table: string, rows: readonly string[], out: Map<string, Paper>): Promise<void> {
  const say = (row: string, paper: Paper): void => void out.set(mark(`${OWN}${table}`, row), paper);
  const list = async (of: string, ids: readonly string[], columns: readonly string[]): Promise<readonly DataRow[]> => (ids.length === 0 ? [] : (await read.list(of, { filter: [{ column: 'id', op: 'in', value: [...ids] }], pageSize: ids.length, columns })).rows);
  /** A line is written on a sheet: the sheet is the paper. */
  const onSheet = async (via: string, sheets: string, called: (number: string) => string, at: (id: string) => string): Promise<void> => {
    const lines = await list(table, rows, ['id', via]);
    const heads = new Map((await list(sheets, [...new Set(lines.map((line) => text(line[via])))], ['id', 'number'])).map((head) => [text(head['id']), text(head['number'])]));
    for (const line of lines) {
      const id = text(line[via]);
      say(text(line['id']), { words: called(heads.get(id) || id), to: at(id) });
    }
  };
  if (table === 'receipt_lines') await onSheet('receipt_id', 'receipts', (number) => t('paper.receipt', 'Delivery {number}', { number }), (id) => `/p/inventory-receipts/r/${id}`);
  else if (table === 'transfer_lines') await onSheet('transfer_id', 'transfers', (number) => t('paper.transfer', 'Transfer {number}', { number }), (id) => `/p/inventory-transfers/r/${id}`);
  else if (table === 'count_lines') await onSheet('count_id', 'counts', (number) => t('paper.count', 'Count {number}', { number }), (id) => `/add-ons/inventory/inventory-counts/${id}`);
  else if (table === 'serial_marks') {
    // A piece came with a delivery's line, left with a use of stock, or was noted by hand.
    const marks = await list('serial_marks', rows, ['id', 'how', 'receipt_line_id', 'use_id']);
    const lines = new Map((await list('receipt_lines', marks.map((one) => text(one['receipt_line_id'])).filter((id) => id !== ''), ['id', 'receipt_id'])).map((line) => [text(line['id']), text(line['receipt_id'])]));
    const heads = new Map((await list('receipts', [...new Set(lines.values())], ['id', 'number'])).map((head) => [text(head['id']), text(head['number'])]));
    for (const one of marks) {
      const sheet = lines.get(text(one['receipt_line_id']));
      say(text(one['id']), sheet !== undefined ? { words: t('paper.receipt', 'Delivery {number}', { number: heads.get(sheet) || sheet }), to: `/p/inventory-receipts/r/${sheet}` } : text(one['use_id']) !== '' ? { words: t('paper.use', 'Use of stock {number}', { number: text(one['use_id']) }) } : { words: t('paper.byHand', 'Noted by hand') });
    }
  } else if (table === 'uses') for (const row of rows) say(row, { words: t('paper.use', 'Use of stock {number}', { number: row }) });
  else if (table === 'makings') for (const row of rows) say(row, { words: t('paper.making', 'Making {number}', { number: row }) });
}

/** What the papers of these movements are called, and where they open. */
export async function papersOf(t: AddOnTranslate, read: Reads, connectionId: string, movements: readonly DataRow[]): Promise<Map<string, Paper>> {
  const out = new Map<string, Paper>();
  const wanted = new Map<string, Set<string>>();
  for (const row of movements) {
    const [table, key] = [text(row['source_table']), text(row['source_row'])];
    if (table !== '' && key !== '') wanted.set(table, (wanted.get(table) ?? new Set()).add(key));
  }
  let listings: Listing[] | null = null;
  for (const [table, keys] of wanted) {
    const rows = [...keys];
    try {
      if (table.startsWith(OWN)) {
        await ownPapers(t, read, table.slice(OWN.length), rows, out);
        continue;
      }
      for (const row of rows) out.set(mark(table, row), { words: t('paper.app', 'No. {number} of an app', { number: row }) });
      listings ??= listingsIn(await api.get<unknown>('/api/v1/bootstrap'), connectionId);
      const page = listingOf(listings, table);
      if (page === undefined) continue;
      const where = encodeURIComponent(JSON.stringify({ column: 'id', op: 'in', value: rows }));
      const { data } = await api.get<{ data?: DataRow[] }>(`/api/v1/data/${encodeURIComponent(connectionId)}/${encodeURIComponent(page.table)}?limit=${rows.length}&where=${where}`);
      for (const row of data ?? []) {
        const id = text(row['id']);
        const who = first(row, PEOPLE);
        out.set(mark(table, id), { words: `${page.title} ${first(row, NAMES) || id}`, to: `/p/${encodeURIComponent(page.slug)}/r/${encodeURIComponent(id)}`, ...(who === '' ? {} : { who }) });
      }
    } catch {
      // A paper that cannot be read leaves the number standing alone.
    }
  }
  return out;
}
