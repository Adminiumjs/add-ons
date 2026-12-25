/**
 * A SMALL ADMINIUM IN MEMORY, for the demo and for the sample's own test. It
 * reads this add-on's manifest and does what the manifest asks of the real
 * one: defaults, copies, sums, formulas, who may see and change a row, which
 * state follows which, and the two ledgers. It knows no word of this add-on
 * but those of the manifest, and nothing leaves it.
 */
import type { PostingInput } from '@adminium/add-on-contracts';

import ledger from '../src/server.ts';
import { LEDGERS } from '../src/manifest/ledgers.ts';
import { TABLES } from '../src/manifest/index.ts';
import { ROLES } from '../src/manifest/roles.ts';
import type { Doc } from '../src/manifest/words.ts';
import { addDays, dayAt, dayIn, isoOf, momentOf } from '../src/shared/time.ts';
import type { Rows, Value } from '../sample/resolve.ts';

export type Row = Record<string, Value>;
export class Refused extends Error {
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;
  readonly status = 409;
  constructor(code: string, message = '', details?: Record<string, unknown>) {
    super(message);
    this.code = code;
    this.details = details;
  }
}
/** Whoever is looking: their account and the roles they hold. */
export interface Who {
  id: string;
  roles: readonly string[];
}
type Reach = { reach: string; via?: string; by?: string; notBy?: string; listedWhile?: unknown; while?: { column: string; in: Value[] } };
interface Limit {
  readable?: string[];
  writable?: string[];
  writableValues?: Record<string, Value[]>;
  rows?: Partial<Record<'read' | 'update' | 'delete', Reach | Reach[]>>;
}

const tableOf = (ref: string): Doc => TABLES.find((one) => one['ref'] === ref)!;
const columnsOf = (ref: string): Doc[] => tableOf(ref)['columns'] as Doc[];
const rulesOf = (column: Doc): Doc => (column['rules'] as Doc | undefined) ?? {};
const targetOf = (ref: string, via: string): string => String(columnsOf(ref).find((one) => one['ref'] === via)!['references']);
const same = (a: unknown, b: unknown): boolean => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
const listOf = <T>(value: T | T[] | undefined): T[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);
const roleOf = (key: string): { permissions: string[]; limits?: Record<string, Limit> } => ROLES.find((one) => one['key'] === key) as never;

/** What a formula comes to. */
function worked(row: Row, formula: unknown): Value {
  if (typeof formula === 'string') return row[formula] ?? null;
  if (typeof formula !== 'object' || formula === null) return formula as Value;
  const [[op, given]] = Object.entries(formula) as [[string, unknown]];
  const parts = (): Value[] => (given as unknown[]).map((one) => worked(row, one));
  const numbers = (): number[] | null => {
    const read = parts();
    return read.some((one) => one === null) ? null : read.map(Number);
  };
  switch (op) {
    case 'if': {
      const [test, yes, no] = given as [unknown, unknown, unknown];
      return holds(row, test) ? worked(row, yes) : worked(row, no);
    }
    case 'coalesce':
      return parts().find((one) => one !== null) ?? null;
    case 'join':
      return parts().some((one) => one === null) ? null : (given as string[]).map((one) => (one in row ? String(row[one]) : one)).join('');
    case 'round': {
      const value = worked(row, given);
      return value === null ? null : Math.round(Number(value));
    }
    case 'hoursBetween': {
      const [from, to] = parts().map(momentOf);
      return from == null || to == null ? null : (to - from) / 3_600_000;
    }
    case 'daysBetween': {
      const [from, to] = parts().map((one) => (one === null ? null : Date.parse(`${String(one).slice(0, 10)}T00:00:00Z`)));
      return from == null || to == null ? null : Math.round((to - from) / 86_400_000);
    }
    case 'sub':
    case 'mul':
    case 'max': {
      const read = numbers();
      return read === null ? null : op === 'sub' ? read[0]! - read[1]! : op === 'mul' ? read[0]! * read[1]! : Math.max(...read);
    }
    default:
      throw new Error(`no such formula: ${op}`);
  }
}
function holds(row: Row, test: unknown): boolean {
  const [[op, given]] = Object.entries(test as object) as [[string, unknown]];
  const pair = (): [Value, Value] => {
    const [a, b] = given as [unknown, unknown];
    // The second is a value where it names no column.
    return [worked(row, a), typeof b === 'string' && !(b in row) ? b : worked(row, b)];
  };
  switch (op) {
    case 'eq':
      return String(pair()[0]) === String(pair()[1]);
    case 'neq':
      return pair()[0] !== null && String(pair()[0]) !== String(pair()[1]);
    case 'gt':
      return pair()[0] !== null && Number(pair()[0]) > Number(pair()[1]);
    case 'gte':
      return pair()[0] !== null && Number(pair()[0]) >= Number(pair()[1]);
    case 'lte':
      return pair()[0] !== null && Number(pair()[0]) <= Number(pair()[1]);
    case 'isNull':
      return worked(row, given) === null;
    case 'same': {
      const [a, b] = given as [string, string];
      return same(row[a], row[b]);
    }
    case 'and':
      return (given as unknown[]).every((one) => holds(row, one));
    case 'or':
      return (given as unknown[]).some((one) => holds(row, one));
    default:
      throw new Error(`no such test: ${op}`);
  }
}

