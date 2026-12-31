/**
 * ONE CALL'S WORK IN PROGRESS.
 *
 * A call plans every line it is handed, in order, and two lines may share an
 * item: the second must see what the first took. So the rows read for the
 * call, the rows it has decided to add, and two running tallies — what has
 * been taken from each level and promised from each stock point — are kept
 * here, and every action writes through it.
 *
 * A row this answer adds has no key yet. It is given a label, and a later row
 * of the same answer names it by that label (`{"@row": …}`), which Adminium
 * turns into the key once the row is made.
 */

import type { PlannedRow, PostingInput, PostingLine, PostingNote, PostingOutput, PostingReason, PostingRefusal, PostingScalar, PostingWords } from '@adminium/add-on-contracts';

import { COST, QTY, readOr0, text } from './decimal.ts';

/** Why a line is refused, and what is only said of it: Adminium's words, with those its published types do not know yet. */
export type Reason = PostingReason | 'blocked' | 'number-known' | 'number-unknown' | 'not-ours';
export type Note = PostingNote | 'blocked' | 'number-unknown' | 'not-ours';
export type Value = PostingScalar | null;
export type Row = Record<string, Value>;
/** The key of a row that was read, or the label of one this answer adds. */
export type Ref = PostingScalar | { '@row': string };

export const same = (a: unknown, b: unknown): boolean => a !== null && a !== undefined && a !== '' && b !== null && b !== undefined && b !== '' && String(a) === String(b);
export const blank = (value: unknown): boolean => value === null || value === undefined || value === '';
/** Whether an item belongs to somebody else: on the shelf here, and nobody's here to sell, make or order. */
export const isTheirs = (item: Row): boolean => item['source'] === 'theirs';
/** A yes as each database hands one back. */
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';
/** Words as they are shown in lists and on a draft order: without control characters and line ends, and no blanks around them. */
export const plainText = (value: unknown): string => (blank(value) || typeof value === 'object' ? '' : String(value).replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim());
export const textOf = (value: unknown): string | null => (blank(value) ? null : String(value));

/** A stock point: one item in one place. `row` is empty for one this answer adds. */
export interface Point {
  key: string;
  ref: Ref;
  row: Row | null;
  item: Row;
  place: string;
  /** The place's key as it was handed over, for a row that names it. */
  placeKey: Value;
}

/** A level: what one stock point holds of one batch. `row` is empty for one this answer adds. */
export interface Level {
  key: string;
  ref: Ref;
  row: Row | null;
  point: Point;
  unassigned: boolean;
  batch: string;
  /** The shelf or pallet it lies on, by its key as text; `NO_SPOT` for goods that are not put away. */
  spot: string;
  /** The date of a batch whose level this answer adds: one that was read carries its own. */
  expires?: Value;
  /** Whether a level this answer adds is one of a stopped batch. */
  stopped?: boolean;
  /** The shelf a level this answer adds lies on. */
  shelf?: Row;
}

/** No shelf: what a level's `spot_key` holds for goods that are not put away yet, or in a place without shelves. */
export const NO_SPOT = '0';
/** A shelf or a pallet a line names: its key as it was read, and the row. */
export interface Spot {
  key: string;
  row: Row;
}
const spotKey = (row: Row): string => (blank(row['spot_key']) ? NO_SPOT : String(row['spot_key']));

/** The columns through which a row read names a place. */
const PLACE_LINKS = ['place_id', 'to_place_id', 'from_place_id', 'order_place_id', 'default_place_id'];

