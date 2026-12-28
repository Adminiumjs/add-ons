/**
 * A SMALL ADMINIUM IN MEMORY, for the demo and for the sample's own test. It
 * reads this add-on's manifest and does what the manifest asks of the real
 * one: defaults, copies, sums, formulas, stamps, who may see and change a row,
 * which state follows which, and the ledgers. It knows no word of this add-on
 * but those of the manifest, and nothing leaves it.
 */
import type { PostingInput } from '@adminium/add-on-contracts';

import { ledgers } from '../src/ledger/manifest.ts';
import type { Doc } from '../src/manifest/build.ts';
import { TABLES } from '../src/manifest/index.ts';
import { roles } from '../src/manifest/roles.ts';
import { seeds } from '../src/manifest/seeds.ts';
import ledger from '../src/server.ts';
import { addDays, dayAt, HOUR, iso, MINUTE, momentIn, momentOf } from '../src/shared/clock.ts';
import { townOf, type Rows, type Value } from '../sample/resolve.ts';

export type Row = Record<string, Value>;
export class Refused extends Error {
  readonly code: string;
  readonly details: Readonly<Record<string, unknown>> | undefined;
  readonly status = 409;
  constructor(code: string, details?: Readonly<Record<string, unknown>>) {
    super(details === undefined ? code : `${code} ${JSON.stringify(details)}`);
    this.code = code;
    this.details = details;
  }
}
/** Whoever is looking: their account and the roles they hold. */
export interface Who {
  id: string;
  name: string;
  roles: readonly string[];
}
interface Reach {
  reach: string;
  via?: string;
  by?: string;
  while?: { column: string; in: Value[] };
}
interface Limit {
  readable?: string[];
  writable?: string[];
  creatable?: string[];
  rows?: Partial<Record<'read' | 'update' | 'delete', Reach>>;
}
interface Test {
  column: string;
  in?: Value[];
  eq?: Value;
  gte?: number;
  isNull?: boolean;
}
interface Move {
  to: string;
  roles?: string[];
  planned?: true;
  requires?: { where?: Test[]; linked?: { via: string; where: Test[] }[]; children?: Record<string, number> };
}
interface Due {
  column: string;
  time?: string;
  plus?: { days?: number; hours?: number };
  or?: Due[];
}
interface States {
  column: string;
  initial: string;
  moves: Record<string, (string | Move)[]>;
  timed?: { from: string; to: string; at: Due; set?: Row }[];
  children?: Record<string, { via: string; createIn: string[]; moveOnCreate?: string }>;
}
interface Posting {
  id: string;
  into: { ledger: string; action: string };
  only?: { column: string; in: Value[] };
  post: { on: { create?: true; to?: string[] } };
  map: Record<string, string | { value: Value }>;
}
interface Rollup {
  from: string;
  via: string;
  sum?: string;
  where?: { column: string; eq: Value };
}
type On = 'create' | { column?: string; values?: Value[]; columns?: string[] };

const tableOf = (ref: string): Doc => TABLES.find((one) => one['ref'] === ref)!;
const columnsOf = (ref: string): Doc[] => tableOf(ref)['columns'] as Doc[];
const rulesOf = (column: Doc): Doc => (column['rules'] as Doc | undefined) ?? {};
const statesOf = (ref: string): States | undefined => tableOf(ref)['states'] as States | undefined;
const targetOf = (ref: string, via: string): string => String(columnsOf(ref).find((one) => one['ref'] === via)!['references']);
const none = (value: unknown): boolean => value === null || value === undefined || value === '';
const numberOf = (value: unknown): number | null => (typeof value === 'number' ? value : typeof value === 'boolean' ? Number(value) : typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : null);
/** The same number, or the same words: 1, "1" and yes are one. */
const alike = (a: unknown, b: unknown): boolean => {
  if (none(a) || none(b)) return false;
  const [x, y] = [numberOf(a), numberOf(b)];
  return x !== null && y !== null ? x === y : String(a) === String(b);
};
const roleOf = (key: string): { permissions: string[]; limits?: Record<string, Limit> } => roles.find((one) => one['key'] === key) as never;
const DAY_MS = 24 * HOUR;

