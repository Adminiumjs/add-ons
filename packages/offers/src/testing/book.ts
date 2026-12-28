/**
 * THE LEDGER FOR POINTS OVER TABLES HELD IN MEMORY. The reads of an action,
 * its writes and the sums Adminium adds up are taken from the manifest
 * itself, so a case here goes the way a save goes: read, decide, write, add
 * up. What only a database can say (locks, two saves at once) is the
 * contract's (`src/contract`).
 */
import type { PostingInput } from '@adminium/add-on-contracts';

import type { ProvedOutput as PostingOutput } from '../rows/ledger.ts';

import manifest from '../../manifest.json' with { type: 'json' };

type Value = string | number | boolean | null;
export type BookRow = Record<string, Value> & { id: number };
interface ReadSpec {
  as: string;
  table: string;
  by: { column: string; from: string | string[] }[];
  where?: { column: string; eq?: Value; in?: Value[] }[];
}
interface Column {
  ref: string;
  default?: Value;
  nullable?: boolean;
  unique?: boolean;
  rules?: { rollup?: { from: string; via: string; sum?: string; count?: boolean; latest?: { of: string; by: string }; where?: { column: string; eq: Value } }; copy?: { via: string; from: string } };
}
type Writes = Record<string, { insert?: string[]; update?: { set: string[] } }>;

const ledger = manifest.addOn.ledgers.find((one) => one.id === 'points') as unknown as { writes: Writes; actions: Record<string, { reads: ReadSpec[]; writes: string[] }> };
const tables = new Map((manifest.requiredSchema.tables as unknown as { ref: string; columns: Column[]; unique?: string[][] }[]).map((table) => [table.ref, table]));

export const ISSUED = 'issued';