export class Book {
  readonly rows: PlannedRow[] = [];
  readonly refusals: PostingRefusal[] = [];
  readonly notes: { line: string; note: PostingNote; item?: string }[] = [];
  readonly words: PostingWords[] = [];
  /** What earlier lines of this call took from each level, and promised from each point. */
  readonly took = new Map<string, bigint>();
  readonly promised = new Map<string, bigint>();
  /** What this call set aside at each point with no batch named, and what it left waiting there. */
  private readonly loose = new Map<string, bigint>();
  private readonly waiting = new Map<string, bigint>();
  /** What this call put on order at each point, or took off. */
  private readonly ordered = new Map<string, bigint>();
  private readonly points = new Map<string, Point>();
  private readonly levels = new Map<string, Level>();
  private readonly batches = new Map<string, Ref>();
  /** The state each batch this answer adds starts in. */
  private readonly begun = new Map<string, string | null>();
  /** The levels this answer adds, by the point they are of. */
  private readonly added = new Map<Point, Level[]>();
  /** The levels this call stopped, or let go. */
  private readonly stops = new Map<string, boolean>();
  private readonly updated = new Set<string>();
  private readonly noted = new Set<string>();
  /** The rows read, by the text of one of their columns: a call of forty kits looks at its levels hundreds of times. */
  private readonly indexes = new Map<string, Map<string, Row[]>>();
  private places: Set<string> | undefined;

  readonly input: PostingInput;

  constructor(input: PostingInput) {
    this.input = input;
  }

  read(name: string): Row[] {
    return (this.input.reads[name] ?? []) as Row[];
  }

  /**
   * The levels read: those that hold something, and beside them the empty ones
   * this call may put stock onto (`idle`): of the batch it names, or in the
   * place it moves to. Any other empty level is not read: an item sees hundreds
   * of batches come and go, and a call reads so many rows at most.
   */
  private rowsOf(name: string): Row[] {
    if (name !== 'levels') return this.read(name);
    const rows = [...this.read('levels'), ...this.read('idle')];
    // Where a round is undone, every level of the batches it moved is read as well (`beside`): some of them for the second time.
    const beside = this.read('beside');
    if (beside.length === 0) return rows;
    const known = new Set(rows.map((row) => String(row['id'])));
    return [...rows, ...beside.filter((row) => !known.has(String(row['id'])))];
  }

  /** The rows read whose column holds this key, in the order they were read: none for an empty key. */
  readBy(name: string, column: string, key: unknown): readonly Row[] {
    if (blank(key)) return [];
    const of = `${name}.${column}`;
    let index = this.indexes.get(of);
    if (index === undefined) {
      index = new Map();
      for (const row of this.rowsOf(name)) {
        if (blank(row[column])) continue;
        const at = String(row[column]);
        const rows = index.get(at);
        if (rows === undefined) index.set(at, [row]);
        else rows.push(row);
      }
      this.indexes.set(of, index);
    }
    return index.get(String(key)) ?? [];
  }

  written(name: string): Row[] {
    return (this.input.written[name] ?? []) as Row[];
  }

  setting(name: string): Value {
    return (this.input.settings[name] ?? null) as Value;
  }

  /** The first line of the call: where a row that belongs to the round as a whole is put. */
  first(): string {
    return this.input.lines[0]?.line ?? '';
  }

  /**
   * The paper a movement was written for, so a batch says where it came from
   * and where it went. Inventory's own papers are always named. Of an app a
   * movement says which app it was (`by_app`; '-' for a table no app made),
   * and names the row only where the app says so, line by line: with `paper`,
   * or with the name it gives in `for`. Otherwise the stockroom would learn
   * whose visit or whose stay an item was used for, and the app was never
   * asked; a page then says that the app keeps the number.
   */
  paper(line: string): { by_app: Value; source_table: Value; source_row: Value } {
    const { table: source_table, row: source_row } = this.input.source;
    if (source_table.startsWith('inventory:')) return { by_app: null, source_table, source_row };
    const said = this.input.lines.find((one) => one.line === line)?.inputs;
    const cut = source_table.indexOf(':');
    const by_app = cut > 0 ? source_table.slice(0, cut) : '-';
    return yes(said?.['paper']) || plainText(said?.['for']) !== '' ? { by_app, source_table, source_row } : { by_app, source_table: null, source_row: null };
  }