/* ── formulas ────────────────────────────────────────────────────────── */

/** Text between two columns stands only while both have something to say. */
function joined(row: Row, parts: readonly string[]): string | null {
  const isColumn = (part: string | undefined): boolean => part !== undefined && part in row;
  let [out, any] = ['', false];
  parts.forEach((part, at) => {
    if (isColumn(part)) {
      if (none(row[part])) return;
      [out, any] = [out + String(row[part]), true];
      return;
    }
    const before = parts.slice(0, at).filter(isColumn).at(-1);
    const after = parts.slice(at + 1).find(isColumn);
    if ((before === undefined || !none(row[before])) && (after === undefined || !none(row[after]))) out += part;
  });
  return any && out.trim() !== '' ? out.trim() : null;
}
function worked(row: Row, formula: unknown): Value {
  if (typeof formula === 'string') return row[formula] ?? null;
  if (typeof formula !== 'object' || formula === null) return formula as Value;
  const [[op, given]] = Object.entries(formula) as [[string, unknown]];
  const parts = given as unknown[];
  switch (op) {
    case 'if':
      return worked(row, holds(row, parts[0]) ? parts[1] : parts[2]);
    case 'coalesce':
      return parts.map((one) => worked(row, one)).find((one) => !none(one)) ?? null;
    case 'join':
      return joined(row, parts as string[]);
    case 'hoursBetween':
    case 'daysBetween': {
      const [from, to] = parts.map((one) => (op === 'daysBetween' && !none(row[String(one)]) ? Date.parse(`${String(row[String(one)]).slice(0, 10)}T00:00:00Z`) : momentOf(row[String(one)])));
      // Forwards only: the wrong way round is empty, never less than nothing.
      return from == null || to == null || to < from ? null : (to - from) / (op === 'daysBetween' ? DAY_MS : HOUR);
    }
    case 'add':
    case 'sub': {
      const [a, b] = parts.map((one) => numberOf(worked(row, one)));
      return a == null || b == null ? null : op === 'add' ? a + b : a - b;
    }
    case 'max': {
      const all = parts.map((one) => numberOf(worked(row, one)));
      return all.some((one) => one === null) ? null : Math.max(...(all as number[]));
    }
    case 'round':
    case 'floor': {
      const value = numberOf(worked(row, given));
      return value === null ? null : op === 'floor' ? Math.floor(value) : Math.round(value);
    }
    case 'mul':
    case 'div': {
      const [a, b] = parts.map((one) => numberOf(worked(row, one)));
      return a == null || b == null || (op === 'div' && b === 0) ? null : op === 'mul' ? a * b : a / b;
    }
    default:
      throw new Error(`no such formula: ${op}`);
  }
}
function holds(row: Row, test: unknown): boolean {
  const [[op, given]] = Object.entries(test as object) as [[string, unknown]];
  const [a, b] = given as [unknown, unknown];
  switch (op) {
    case 'eq':
      return alike(row[String(a)], b);
    case 'neq':
      return !none(row[String(a)]) && !alike(row[String(a)], b);
    case 'isNull':
      return none(row[String(given)]);
    case 'same':
      return alike(row[String(a)], row[String(b)]);
    case 'and':
      return (given as unknown[]).every((one) => holds(row, one));
    case 'or':
      return (given as unknown[]).some((one) => holds(row, one));
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const [x, y] = [numberOf(worked(row, a)), numberOf(worked(row, b))];
      return x !== null && y !== null && (op === 'gt' ? x > y : op === 'gte' ? x >= y : op === 'lt' ? x < y : x <= y);
    }
    default:
      throw new Error(`no such test: ${op}`);
  }
}
const fits = (row: Row | undefined, { column, in: among, eq, gte, isNull }: Test): boolean => {
  const held = row?.[column] ?? null;
  if (isNull !== undefined) return none(held) === isNull;
  if (among !== undefined) return among.some((one) => alike(one, held));
  if (gte !== undefined) return Number(held ?? 0) >= gte;
  return alike(held, eq);
};