export class Book {
  readonly rows = new Map<string, BookRow[]>();
  today = '2026-12-01';
  settings: Record<string, Value> = { points_state: 'on', points_by: 'money', points_each: '1', points_from: '0', points_months: 36, points_months_before: null, points_months_since: null, points_warn_days: 30, points_terms_version: '1', points_programme: 1 };
  /** What each source row wrote, as its receipts hand it back. */
  private readonly receipts = new Map<string, Record<string, BookRow[]>>();
  private readonly standing = new Set<string>();
  private next = 100;
  private readonly rowsOf: (input: PostingInput) => PostingOutput;
  constructor(rowsOf: (input: PostingInput) => PostingOutput) {
    this.rowsOf = rowsOf;
  }
  all(table: string): BookRow[] {
    if (!this.rows.has(table)) this.rows.set(table, []);
    return this.rows.get(table)!;
  }
  one(table: string, id: Value): BookRow {
    const row = this.all(table).find((candidate) => String(candidate.id) === String(id));
    if (row === undefined) throw new Error(`no ${table} ${String(id)}`);
    return row;
  }
  /** A row as the database would hold it: its defaults, then its sums. */
  add(table: string, values: Record<string, Value>): BookRow {
    const columns = tables.get(table)!.columns;
    const row = { ...Object.fromEntries(columns.map((column) => [column.ref, column.default ?? null])), ...values, id: (this.next += 1) } as BookRow;
    for (const column of columns) {
      const summed = column.rules?.rollup !== undefined || column.rules?.copy !== undefined;
      if (!summed && column.ref !== 'id' && column.nullable !== true && row[column.ref] === null && !this.filled.has(column.ref)) throw new Error(`${table}.${column.ref} is empty`);
    }
    this.all(table).push(row);
    this.settle();
    return row;
  }
  /** Columns Adminium fills itself on every row of theirs. */
  private readonly filled = new Set(['code', 'at', 'member_key', 'receipt_id', 'address_key', 'email_key']);
  private settle(): void {
    for (const [ref, table] of tables) {
      for (const column of table.columns) {
        const { rollup, copy } = column.rules ?? {};
        for (const row of this.rows.get(ref) ?? []) {
          if (rollup !== undefined) {
            const mine = this.all(rollup.from).filter((child) => String(child[rollup.via]) === String(row.id) && (rollup.where === undefined || child[rollup.where.column] === rollup.where.eq));
            row[column.ref] = rollup.latest !== undefined ? (mine.map((child) => child[rollup.latest!.of] ?? null).sort().at(-1) ?? null) : rollup.count === true ? mine.length : mine.reduce((total, child) => total + Number(child[rollup.sum!] ?? 0), 0);
          }
          if (copy !== undefined && row[copy.via] != null && copy.via === 'points_member_id') row[column.ref] = this.one('points_members', row[copy.via]!)[copy.from] ?? null;
        }
      }
      const unique = [...table.columns.filter((column) => column.unique === true).map((column) => [column.ref]), ...(table.unique ?? [])];
      for (const columns of unique) {
        const keys = (this.rows.get(ref) ?? []).filter((row) => columns.every((column) => row[column] != null)).map((row) => columns.map((column) => String(row[column])).join('|'));
        if (new Set(keys).size !== keys.length) throw new Error(`twice in ${ref}: ${columns.join(', ')}`);
      }
    }
  }
  /** One posting, the way a save makes it. Nothing is written where it refuses. */
  post(action: string, source: { table: string; row: string }, lines: { line?: string; inputs: Record<string, unknown>; known?: true }[], options: { phase?: 'post' | 'reverse'; origin?: 'staff' | 'public' | 'system' } = {}): PostingOutput {
    const spec = ledger.actions[action]!;
    const phase = options.phase ?? 'post';
    const reads: Record<string, BookRow[]> = {};
    const from = (path: string): Value[] => {
      const [head, ...rest] = path.split('.');
      if (head === 'source') return [source[rest[0] as 'table']];
      if (head === 'setting') return [this.settings[rest[0]!] ?? null];
      if (head === 'input') return lines.map((line) => (rest.length === 1 ? line.inputs[rest[0]!] : (line.inputs[rest[0]!] as Record<string, Value> | undefined)?.[rest[1]!]) as Value);
      return (reads[head!] ?? []).map((row) => row[rest[0]!] ?? null);
    };
    for (const read of spec.reads) {
      const keys = read.by.map((by) => ({ column: by.column, values: [by.from].flat().flatMap(from).filter((value) => value !== null && value !== undefined && value !== '').map(String) }));
      reads[read.as] = this.all(read.table)
        .filter((row) => keys.every(({ column, values }) => row[column] !== null && values.includes(String(row[column]))))
        .filter((row) => (read.where ?? []).every((where) => (where.in ?? [where.eq]).some((value) => String(value) === String(row[where.column]))))
        .map((row) => ({ ...row }));
      if (reads[read.as]!.length > 1000) throw new Error(`too many rows in ${read.as}`);
    }
    const key = `${action}|${source.table}|${source.row}`;
    // A row posts once: only what gives a round back makes room for the next one.
    if (phase === 'post' && this.standing.has(key)) return { rows: [] };
    if (phase === 'reverse' && !this.standing.has(key)) return { rows: [] };
    const input = {
      contract: 'posting-rows@1',
      ledger: 'points',
      action,
      posting: action,
      phase,
      mode: 'save',
      origin: options.origin ?? 'staff',
      now: `${this.today}T10:00:00.000Z`,
      today: this.today,
      zone: 'Europe/Berlin',
      currency: 'EUR',
      source,
      lines: lines.map((line) => ({ line: line.line ?? '', lineTable: '', inputs: line.inputs, multipliers: {}, round: 1, ...(line.known === undefined ? {} : { known: line.known }) })),
      reads,
      settings: this.settings,
      written: phase === 'reverse' ? (this.receipts.get(key) ?? {}) : {},
      version: '1.0.58',
    } as unknown as PostingInput;
    const answer = this.rowsOf(structuredClone(input));
    if (JSON.stringify(answer) !== JSON.stringify(this.rowsOf(structuredClone(input)))) throw new Error('another answer the second time');
    if ((answer.refusals ?? []).length > 0) return answer;
    if (answer.rows.length > 500) throw new Error(`${String(answer.rows.length)} rows in one answer`);
    const labels = new Map<string, number>();
    const wrote: Record<string, BookRow[]> = {};
    for (const row of answer.rows) {
      const allowed = ledger.writes[row.table];
      if (!spec.writes.includes(row.table)) throw new Error(`${action} may not write ${row.table}`);
      const columns = row.op === 'insert' ? allowed?.insert : allowed?.update?.set;
      const set = (row.op === 'insert' ? row.values : row.set) as Record<string, Value | { '@row': string }>;
      for (const column of Object.keys(set)) if (columns?.includes(column) !== true) throw new Error(`${action} may not write ${row.table}.${column}`);
      const values = Object.fromEntries(Object.entries(set).map(([column, value]) => [column, typeof value === 'object' && value !== null ? labels.get(value['@row'])! : value]));
      if (row.op === 'insert') {
        const made = this.add(row.table, values);
        if (row.label !== undefined) labels.set(row.label, made.id);
        (wrote[row.table] ??= []).push(made);
      } else {
        // As Adminium holds an answer to it: only a row this call was shown is changed.
        const shown = [...spec.reads.filter((read) => read.table === row.table).flatMap((read) => reads[read.as] ?? []), ...((input.written as Record<string, BookRow[]>)[row.table] ?? [])];
        if (!shown.some((one) => String(one.id) === String(row.key['id']))) throw new Error(`${action} changes a row of ${row.table} it was not shown`);
        Object.assign(this.one(row.table, row.key['id'] as Value), values);
        this.settle();
      }
    }
    this.receipts.set(key, wrote);
    if (phase === 'post') this.standing.add(key);
    else this.standing.delete(key);
    this.check();
    return answer;
  }
  /** What must hold after every save, whatever was saved. */
  check(): void {
    for (const lot of this.all('points_lots')) {
      const entries = this.all('points_entries').filter((entry) => entry['lot_id'] === lot.id);
      if (entries.some((entry) => entry['member_id'] !== lot['member_id'])) throw new Error('an entry in a lot of somebody else');
    }
    for (const member of this.all('points_members')) {
      const lots = this.all('points_lots').filter((lot) => lot['member_id'] === member.id).reduce((total, lot) => total + Number(lot['points_left']), 0);
      if (lots !== Number(member['balance'])) throw new Error(`a balance of ${String(member['balance'])} over months of ${String(lots)}`);
      if (Number(member['balance']) > 2_000_000_000 || Number(member['ever']) > 2_000_000_000) throw new Error('more than a column holds');
      if (Number(member['ever']) < 0) throw new Error('less than nothing ever earned');
    }
  }
}