  /**
   * The paper of a movement that gives back another. Whether the row is named
   * was settled when the first one was written: a round may undo many lines at
   * once, and an app may say otherwise by now. One from before papers were
   * noted gets the app and no row.
   */
  paperBack(line: string, row: Row): { by_app: Value; source_table: Value; source_row: Value } {
    const now = this.paper(line);
    if (now.by_app === null || blank(row['by_app'])) return now.by_app === null ? now : { ...now, source_table: null, source_row: null };
    return { by_app: row['by_app'] as Value, source_table: (row['source_table'] ?? null) as Value, source_row: (row['source_row'] ?? null) as Value };
  }

  insert(line: string, table: string, given: Record<string, Value | { '@row': string }>, label?: string): void {
    const values = table === 'movements' ? { ...this.paper(line), ...given } : given;
    this.rows.push(label === undefined ? { op: 'insert', table, line, values } : { op: 'insert', table, label, line, values });
  }

  /** One update a row and a column set: the same flag raised twice in a call is written once. */
  update(line: string, table: string, id: PostingScalar, set: Record<string, Value>): void {
    const mark = `${table}:${String(id)}:${JSON.stringify(set)}`;
    if (this.updated.has(mark)) return;
    this.updated.add(mark);
    this.rows.push({ op: 'update', table, line, key: { id }, set });
  }

  refuse(line: string, reason: Reason, more: { left?: string; item?: string } = {}): void {
    this.refusals.push({ line, reason: reason as PostingReason, ...more });
  }

  note(line: string, said: Note, item?: string): void {
    const note = said as PostingNote;
    const mark = JSON.stringify([line, note, item]);
    if (this.noted.has(mark)) return;
    this.noted.add(mark);
    this.notes.push(item === undefined ? { line, note } : { line, note, item });
  }

  /** The item of a key, from the rows read; a call that names one it was not handed has nothing to stand on. */
  item(id: unknown): Row {
    const found = this.readBy('items', 'id', id)[0];
    if (found === undefined) throw new Error(`item ${String(id)} was not read`);
    return found;
  }

  /**
   * Whether a place is one this call was shown: a place it read, or one a row
   * it read links to. Adminium lets an answer name no other, so a stock point
   * can be added only there.
   */
  private shown(place: unknown): boolean {
    if (this.places === undefined) {
      this.places = new Set(this.read('places').flatMap((row) => (blank(row['id']) ? [] : [String(row['id'])])));
      for (const rows of Object.values(this.input.reads)) for (const row of rows as Row[]) for (const column of PLACE_LINKS) if (!blank(row[column])) this.places.add(String(row[column]));
    }
    return !blank(place) && this.places.has(String(place));
  }

  /**
   * The stock point of an item in a place: the one read, or one this answer
   * adds (once). Nothing when there is none and the place is not one the call
   * was shown: such a point cannot be added, and the caller says so.
   */
  point(line: string, item: Row, place: unknown, cost?: bigint): Point | null {
    const key = `${String(item['id'])}:${String(place)}`;
    const known = this.points.get(key);
    if (known !== undefined) return known;
    const row = this.readBy('points', 'item_id', item['id']).find((one) => same(one['place_id'], place)) ?? null;
    let point: Point;
    if (row !== null) point = { key: `p${String(row['id'])}`, ref: row['id'] as PostingScalar, row, item, place: String(place), placeKey: row['place_id'] ?? null };
    else if (!this.shown(place)) return null;
    else {
      const label = `p:${key}`;
      // A new stock point starts at the item's average — the one this answer is about to give it, when it moves it. Goods of somebody else are worth nothing here.
      this.insert(line, 'stock_points', { item_id: item['id'] as Value, place_id: place as Value, cost_avg: text(isTheirs(item) ? 0n : (cost ?? readOr0(item['cost_avg'], COST)), COST) }, label);
      point = { key: label, ref: { '@row': label }, row: null, item, place: String(place), placeKey: place as Value };
    }
    this.points.set(key, point);
    return point;
  }