/** The rows a list asks for, and in which order: as the data routes answer. */
export interface Asked {
  filter?: readonly { column: string; op: string; value?: unknown }[];
  sort?: readonly { column: string; direction: 'asc' | 'desc' }[];
  page?: number;
  pageSize?: number;
}
const loose = (value: unknown): string => (value === true ? '1' : value === false ? '0' : value === null || value === undefined ? '' : String(value));
/** Days and moments by their text, numbers by their size. */
const order = (held: unknown, asked: unknown): number => (typeof asked === 'string' && /^\d{4}-\d{2}-\d{2}/.test(asked) ? loose(held).localeCompare(asked, 'en') : Number(held) - Number(asked));
function answers(row: Row, { column, op, value }: { column: string; op: string; value?: unknown }): boolean {
  const held = row[column] ?? null;
  const there = held !== null && held !== '';
  switch (op) {
    case 'eq':
      return loose(held).toLowerCase() === loose(value).toLowerCase();
    case 'neq':
      return loose(held) !== loose(value);
    case 'in':
      return (value as unknown[]).map(loose).includes(loose(held));
    case 'gt':
      return there && order(held, value) > 0;
    case 'gte':
      return there && order(held, value) >= 0;
    case 'lt':
      return there && order(held, value) < 0;
    case 'lte':
      return there && order(held, value) <= 0;
    case 'contains':
      return loose(held).toLowerCase().includes(loose(value).toLowerCase());
    case 'empty':
      return !there;
    case 'notEmpty':
      return there;
    default:
      throw new Error(`no such filter: ${op}`);
  }
}
/** A row with those that hang on it, by the names of their tables. */
export interface Tree {
  values: Row;
  children?: Readonly<Record<string, readonly Tree[]>>;
}

interface Posting {
  id: string;
  into: { ledger: string; action: string };
  post: { on: { create?: true; to?: string[] } };
  map: Record<string, string>;
}

export class Kernel {
  readonly tables: Rows;
  readonly zone: string;
  readonly now: () => number;
  private seq = 100_000;

  constructor(rows: Rows, now: () => number, zone: string) {
    this.now = now;
    this.zone = zone;
    this.tables = Object.fromEntries(TABLES.map((one) => [String(one['ref']), []]));
    for (const [ref, list] of Object.entries(rows)) for (const row of list) this.tables[ref]!.push(this.filled(ref, row));
    // What is copied from a copy is there after a second time.
    for (let round = 0; round < 3; round += 1) for (const ref of Object.keys(this.tables)) for (const row of this.tables[ref]!) this.copied(ref, row, 'made');
    this.settle();
  }