/* ── what a list asks for ────────────────────────────────────────────── */

export interface Asked {
  filter?: readonly { column: string; op: string; value?: unknown }[];
  sort?: readonly { column: string; direction: 'asc' | 'desc' }[];
  page?: number;
  pageSize?: number;
}
const loose = (value: unknown): string => (value === true ? '1' : value === false ? '0' : value === null || value === undefined ? '' : String(value));
/** Days and moments by their text, numbers by their size. */
const order = (held: unknown, asked: unknown): number => (typeof asked === 'string' && /^\d{4}-\d{2}-\d{2}/.test(asked) ? (asked.length > 10 ? momentOf(held)! - momentOf(asked)! : loose(held).slice(0, 10).localeCompare(asked, 'en')) : Number(held) - Number(asked));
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
    case 'is_null':
      return !there;
    case 'notEmpty':
    case 'is_not_null':
      return there;
    default:
      throw new Error(`no such filter: ${op}`);
  }
}

/** A place as it is kept: a town by its number in the list of places, or a point; also one typed as two numbers, or taken out of a map's link. */
function placed(value: Value): Value {
  const refuse = (): never => {
    throw new Refused('VALIDATION_FAILED', { column: 'place' });
  };
  if (value === null || value === '') return null;
  if (typeof value === 'string') {
    const found = /(-?\d{1,2}\.\d+)\s*(?:,|%2C|\/)\s*(-?\d{1,3}\.\d+)/.exec(value);
    return found === null ? refuse() : { lat: Number(found[1]), lng: Number(found[2]), by: 'exact' };
  }
  const place = value as Record<string, unknown>;
  if (typeof place['lat'] === 'number') return { by: 'exact', ...place } as Value;
  return (townOf(Number(place['placeId'])) ?? refuse()) as Value;
}

/** The rows that are there before anybody writes one. */
export const seeded = (): Rows => Object.fromEntries(seeds.map((seed) => [String(seed['table']), (seed['rows'] as Doc[]).map(({ '@label': _label, ...row }, at) => ({ id: at + 1, ...row }) as Row)]));

export class Kernel {
  tables: Rows;
  readonly zone: string;
  readonly now: () => number;
  private seq = 100_000;

  /** `rows` as a sample brings them: history, so nothing is stamped and no ledger is asked. */
  constructor(rows: Rows, now: () => number, zone: string) {
    this.now = now;
    this.zone = zone;
    this.tables = Object.fromEntries(TABLES.map((one) => [String(one['ref']), []]));
    for (const [ref, list] of [...Object.entries(seeded()), ...Object.entries(rows)]) {
      for (const row of list) {
        const had = this.row(ref, row['id']);
        if (had === undefined) this.tables[ref]!.push(this.filled(ref, row));
        else Object.assign(had, row);
      }
    }
    // What is copied from a copy is there after a second time.
    for (let round = 0; round < 3; round += 1) for (const ref of Object.keys(this.tables)) for (const row of this.tables[ref]!) this.copied(ref, row, 'made');
    this.settle();
  }

  row(ref: string, id: unknown): Row | undefined {
    return none(id) ? undefined : this.tables[ref]!.find((one) => alike(one['id'], id));
  }