  /** The stock point of an item in a place as it was read, or nothing: a question never adds one. */
  pointRead(item: Row, place: unknown): Point | null {
    const row = this.readBy('points', 'item_id', item['id']).find((one) => same(one['place_id'], place));
    return row === undefined ? null : { key: `p${String(row['id'])}`, ref: row['id'] as PostingScalar, row, item, place: String(place), placeKey: row['place_id'] ?? null };
  }

  /**
   * A hold on a stock point, as an answer adds it: whose it is and where, by
   * key and by name, said here. Copied by a rule of the table, each would be
   * read again row by row, and one order of a menu's dishes makes hundreds.
   */
  hold(point: Point, values: Record<string, Value>): Record<string, Value | { '@row': string }> {
    const place = point.row?.['place_name'] ?? this.read('places').find((one) => same(one['id'], point.placeKey))?.['name'] ?? null;
    return { stock_point_id: point.ref as Value | { '@row': string }, item_id: point.row?.['item_id'] ?? point.item['id'] ?? null, item_name: point.row?.['item_name'] ?? point.item['name'] ?? null, place_id: point.placeKey, place_name: place, ...values };
  }

  /** The levels a stock point holds, as read. A point this answer adds holds none yet. */
  levelsOf(point: Point): Level[] {
    const added = this.added.get(point) ?? [];
    if (point.row === null) return [...added];
    return [...this.readBy('levels', 'stock_point_id', point.row['id']).map((row) => this.levelOfRow(point, row)), ...added];
  }

  levelOfRow(point: Point, row: Row): Level {
    const key = `l${String(row['id'])}`;
    const known = this.levels.get(key);
    if (known !== undefined) return known;
    const level: Level = { key, ref: row['id'] as PostingScalar, row, point, unassigned: yes(row['unassigned']), batch: String(row['batch_id']), spot: spotKey(row) };
    this.levels.set(key, level);
    return level;
  }

  /**
   * Whether a level's goods are stopped: on hand, for nobody to pick. The
   * batch nobody has named never is.
   */
  stopped(level: Level): boolean {
    return this.stops.get(level.key) ?? (level.row === null ? level.stopped === true : yes(level.row['held_back']));
  }

  /** Stops a level's goods, or lets them go. */
  stop(line: string, level: Level, stopped: boolean): void {
    if (this.stopped(level) === stopped || typeof level.ref === 'object') return;
    this.stops.set(level.key, stopped);
    this.update(line, 'levels', level.ref, { held_back: stopped });
  }

  /**
   * The level of a batch in a stock point, on a shelf or on none: the one
   * read, or one this answer adds (once). A level added of a stopped batch is
   * stopped too: `stopped` says so where the caller knows, else the batch's
   * other levels do, those of the same place before any.
   */
  level(line: string, point: Point, batch: Ref, unassigned: boolean, stopped?: boolean, spot: Spot | null = null): Level {
    const batchKey = typeof batch === 'object' ? batch['@row'] : String(batch);
    const at = spot?.key ?? NO_SPOT;
    if (point.row !== null && typeof batch !== 'object') {
      const row = this.readBy('levels', 'stock_point_id', point.row['id']).find((one) => same(one['batch_id'], batch) && spotKey(one) === at);
      if (row !== undefined) return this.levelOfRow(point, row);
    }
    const label = `l:${point.key}:${batchKey}${spot === null ? '' : `:${at}`}`;
    const known = this.levels.get(label);
    if (known !== undefined) return known;
    const beside = this.readBy('levels', 'batch_id', typeof batch === 'object' ? null : batch);
    const here = beside.filter((one) => same(one['stock_point_id'], point.row?.['id']));
    const stop = !unassigned && (stopped ?? (here.length > 0 ? here : beside).some((one) => yes(one['held_back'])));
    const lies: Record<string, Value> = spot === null ? {} : { spot_id: spot.row['id'] ?? null, spot_key: Number(spot.row['id']) };
    this.insert(line, 'levels', { stock_point_id: point.ref as Value | { '@row': string }, batch_id: batch as Value | { '@row': string }, ...lies, ...(stop ? { held_back: true } : {}) }, label);
    const level: Level = { key: label, ref: { '@row': label }, row: null, point, unassigned, batch: batchKey, spot: at, stopped: stop, ...(spot === null ? {} : { shelf: spot.row }) };
    this.levels.set(label, level);
    this.added.set(point, [...(this.added.get(point) ?? []), level]);
    return level;
  }