  row(ref: string, id: unknown): Row | undefined {
    return this.tables[ref]!.find((one) => same(one['id'], id));
  }

  private filled(ref: string, values: Row): Row {
    const row: Row = { id: values['id'] ?? (this.seq += 1) };
    for (const column of columnsOf(ref)) if (column['ref'] !== 'id') row[String(column['ref'])] = values[String(column['ref'])] ?? (column['default'] as Value | undefined) ?? null;
    return row;
  }
  private copied(ref: string, row: Row, when: 'made' | 'kept'): boolean {
    let moved = false;
    for (const column of columnsOf(ref)) {
      const copy = rulesOf(column)['copy'] as { via: string; from: string; follow?: true } | undefined;
      if (copy === undefined || (when === 'kept' && copy.follow !== true)) continue;
      const name = String(column['ref']);
      const to = this.row(targetOf(ref, copy.via), row[copy.via])?.[copy.from] ?? null;
      if (row[name] !== to) [row[name], moved] = [to, true];
    }
    return moved;
  }
  /** Everything that follows from something else, until nothing moves any more. */
  private settle(): void {
    for (let round = 0, moved = true; moved && round < 8; round += 1) {
      moved = false;
      for (const [ref, rows] of Object.entries(this.tables)) {
        const own = columnsOf(ref).flatMap((column) => {
          const { formula, rollup } = rulesOf(column);
          return formula === undefined && rollup === undefined ? [] : [{ name: String(column['ref']), formula, rollup: rollup as { from: string; via: string; sum?: string; latest?: { of: string; by: string }; where?: { column: string; eq: Value } } | undefined }];
        });
        for (const row of rows) {
          moved = this.copied(ref, row, 'kept') || moved;
          for (const { name, formula, rollup } of own) {
            const of = rollup === undefined ? [] : this.tables[rollup.from]!.filter((one) => same(one[rollup.via], row['id']) && (rollup.where === undefined || one[rollup.where.column] === rollup.where.eq));
            const value = rollup === undefined ? worked(row, formula) : rollup.latest !== undefined ? ([...of].sort((a, b) => loose(a[rollup.latest!.by]).localeCompare(loose(b[rollup.latest!.by]), 'en', { numeric: true })).at(-1)?.[rollup.latest.of] ?? null) : rollup.sum === undefined ? of.length : of.reduce((sum, one) => sum + Number(one[rollup.sum!] ?? 0), 0);
            if (row[name] !== value) [row[name], moved] = [value, true];
          }
        }
      }
    }
  }

  /* ── who reaches what ── */