  private filled(ref: string, values: Row): Row {
    const row: Row = { id: values['id'] ?? (this.seq += 1) };
    for (const column of columnsOf(ref)) {
      const name = String(column['ref']);
      if (name === 'id') continue;
      const own = (rulesOf(column)['default'] as { from?: { table: string; column: string } } | undefined)?.from;
      const usual = own !== undefined ? (this.tables[own.table]?.[0]?.[own.column] ?? null) : column['default'] === 'now' ? iso(this.now()) : ((column['default'] as Value | undefined) ?? null);
      // What is taken from another row by itself is taken where nothing is said, too.
      row[name] = this.tidy(column, values[name] === undefined || (own !== undefined && values[name] === null) ? usual : values[name]!);
    }
    return row;
  }
  private tidy(column: Doc, value: Value): Value {
    if (rulesOf(column)['place'] === true) return placed(value);
    if (typeof value !== 'string') return value;
    const how = rulesOf(column)['normalize'];
    return how === 'email' ? value.trim().toLowerCase() : how === 'code' ? value.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '') : value;
  }
  private copied(ref: string, row: Row, when: 'made' | 'kept'): boolean {
    let moved = false;
    for (const column of columnsOf(ref)) {
      const copy = rulesOf(column)['copy'] as { via: string; from: string; follow?: true; clearsWithLink?: true } | undefined;
      if (copy === undefined || (when === 'kept' && copy.follow !== true)) continue;
      const name = String(column['ref']);
      // A link taken out leaves what was copied, but where the rule clears it.
      if (none(row[copy.via]) && copy.clearsWithLink !== true) continue;
      const to = this.row(targetOf(ref, copy.via), row[copy.via])?.[copy.from] ?? null;
      if (row[name] !== to) [row[name], moved] = [to, true];
    }
    return moved;
  }
  /** Everything that follows from something else, until nothing moves any more. */
  private settle(): void {
    for (let round = 0, moved = true; moved && round < 10; round += 1) {
      moved = false;
      for (const [ref, rows] of Object.entries(this.tables)) {
        const own = columnsOf(ref).flatMap((column) => {
          const { formula, rollup } = rulesOf(column);
          return formula === undefined && rollup === undefined ? [] : [{ column, name: String(column['ref']), formula, rollup: rollup as Rollup | undefined }];
        });
        for (const row of rows) {
          moved = this.copied(ref, row, 'kept') || moved;
          for (const { column, name, formula, rollup } of own) {
            const of = rollup === undefined ? [] : this.tables[rollup.from]!.filter((one) => one[rollup.via] === row['id'] && (rollup.where === undefined || alike(one[rollup.where.column], rollup.where.eq)));
            const value = rollup === undefined ? this.tidy(column, worked(row, formula)) : rollup.sum === undefined ? of.length : of.reduce((sum, one) => sum + Number(one[rollup.sum!] ?? 0), 0);
            if (row[name] !== value) [row[name], moved] = [value, true];
          }
        }
      }
    }
  }

  /* ── who reaches what ── */

  /** Whether a row is somebody's, by the ways its table names: a column of its own, or the row it hangs on. */
  private own(ref: string, row: Row | undefined, who: Who): boolean {
    if (row === undefined) return false;
    return ((tableOf(ref)['belongs'] as { column?: string; via?: string }[] | undefined) ?? []).some(({ column, via }) => (column !== undefined ? alike(row[column], who.id) : this.own(targetOf(ref, via!), this.row(targetOf(ref, via!), row[via!]), who)));
  }
  can(who: Who, ref: string, action: string): boolean {
    return who.roles.some((key) => roleOf(key).permissions.includes(`table:@${ref}:${action}`));
  }
  private reaches(who: Who, ref: string, row: Row, action: 'read' | 'update' | 'delete'): boolean {
    return who.roles.some((key) => {
      const role = roleOf(key);
      if (!role.permissions.includes(`table:@${ref}:${action}`)) return false;
      const rule = role.limits?.[ref]?.rows?.[action];
      if (rule === undefined) return true;
      if (rule.while !== undefined && !fits(row, rule.while)) return false;
      return rule.by === undefined ? this.own(ref, row, who) : alike((rule.via === undefined ? row : this.row(targetOf(ref, rule.via), row[rule.via]))?.[rule.by], who.id);
    });
  }
  /** The columns somebody reads, changes or fills; null for all of them. */
  private columnsFor(who: Who, ref: string, verb: 'read' | 'update' | 'create'): ReadonlySet<string> | null {
    const out = new Set<string>(verb === 'read' ? ['id'] : ['client_key']);
    for (const key of who.roles) {
      const role = roleOf(key);
      if (!role.permissions.includes(`table:@${ref}:${verb}`)) continue;
      const limit = role.limits?.[ref];
      const list = verb === 'read' ? limit?.readable : verb === 'update' ? limit?.writable : (limit?.creatable ?? limit?.writable);
      if (list === undefined) return null;
      for (const one of list) out.add(one);
    }
    return out;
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
  mayRead(who: Who, ref: string, columns: readonly string[]): boolean {
    const readable = this.columnsFor(who, ref, 'read');
    return readable === null || columns.every((column) => readable.has(column));
  }
  shown(who: Who, ref: string, row: Row): Row {
    const readable = this.columnsFor(who, ref, 'read');
    return Object.fromEntries(Object.entries(row).filter(([column]) => readable === null || readable.has(column)));
  }

  /* ── what is written ── */

  private judge(ref: string, before: Row | null, row: Row, who: Who | null): void {
    for (const column of columnsOf(ref)) {
      const name = String(column['ref']);
      const value = row[name] ?? null;
      const rules = rulesOf(column);
      if (before !== null && who !== null && (before[name] ?? null) !== value) {
        for (const rule of (rules['changes'] as { while: Test }[] | undefined) ?? []) if (!fits(before, rule.while) || !fits(row, rule.while)) throw new Refused('CHANGE_REFUSED', { column: name });
      }
      const wanted = rules['requiredWhen'] as Test | undefined;
      if (none(value) && (wanted !== undefined ? fits(row, wanted) : column['nullable'] !== true && name !== 'id' && column['default'] === undefined)) throw new Refused('VALIDATION_FAILED', { column: name });
      const { min, max } = (rules['validation'] as { min?: number; max?: number } | undefined) ?? {};
      if (!none(value) && ((min !== undefined && Number(value) < min) || (max !== undefined && Number(value) > max))) throw new Refused('VALIDATION_FAILED', { column: name });
      if (column['type'] === 'enum' && !none(value) && !(column['enum'] as string[]).includes(String(value))) throw new Refused('VALIDATION_FAILED', { column: name });
      if (typeof value === 'string' && typeof column['maxLength'] === 'number' && value.length > column['maxLength']) throw new Refused('VALIDATION_FAILED', { column: name });
      if (column['unique'] === true) this.once(ref, row, [name]);
    }
    for (const set of (tableOf(ref)['unique'] as string[][] | undefined) ?? []) this.once(ref, row, set);
    const states = statesOf(ref);
    if (states !== undefined && before === null && row[states.column] !== states.initial) throw new Refused('STATE_MOVE_REFUSED', { to: row[states.column] });
    if (states !== undefined && before !== null && before[states.column] !== row[states.column]) this.mayMove(ref, states, before, row, who);
    this.free(ref, row);
  }
  private mayMove(ref: string, states: States, before: Row, row: Row, who: Who | null): void {
    const [from, to] = [String(before[states.column]), String(row[states.column])];
    const ways = (states.moves[from] ?? []).map((one): Move => (typeof one === 'string' ? { to: one } : one)).filter((one) => one.to === to);
    const open = ({ planned, roles: of, requires }: Move): boolean => {
      // Nobody asks: a new row below it, or a ledger.
      if (who !== null && (planned === true || (of !== undefined && !of.some((key) => who.roles.includes(key))))) return false;
      if (!(requires?.where ?? []).every((test) => fits(row, test))) return false;
      if (!(requires?.linked ?? []).every(({ via, where }) => where.every((test) => fits(this.row(targetOf(ref, via), row[via]), test)))) return false;
      return Object.entries(requires?.children ?? {}).every(([child, least]) => this.tables[child]!.filter((one) => one[states.children![child]!.via] === row['id']).length >= least);
    };
    if (!ways.some(open)) throw new Refused('STATE_MOVE_REFUSED', { from, to });
  }
  /** A van and a driver are at one place at a time. */
  private free(ref: string, row: Row): void {
    const rule = tableOf(ref)['occupies'] as { resource: string[]; start: string; end: string; countWhere: { column: string; values: Value[] } } | undefined;
    if (rule === undefined) return;
    const counts = (one: Row): boolean => rule.countWhere.values.includes(one[rule.countWhere.column]!);
    const at = (one: Row): [number, number] => [momentOf(one[rule.start])!, momentOf(one[rule.end])!];
    if (!counts(row)) return;
    const [from, to] = at(row);
    for (const other of this.tables[ref]!) {
      if (other['id'] === row['id'] || !counts(other)) continue;
      const [begins, ends] = at(other);
      if (begins < to && from < ends && rule.resource.some((name) => alike(other[name], row[name]))) throw new Refused('BOOKING_TAKEN');
    }
  }
  private once(ref: string, row: Row, set: readonly string[]): void {
    if (set.every((name) => !none(row[name])) && this.tables[ref]!.some((one) => one['id'] !== row['id'] && set.every((name) => alike(one[name], row[name])))) throw new Refused('UNIQUE_VIOLATION', { columns: set });
  }
  private stamped(ref: string, before: Row | null, row: Row, who: Who | null): void {
    // One stamp may wait for what another wrote.
    for (let round = 0, from = before; round < 3; round += 1) {
      const start = { ...row };
      let wrote = false;
      for (const column of columnsOf(ref)) {
        const stamp = rulesOf(column)['stamp'] as { set: unknown; on: On } | undefined;
        if (stamp === undefined) continue;
        const { on } = stamp;
        const moved = (name: string): boolean => (from?.[name] ?? null) !== (row[name] ?? null);
        const due = on === 'create' ? before === null && round === 0 : on.columns !== undefined ? on.columns.some(moved) : moved(on.column!) && on.values!.includes(row[on.column!] ?? null);
        if (!due) continue;
        const name = String(column['ref']);
        const value = this.stampOf(stamp.set, row, who);
        if (row[name] !== value) [row[name], wrote] = [value, true];
      }
      if (!wrote) return;
      from = start;
    }
  }
  private stampOf(set: unknown, row: Row, who: Who | null): Value {
    if (set === 'now') return iso(this.now());
    if (set === 'user-id') return who?.id ?? null;
    if (set === 'user-name') return who?.name ?? null;
    const { copy, addDays: days, addMinutes: minutes } = set as { copy?: string; addDays?: { date: string; days: number }; addMinutes?: { minutes: number; notAfter?: { column: string } } };
    if (copy !== undefined) return row[copy] ?? null;
    if (days !== undefined) {
      const held = row[days.date];
      return none(held) ? null : addDays(String(held).length > 10 ? dayAt(this.zone, momentOf(held)!) : String(held), days.days);
    }
    const at = this.now() + minutes!.minutes * MINUTE;
    const most = minutes!.notAfter === undefined ? null : momentOf(row[minutes!.notAfter.column]);
    return iso(most === null ? at : Math.min(at, most));
  }

  /** One save, whole or not at all: what is refused leaves everything as it was. */
  save<T>(act: () => T): T {
    const kept = Object.fromEntries(Object.entries(this.tables).map(([ref, rows]) => [ref, rows.map((row) => ({ ...row }))]));
    try {
      const out = act();
      this.settle();
      return out;
    } catch (caught) {
      this.tables = kept;
      throw caught;
    }
  }
  private allowed(who: Who, ref: string, verb: 'update' | 'create', values: Row): void {
    const list = this.columnsFor(who, ref, verb);
    const odd = Object.keys(values).find((name) => (list !== null && !list.has(name)) || !columnsOf(ref).some((one) => one['ref'] === name));
    if (odd !== undefined) throw new Refused('COLUMN_FORBIDDEN', { table: ref, column: odd });
  }
  create(who: Who, ref: string, values: Row): Row {
    if (!this.can(who, ref, 'create')) throw new Refused('TABLE_FORBIDDEN');
    // A key sent twice is the row it made the first time.
    const had = none(values['client_key']) ? undefined : this.tables[ref]!.find((one) => one['client_key'] === values['client_key']);
    if (had !== undefined) return had;
    this.allowed(who, ref, 'create', values);
    // A driver names only what is theirs.
    for (const column of columnsOf(ref)) {
      const [name, target] = [String(column['ref']), column['references'] as string | undefined];
      if (target === undefined || none(values[name])) continue;
      const parent = this.row(target, values[name]);
      if (parent === undefined || (this.can(who, target, 'read') && !this.reaches(who, target, parent, 'read'))) throw new Refused('NOT_FOUND', { column: name });
    }
    const row = this.filled(ref, values);
    this.copied(ref, row, 'made');
    this.stamped(ref, null, row, who);
    this.tables[ref]!.push(row);
    this.settle();
    this.judge(ref, null, row, who);
    this.moveParent(ref, row);
    this.post(ref, null, row);
    return row;
  }
  /** A hand-over is what makes a stop delivered. */
  private moveParent(ref: string, row: Row): void {
    for (const table of TABLES) {
      const parent = String(table['ref']);
      const states = statesOf(parent);
      const rule = states?.children?.[ref];
      if (states === undefined || rule === undefined) continue;
      const above = this.row(parent, row[rule.via])!;
      const now = String(above[states.column]);
      if (!rule.createIn.includes(now)) throw new Refused('STATE_LOCKED', { state: now });
      if (rule.moveOnCreate === undefined || now === rule.moveOnCreate) continue;
      const before = { ...above };
      above[states.column] = rule.moveOnCreate;
      this.stamped(parent, before, above, null);
      this.settle();
      this.judge(parent, before, above, null);
    }
  }
  update(who: Who, ref: string, id: unknown, values: Row, from?: string): Row {
    const row = this.row(ref, id);
    if (row === undefined || !this.can(who, ref, 'read') || !this.reaches(who, ref, row, 'read')) throw new Refused('NOT_FOUND');
    if (!this.reaches(who, ref, row, 'update')) throw new Refused('FORBIDDEN');
    this.allowed(who, ref, 'update', values);
    const states = statesOf(ref);
    if (from !== undefined && states !== undefined && row[states.column] !== from) throw new Refused('ROW_CHANGED', { state: row[states.column] });
    const before = { ...row };
    for (const [name, value] of Object.entries(values)) row[name] = this.tidy(columnsOf(ref).find((one) => one['ref'] === name)!, value);
    // What follows a link is there before anything is stamped with it.
    this.copied(ref, row, 'kept');
    this.stamped(ref, before, row, who);
    this.settle();
    this.judge(ref, before, row, who);
    this.post(ref, before, row);
    return row;
  }
  remove(who: Who, ref: string, id: unknown): void {
    const row = this.row(ref, id);
    if (row === undefined || !this.reaches(who, ref, row, 'delete')) throw new Refused('NOT_FOUND');
    for (const [other, rows] of Object.entries(this.tables)) for (const column of columnsOf(other)) if (column['references'] === ref && rows.some((one) => alike(one[String(column['ref'])], id))) throw new Refused('FOREIGN_KEY_VIOLATION');
    this.tables[ref] = this.tables[ref]!.filter((one) => one !== row);
  }

  /** What was to happen by itself by now: a round nobody closed closes, a stop nobody asks about any more is let go. */
  tick(): boolean {
    let moved = false;
    const whenOf = (row: Row, { column, time, plus, or = [] }: Due): number | null => {
      const held = row[column];
      if (none(held)) return or.map((one) => whenOf(row, one)).find((one) => one !== null) ?? null;
      const at = String(held).length > 10 ? momentOf(held)! : momentIn(this.zone, String(held), time ?? '00:00');
      return at + (plus?.days ?? 0) * DAY_MS + (plus?.hours ?? 0) * HOUR;
    };
    for (const table of TABLES) {
      const ref = String(table['ref']);
      const column = statesOf(ref)?.column ?? 'state';
      for (const { from, to, at, set } of statesOf(ref)?.timed ?? []) {
        for (const row of this.tables[ref]!) {
          const due = row[column] === from ? whenOf(row, at) : null;
          if (due === null || due > this.now()) continue;
          const before = { ...row };
          moved = true;
          Object.assign(row, { [column]: to, ...(set ?? {}) });
          this.stamped(ref, before, row, null);
          this.settle();
          this.post(ref, before, row);
        }
      }
    }
    if (moved) this.settle();
    return moved;
  }

  /* ── the ledgers: this add-on's own file, asked as Adminium asks it ── */

  private post(ref: string, before: Row | null, row: Row): void {
    for (const posting of (tableOf(ref)['postings'] as Posting[] | undefined) ?? []) {
      const { on } = posting.post;
      if (on.create === true ? before !== null : before === null || before['state'] === row['state'] || !(on.to ?? []).includes(String(row['state']))) continue;
      if (posting.only !== undefined && !fits(row, posting.only)) continue;
      const inputs = Object.fromEntries(Object.entries(posting.map).map(([name, from]) => [name, typeof from === 'string' ? (row[from] ?? null) : from.value]));
      this.ask(posting.into.ledger, posting.into.action, posting.id, { table: ref, row: String(row['id']) }, inputs);
      this.settle();
    }
  }
  private ask(ledgerId: string, actionId: string, posting: string, source: { table: string; row: string }, inputs: Row): void {
    const action = (ledgers.find((one) => one['id'] === ledgerId) as { actions: Record<string, { reads: { as: string; table: string; by: { column: string; from: string }[] }[] }> }).actions[actionId]!;
    const reads: Record<string, Row[]> = {};
    const valuesOf = (path: string): Value[] => {
      const [name = '', field = ''] = path.split('.');
      if (name === 'input') return [inputs[field] ?? null];
      if (name === 'source') return [field === 'row' ? source.row : source.table];
      if (name === 'setting') return [this.tables['settings']![0]?.[field] ?? null];
      return (reads[name] ?? []).map((one) => one[field] ?? null);
    };
    for (const read of action.reads) {
      const wanted = read.by.map(({ column, from }) => ({ column, values: valuesOf(from).filter((one) => !none(one)).map(String) }));
      reads[read.as] = this.tables[read.table]!.filter((row) => wanted.every((key) => key.values.includes(String(row[key.column])))).map((row) => ({ ...row }));
    }
    const now = this.now();
    const input = { contract: 'posting-rows@1', ledger: ledgerId, action: actionId, posting, phase: 'post', mode: 'save', origin: 'staff', now: iso(now), today: dayAt(this.zone, now), zone: this.zone, currency: 'EUR', source, lines: [{ line: '', lineTable: '', inputs, multipliers: {}, round: 1 }], reads, settings: this.tables['settings']![0] ?? {}, written: {}, version: '1.0.0' } as unknown as PostingInput;
    for (const one of ledger.rows(input).rows) {
      if (one.op !== 'update') throw new Error('only an order makes a stop, and here is none');
      const row = this.row(one.table, one.key['id'])!;
      const before = { ...row };
      Object.assign(row, one.set);
      this.stamped(one.table, before, row, null);
    }
  }
}