  /** The batch nobody has named, of an item: the one read, or one this answer adds (once). Its code is a dash, or two. */
  unassignedBatch(line: string, item: Row): Ref {
    const key = String(item['id']);
    const known = this.batches.get(key);
    if (known !== undefined) return known;
    // A level of it is always read: any place's level names it, before a batch that has none.
    const found = this.readBy('levels', 'item_id', item['id']).find((one) => yes(one['unassigned']))?.['batch_id'] ?? this.readBy('batches', 'item_id', item['id']).find((one) => yes(one['unassigned']))?.['id'];
    let ref: Ref;
    if (found !== undefined && !blank(found)) ref = found as PostingScalar;
    else {
      // An item kept by batch may have one with no level (the sample data makes them), which a call that reads no batches
      // cannot see: it takes a code of its own, or it would be refused for a code that is taken.
      const code = this.input.reads['batches'] === undefined && yes(item['tracks_batches']) ? '--' : '-';
      const label = `b:${key}:-`;
      this.insert(line, 'batches', { item_id: item['id'] as Value, code, unassigned: true, expires_on: null, received_on: null }, label);
      ref = { '@row': label };
    }
    this.batches.set(key, ref);
    return ref;
  }

  /**
   * A batch with a code, of an item: the one read, or one this answer adds
   * (once). `made` says which, because only a new batch takes the date typed.
   */
  codedBatch(line: string, item: Row, code: string, values: { expires: Value; received: Value; state?: string | null }): { ref: Ref; made: boolean; row: Row | null; state: string | null } {
    const key = `${String(item['id'])}:${code}`;
    const row = this.readBy('batches', 'item_id', item['id']).find((one) => !yes(one['unassigned']) && String(one['code']) === code);
    if (row !== undefined) return { ref: row['id'] as PostingScalar, made: false, row, state: textOf(row['state']) };
    const known = this.batches.get(key);
    if (known !== undefined) return { ref: known, made: true, row: null, state: this.begun.get(key) ?? null };
    const label = `b:${key}`.slice(0, 64);
    this.insert(line, 'batches', { item_id: item['id'] as Value, code, unassigned: false, expires_on: values.expires, received_on: values.received, ...(values.state ? { state: values.state } : {}) }, label);
    const ref: Ref = { '@row': label };
    this.batches.set(key, ref);
    this.begun.set(key, values.state ?? null);
    return { ref, made: true, row: null, state: values.state ?? null };
  }

  /** The levels of a batch in a stock point as they were read, one a shelf it lies on, or only that of one shelf (`NO_SPOT`: of none). */
  batchLevels(point: Point, batch: Ref, spot?: string | null): Level[] {
    if (point.row === null || typeof batch === 'object') return [];
    return this.readBy('levels', 'stock_point_id', point.row['id'])
      .filter((one) => same(one['batch_id'], batch) && (spot === undefined || spot === null || spotKey(one) === spot))
      .map((row) => this.levelOfRow(point, row));
  }