  /** The places a row hangs on, by the ways the manifest names. */
  private placesOf(ref: string, row: Row | undefined, deep = 0): Value[] {
    if (row === undefined || deep > 3) return [];
    if (ref === 'places') return [row['id']!];
    if (ref === 'people') return this.tables['members']!.filter((one) => same(one['person_id'], row['id']) && one['active'] === true).map((one) => one['place_id']!);
    return (listOf(tableOf(ref)['belongs'] as Doc[] | undefined)).flatMap((way) => (typeof way['via'] === 'string' ? this.placesOf(targetOf(ref, way['via']), this.row(targetOf(ref, way['via']), row[way['via']]), deep + 1) : []));
  }
  private meets(ref: string, row: Row, rule: Reach, who: Who): boolean {
    if (rule.while !== undefined && !rule.while.in.includes(row[rule.while.column] ?? null)) return false;
    if (rule.reach === 'all') return true;
    if (rule.by !== undefined) return same((rule.via === undefined ? row : this.row(targetOf(ref, rule.via), row[rule.via]))?.[rule.by], who.id);
    const mine = this.tables['members']!.filter((one) => same(one['user_id'], who.id) && one['active'] === true && (rule.listedWhile === undefined || one['lead'] === true)).map((one) => String(one['place_id']));
    return this.placesOf(ref, row).some((place) => mine.includes(String(place))) || (ref === 'people' && same(row['user_id'], who.id));
  }
  can(who: Who, ref: string, action: string): boolean {
    return who.roles.some((key) => roleOf(key).permissions.includes(`table:@${ref}:${action}`));
  }
  private reaches(who: Who, ref: string, row: Row, action: 'read' | 'update' | 'delete'): boolean {
    return who.roles.some((key) => {
      const role = roleOf(key);
      if (!role.permissions.includes(`table:@${ref}:${action}`)) return false;
      const rule = role.limits?.[ref]?.rows?.[action];
      return rule === undefined || listOf(rule).some((one) => this.meets(ref, row, one, who));
    });
  }
  /** The columns somebody reads; null for all of them. */
  readable(who: Who, ref: string): readonly string[] | null {
    const out = new Set<string>();
    for (const key of who.roles) {
      const role = roleOf(key);
      if (!role.permissions.includes(`table:@${ref}:read`)) continue;
      const readable = role.limits?.[ref]?.readable;
      if (readable === undefined) return null;
      for (const one of ['id', ...readable]) out.add(one);
    }
    return [...out];
  }
  read(who: Who, ref: string): Row[] {
    if (!this.can(who, ref, 'read')) throw new Refused('TABLE_FORBIDDEN');
    return this.tables[ref]!.filter((row) => this.reaches(who, ref, row, 'read')).map((row) => this.shown(who, ref, row));
  }
  list(who: Who, ref: string, { filter = [], sort = [], page = 1, pageSize = 50 }: Asked = {}): { rows: Row[]; hasMore: boolean } {
    let rows = this.read(who, ref).filter((row) => filter.every((one) => answers(row, one)));
    for (const { column, direction } of [...sort].reverse()) {
      rows = [...rows].sort((a, b) => {
        const [x, y] = [a[column] ?? null, b[column] ?? null];
        const by = typeof x === 'number' && typeof y === 'number' ? x - y : loose(x).localeCompare(loose(y), 'en', { numeric: true });
        return direction === 'asc' ? by : -by;
      });
    }
    const start = (page - 1) * pageSize;
    return { rows: rows.slice(start, start + pageSize), hasMore: rows.length > start + pageSize };
  }
  shown(who: Who, ref: string, row: Row): Row {
    const readable = this.readable(who, ref);
    return Object.fromEntries(Object.entries(row).filter(([column]) => readable === null || readable.includes(column)));
  }

  /* ── what is written ── */