  /**
   * The level of the batch nobody has named, in a stock point: of a shelf, or
   * the one of no shelf. That last one alone may go below nothing.
   */
  unassignedLevel(line: string, point: Point, spot: Spot | null = null): Level {
    const at = spot?.key ?? NO_SPOT;
    const read = point.row === null ? undefined : this.readBy('levels', 'stock_point_id', point.row['id']).find((one) => yes(one['unassigned']) && spotKey(one) === at);
    if (read !== undefined) return this.levelOfRow(point, read);
    return this.level(line, point, this.unassignedBatch(line, point.item), true, undefined, spot);
  }

  /**
   * The shelf or pallet a line names (`input`), where it stands in the place
   * the goods are in: `null` when the line names none, `'wrong'` when it is
   * gone or in another place.
   */
  spot(line: PostingLine, input: string, place: string): Spot | null | 'wrong' {
    const key = inputKey(line, input);
    if (key === null) return null;
    const row = this.readBy('spots', 'id', key)[0];
    if (row === undefined) throw new Error('the shelf a line names was not read');
    return String(row['state'] ?? 'in_use') === 'in_use' && same(row['place_id'], place) ? { key: String(row['id']), row } : 'wrong';
  }

  /**
   * What a level still holds once this call's earlier takes are off it. What
   * is set aside from this very batch (a serial number kept for a job) is
   * nobody else's to pick; whoever names the batch means it, and sees it all.
   */
  left(level: Level, named = false): bigint {
    const kept = named || level.row === null ? 0n : readOr0(level.row['set_aside'], QTY);
    return (level.row === null ? 0n : readOr0(level.row['qty'], QTY)) - kept - (this.took.get(level.key) ?? 0n);
  }

  /** What anybody may pick of a level: nothing of a stopped one. */
  pickable(level: Level): bigint {
    return this.stopped(level) ? 0n : this.left(level);
  }

  take(level: Level, amount: bigint): void {
    this.took.set(level.key, (this.took.get(level.key) ?? 0n) + amount);
  }

  /** What a stock point can still promise: on hand less reserved, less what this call has promised. Never below nothing. */
  available(point: Point): bigint {
    const stored = point.row === null ? 0n : readOr0(point.row['available'], QTY);
    const open = stored - (this.promised.get(point.key) ?? 0n);
    return open > 0n ? open : 0n;
  }

  promise(point: Point, amount: bigint): void {
    this.promised.set(point.key, (this.promised.get(point.key) ?? 0n) + amount);
  }

  /** A promise that names no batch: any of the point's stock may keep it. */
  promiseLoose(point: Point, amount: bigint): void {
    this.promise(point, amount);
    this.loose.set(point.key, (this.loose.get(point.key) ?? 0n) + amount);
  }

  looseAt(point: Point): bigint {
    return this.loose.get(point.key) ?? 0n;
  }

  waitFor(point: Point, amount: bigint): void {
    this.waiting.set(point.key, (this.waiting.get(point.key) ?? 0n) + amount);
  }

  waitingAt(point: Point): bigint {
    return this.waiting.get(point.key) ?? 0n;
  }

  /** What a stock point can give without touching what is set aside, or nothing to say (null) when nothing is. `own`: what is set aside for whoever takes. */
  beyondAside(point: Point, own = 0n): bigint | null {
    const aside = (point.row === null ? 0n : readOr0(point.row['set_aside'], QTY) - readOr0(point.row['blocked_aside'], QTY)) - own;
    if (aside <= 0n) return null;
    // Stopped goods keep nobody's box full, and what is taken of them empties none.
    const taken = this.levelsOf(point).reduce((sum, level) => sum + (this.stopped(level) ? 0n : (this.took.get(level.key) ?? 0n)), 0n);
    const rest = readOr0(point.row?.['on_hand'], QTY) - readOr0(point.row?.['blocked'], QTY) - taken - aside;
    return rest > 0n ? rest : 0n;
  }

  /** One movement of a level. `qty` is signed: in is plus. */
  move(line: string, level: Level, kind: string, qty: bigint, more: { cost?: bigint; reason?: Value; note?: Value; reverses?: Value; pair?: { '@row': string }; label?: string } = {}): void {
    const cost = more.cost ?? readOr0(level.point.item['cost_avg'], COST);
    this.insert(
      line,
      'movements',
      {
        level_id: level.ref as Value | { '@row': string },
        kind,
        qty: text(qty, QTY),
        unit_cost: text(cost, COST),
        reason_id: more.reason ?? null,
        note: more.note ?? null,
        reverses_id: more.reverses ?? null,
        pair_id: more.pair ?? null,
      },
      more.label,
    );
    this.take(level, -qty);
  }

  /** One movement of a level known only by its key (a count line names its level outright). */
  moveAt(line: string, levelId: Value, kind: string, qty: bigint, cost: bigint, more: { reason?: Value; reverses?: Value } = {}): void {
    this.insert(line, 'movements', { level_id: levelId, kind, qty: text(qty, QTY), unit_cost: text(cost, COST), reason_id: more.reason ?? null, note: null, reverses_id: more.reverses ?? null, pair_id: null });
  }

  /** A change of what is on order at a stock point. `qty` is signed: more on order is plus. */
  onOrder(line: string, point: Point, qty: bigint, kind: string): void {
    this.insert(line, 'on_order_moves', { stock_point_id: point.ref as Value | { '@row': string }, qty: text(qty, QTY), kind });
    this.ordered.set(point.key, (this.ordered.get(point.key) ?? 0n) + qty);
  }

  /** What this call puts back on order at a stock point known only by its key. */
  orderAgain(line: string, pointId: Value, qty: bigint): void {
    this.insert(line, 'on_order_moves', { stock_point_id: pointId, qty: text(qty, QTY), kind: 'reopened' });
    const key = `p${String(pointId)}`;
    this.ordered.set(key, (this.ordered.get(key) ?? 0n) + qty);
  }

  /** What is on order at a stock point once this call is done. */
  onOrderAt(point: Point): bigint {
    return (point.row === null ? 0n : readOr0(point.row['on_order'], QTY)) + (this.ordered.get(point.key) ?? 0n);
  }

  /** Marks a stock point as one to count again. A point this answer adds cannot be marked yet. */
  needsCount(line: string, point: Point): void {
    if (point.row !== null && !yes(point.row['needs_count'])) this.update(line, 'stock_points', point.row['id'] as PostingScalar, { needs_count: true });
  }

  output(): PostingOutput {
    const out: PostingOutput = { rows: this.rows };
    if (this.refusals.length > 0) out.refusals = this.refusals;
    if (this.notes.length > 0) out.notes = this.notes;
    if (this.input.mode === 'words') out.words = this.words;
    return out;
  }
}

/** A line's input as text, or nothing. */
export const inputText = (line: PostingLine, name: string): string | null => {
  const value = line.inputs[name];
  return value === null || value === undefined || value === '' || typeof value === 'object' ? null : String(value);
};

/**
 * A line's input exactly as it was handed over, or nothing. A key is passed on
 * as it came — a number stays a number — because Adminium lets an answer name
 * only a row the call was shown, and "1" is not the key 1.
 */
export const inputKey = (line: PostingLine, name: string): PostingScalar | null => {
  const value = line.inputs[name];
  return value === null || value === undefined || value === '' || typeof value === 'object' ? null : value;
};

/** A value of a row read, as it is, or nothing when it is empty. */
export const keyOf = (value: unknown): PostingScalar | null => (blank(value) || typeof value === 'object' ? null : (value as PostingScalar));

/** A line's input that names a row of another table. */
export const inputRow = (line: PostingLine, name: string): { table: string; row: string } | null => {
  const value = line.inputs[name];
  return value !== null && typeof value === 'object' ? value : null;
};