  /** The account a rule names: a column of the row, or one of the row a link names. */
  private accountIn(ref: string, row: Row, path: string): Value {
    const [first = '', second] = path.split('.');
    return (second === undefined ? row[first] : this.row(targetOf(ref, first), row[first])?.[second]) ?? null;
  }
  private judge(ref: string, before: Row | null, row: Row, who: Who): void {
    for (const column of columnsOf(ref)) {
      const name = String(column['ref']);
      const value = row[name] ?? null;
      if (before !== null && before[name] === value) continue;
      const rules = rulesOf(column);
      for (const rule of (rules['changes'] as { to?: Value[]; from?: Value[]; by?: string; notBy?: string | string[] }[] | undefined) ?? []) {
        if ((before === null && value === null) || (rule.to !== undefined && !rule.to.includes(value)) || (rule.from !== undefined && !(before !== null && rule.from.includes(before[name] ?? null)))) continue;
        if (rule.by !== undefined && !same(this.accountIn(ref, row, rule.by), who.id)) throw new Refused('CHANGE_REFUSED', '', { column: name });
        if (listOf(rule.notBy).some((path) => same(this.accountIn(ref, row, path), who.id))) throw new Refused('CHANGE_REFUSED', '', { column: name });
      }
    }
    for (const column of columnsOf(ref)) {
      const wanted = rulesOf(column)['requiredWhen'] as { column: string; in: Value[] } | undefined;
      const empty = (row[String(column['ref'])] ?? '') === '';
      if (empty && (wanted === undefined ? column['nullable'] !== true && column['ref'] !== 'id' && column['default'] === undefined && column['type'] !== 'bool' : wanted.in.includes(row[wanted.column] ?? null))) throw new Refused('VALIDATION_FAILED', '', { column: column['ref'] });
    }
    const states = tableOf(ref)['states'] as { column: string; initial: string; starts?: string[]; moves: Record<string, (string | { to: string; requires?: { where: { column: string; eq?: Value; in?: Value[] }[] } })[]> } | undefined;
    if (states !== undefined) {
      const [from, to] = [before?.[states.column] ?? null, String(row[states.column])];
      if (before === null ? ![states.initial, ...(states.starts ?? [])].includes(to) : false) throw new Refused('STATE_MOVE_REFUSED');
      if (before !== null && from !== to) {
        const move = (states.moves[String(from)] ?? []).filter((one) => (typeof one === 'string' ? one : one.to) === to);
        const fits = (one: (typeof move)[number]): boolean => typeof one === 'string' || (one.requires?.where ?? []).every((test) => (test.in === undefined ? String(row[test.column]) === String(test.eq) : test.in.includes(row[test.column] ?? null)));
        if (!move.some(fits)) throw new Refused('STATE_MOVE_REFUSED');
      }
    }
    for (const column of columnsOf(ref)) if (column['unique'] === true) this.once(ref, row, [String(column['ref'])]);
    for (const set of (tableOf(ref)['unique'] as string[][] | undefined) ?? []) this.once(ref, row, set);
  }
  private once(ref: string, row: Row, set: readonly string[]): void {
    if (set.every((name) => (row[name] ?? null) !== null) && this.tables[ref]!.some((one) => one !== row && !same(one['id'], row['id']) && set.every((name) => same(one[name], row[name])))) throw new Refused('UNIQUE_VIOLATION', '', { columns: set });
  }
  private stamped(ref: string, before: Row | null, row: Row, who: Who): void {
    for (const column of columnsOf(ref)) {
      const stamp = rulesOf(column)['stamp'] as { set: unknown; on: unknown } | undefined;
      if (stamp === undefined) continue;
      const on = stamp.on as 'create' | { column?: string; values?: Value[]; columns?: string[] };
      const due = on === 'create' ? before === null : on.columns !== undefined ? on.columns.some((name) => (before?.[name] ?? null) !== (row[name] ?? null)) : (before?.[on.column!] ?? null) !== row[on.column!] && on.values!.includes(row[on.column!] ?? null);
      if (!due) continue;
      const days = (stamp.set as { addDays?: { date: string; days: number } }).addDays;
      const day = days === undefined ? null : dayIn(row[days.date]);
      row[String(column['ref'])] = days === undefined ? (stamp.set === 'now' ? isoOf(this.now()) : who.id) : day === null ? null : addDays(day, days.days);
    }
  }
  /** One save, whole or not at all: what is refused leaves everything as it was. */
  save<T>(act: () => T): T {
    const kept = Object.entries(this.tables).map(([ref, rows]) => [ref, rows.map((row) => ({ ...row }))] as const);
    try {
      const out = act();
      this.settle();
      return out;
    } catch (caught) {
      for (const [ref, rows] of kept) this.tables[ref] = rows;
      throw caught;
    }
  }
  create(who: Who, ref: string, values: Row): Row {
    if (!this.can(who, ref, 'create')) throw new Refused('TABLE_FORBIDDEN');
    return this.add(who, ref, values);
  }
  /** A row nobody has to be allowed to make: the tablet's, which signs in with its own code. */
  add(who: Who, ref: string, values: Row): Row {
    const row = this.filled(ref, values);
    // A key sent twice is the row it made the first time.
    for (const column of columnsOf(ref)) if (rulesOf(column)['retryKey'] === true && row[String(column['ref'])] !== null) {
      const had = this.tables[ref]!.find((one) => one[String(column['ref'])] === row[String(column['ref'])]);
      if (had !== undefined) return had;
    }
    this.copied(ref, row, 'made');
    this.stamped(ref, null, row, who);
    this.tables[ref]!.push(row);
    this.settle();
    this.judge(ref, null, row, who);
    this.post(ref, null, row);
    return row;
  }
  createTree(who: Who, ref: string, { values, children = {} }: Tree): Row {
    const row = this.create(who, ref, values);
    for (const [child, all] of Object.entries(children)) {
      const via = String(columnsOf(child).find((column) => column['references'] === ref)!['ref']);
      for (const one of all) this.createTree(who, child, { ...one, values: { ...one.values, [via]: row['id']! } });
    }
    this.settle();
    return this.row(ref, row['id'])!;
  }
  update(who: Who, ref: string, id: unknown, values: Row): Row {
    const row = this.row(ref, id);
    if (row === undefined || !this.reaches(who, ref, row, 'read')) throw new Refused('NOT_FOUND');
    if (!this.reaches(who, ref, row, 'update')) throw new Refused('FORBIDDEN');
    const before = { ...row };
    Object.assign(row, values);
    this.stamped(ref, before, row, who);
    this.settle();
    this.judge(ref, before, row, who);
    this.post(ref, before, row);
    return row;
  }
  remove(who: Who, ref: string, id: unknown): void {
    const row = this.row(ref, id);
    if (row === undefined || !this.reaches(who, ref, row, 'delete')) throw new Refused('NOT_FOUND');
    const kept = (tableOf(ref)['states'] as { noDelete?: { when: string[] } } | undefined)?.noDelete?.when ?? [];
    if (kept.includes(String(row['state']))) throw new Refused('STATE_LOCKED');
    for (const [other, rows] of Object.entries(this.tables)) for (const column of columnsOf(other)) if (column['references'] === ref && rows.some((one) => same(one[String(column['ref'])], id))) throw new Refused('FOREIGN_KEY_VIOLATION');
    this.tables[ref] = this.tables[ref]!.filter((one) => one !== row);
  }

  /** What was to happen by itself by now: a missing clock-out becomes a question, a request is over, a week is past. */
  tick(): boolean {
    let moved = false;
    for (const table of TABLES) {
      const timed = (table['states'] as { timed?: { from: string; to: string; at: { column: string; plus?: { days?: number; minutes?: number } }; set?: Row }[] } | undefined)?.timed ?? [];
      for (const { from, to, at, set } of timed) {
        for (const row of this.tables[String(table['ref'])]!) {
          if (row['state'] !== from || row[at.column] === null) continue;
          const day = at.plus?.days === undefined ? null : dayIn(row[at.column]);
          const due = day === null ? momentOf(row[at.column])! + (at.plus?.minutes ?? 0) * 60_000 <= this.now() : addDays(day, at.plus!.days!) <= dayAt(this.zone, this.now())!;
          if (due) [moved] = [true, Object.assign(row, { state: to, ...(set ?? {}) })];
        }
      }
    }
    if (moved) this.settle();
    return moved;
  }

  /* ── the ledgers: this add-on's own file, asked as Adminium asks it ── */

  private post(ref: string, before: Row | null, row: Row): void {
    for (const posting of (tableOf(ref)['postings'] as Posting[] | undefined) ?? []) {
      const on = posting.post.on;
      // One that is only ever tried is asked by itself (`busy`).
      if (on.create !== true && on.to === undefined) continue;
      if (on.create === true ? before !== null : !(before !== null && before['state'] !== row['state'] && on.to!.includes(String(row['state'])))) continue;
      const inputs = Object.fromEntries(Object.entries(posting.map).map(([name, column]) => [name, row[column] ?? null]));
      this.ask(posting.into.ledger, posting.into.action, posting.id, { table: ref, row: String(row['id']) }, inputs, true);
      this.settle();
    }
  }
  /** `keep`: written. Else only asked, and the answer handed back. */
  ask(ledgerId: string, actionId: string, posting: string, source: { table: string; row: string }, inputs: Row, keep: boolean): Row[] {
    const action = (LEDGERS.find((one) => one['id'] === ledgerId) as { actions: Record<string, { reads: { as: string; table: string; by: { column: string; from: string | string[] }[]; where?: { column: string; eq?: Value; in?: Value[] }[] }[] }> }).actions[actionId]!;
    const reads: Record<string, Row[]> = {};
    const valuesOf = (path: string): Value[] => {
      const [name = '', field = ''] = path.split('.');
      if (name === 'input') return [inputs[field] ?? null];
      if (name === 'source') return [source.row];
      return (reads[name] ?? []).map((one) => one[field] ?? null);
    };
    for (const read of action.reads) {
      const wanted = read.by.map((key) => ({ column: key.column, values: listOf(key.from).flatMap(valuesOf).filter((one) => one !== null).map(String) }));
      reads[read.as] = this.tables[read.table]!.filter((row) => wanted.every((key) => key.values.includes(String(row[key.column]))) && (read.where ?? []).every((one) => (one.in === undefined ? row[one.column] === one.eq : one.in.includes(row[one.column] ?? null))));
    }
    const now = this.now();
    const input = { contract: 'posting-rows@1', ledger: ledgerId, action: actionId, posting, phase: 'post', mode: 'save', origin: 'staff', now: isoOf(now), today: dayAt(this.zone, now)!, zone: this.zone, currency: 'EUR', source, lines: [{ line: '', lineTable: '', inputs, multipliers: {}, round: 1 }], reads, settings: this.tables['settings']![0] ?? {}, written: {}, version: '1.0.0' } as unknown as PostingInput;
    const answer = ledger.rows(input);
    if ((answer.refusals ?? []).length > 0) throw new Refused('POSTING_REFUSED', '', { reason: answer.refusals![0]!.reason });
    if (!keep) return answer.rows.map((one) => ('values' in one ? (one.values as Row) : {}));
    const labels = new Map<string, Value>();
    for (const one of answer.rows) {
      if (one.op === 'insert') {
        const values = Object.fromEntries(Object.entries(one.values).map(([column, value]) => [column, typeof value === 'object' && value !== null ? labels.get(value['@row'])! : value])) as Row;
        const made = this.filled(one.table, { ...values, ...(columnsOf(one.table).some((column) => column['ref'] === 'created_at') ? { created_at: isoOf(now) } : {}) });
        this.copied(one.table, made, 'made');
        this.stampedDays(one.table, made);
        this.tables[one.table]!.push(made);
        if (one.label !== undefined) labels.set(one.label, made['id']!);
      } else Object.assign(this.row(one.table, one.key['id'])!, one.set);
    }
    return [];
  }
  /** Of these people and times, the places in the list of those who are busy elsewhere: tried, and nothing kept. */
  busy(placeId: Value, lines: readonly Row[]): number[] {
    const [ask, asked] = [-1, lines.map((line, index): Row => ({ ...line, id: index, person_id: this.row('members', line['member_id'])?.['person_id'] ?? null, place_id: placeId }))];
    const people = new Set(asked.map((one) => String(one['person_id'])));
    const shifts = this.tables['shifts']!.filter((row) => people.has(String(row['person_id'])) && ['draft', 'assigned'].includes(String(row['state'])));
    const answer = ledger.rows({ ledger: 'days', action: 'busy', mode: 'dry', reads: { lines: asked, shifts }, lines: asked.map((one) => ({ line: String(one['id']), lineTable: 'busy_lines', inputs: { ask }, multipliers: {}, round: 1 })) } as unknown as PostingInput);
    return (answer.notes ?? []).map((one) => Number(one.line));
  }
  private stampedDays(ref: string, row: Row): void {
    for (const column of columnsOf(ref)) {
      const days = (rulesOf(column)['stamp'] as { set: { addDays?: { date: string; days: number } } } | undefined)?.set.addDays;
      if (days !== undefined && dayIn(row[days.date]) !== null) row[String(column['ref'])] = addDays(dayIn(row[days.date])!, days.days);
    }
  }
}
