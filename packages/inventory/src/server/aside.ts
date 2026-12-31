/**
 * STOCK SET ASIDE FOR ONE ROW, AND STOCK A ROW IS WAITING FOR.
 *
 * A repair, a production order, a customer's back-order: each wants a part
 * for itself. `hold-item` sets it aside, takes it when it is used, and lets
 * it go when it is not. A row that says it will wait is not refused when the
 * shelf is short: what is missing is kept as a hold with no goods yet, goes
 * onto a supplier's order, and is set aside in the save that books the
 * delivery in. The oldest is served first.
 *
 * UNLIKE A SHOP'S HOLD, IT NEVER PROMISES WHAT IS NOT THERE, whatever the
 * settings say of selling short: a part cannot be put in a box twice.
 *
 * ONE HOLD, AND ITS PIECES. The row a hold starts with carries the whole
 * story: what was wanted, how much of it is here (`got`), and its state. A
 * delivery that brings a part of it adds a PIECE: a held row of its own that
 * names the first (`part_of_id`) and the call that began it
 * (`for_receipt_id`), so using or letting go finds them all.
 *
 * WAITING OR ORDERED is one rule, worked out again whenever what is on order
 * moves: oldest first, a hold is ordered while what is on its way covers it
 * and everyone before it.
 */

import type { PostingLine, PostingScalar } from '@adminium/add-on-contracts';

import { type Book, blank, inputKey, inputText, isTheirs, keyOf, type Level, type Point, plainText, type Ref, type Row, same, textOf, type Value, yes } from './book.ts';
import { byShelf, expired } from './batches.ts';
import { max, min, QTY, readOr0, shown, text } from './decimal.ts';
import { quantityOf } from './expand.ts';
import { pointOf } from './place.ts';
import { addOwn, nothing, reverseMoves, take } from './use.ts';

/** The states a hold is still something in. */
export const OPEN = ['held', 'waiting', 'ordered'];
export const MISSING = ['waiting', 'ordered'];
/** The kinds of movement a hold may end in. */
const TAKES = ['used', 'sold', 'consumed'];
/** How much of who it is for is kept: a job's number, not a letter. */
const FOR_LENGTH = 80;

/** A stored hold, with what this call has decided of it so far; written once, when all is decided. */
export interface Hold {
  row: Row;
  id: number;
  state: string;
  qty: bigint;
  got: bigint;
  /** How much its job took of it already, in parts. */
  taken: bigint;
  poLine: Value;
  expected: Value;
}

const isPiece = (hold: Hold): boolean => !blank(hold.row['part_of_id']);
const byAge = (a: Hold, b: Hold): number => a.id - b.id;

/** The holds a call was handed, by reading them (two reads may both find one) or as what its round wrote, each once. */
export function holdsOf(book: Book, ...names: string[]): Hold[] {
  const seen = new Map<string, Hold>();
  for (const row of [...names.flatMap((name) => book.read(name)), ...book.written('reservations')]) {
    if (!yes(row['aside']) || seen.has(String(row['id']))) continue;
    seen.set(String(row['id']), {
      row,
      id: Number(row['id']),
      state: String(row['state']),
      qty: readOr0(row['qty'], QTY),
      got: readOr0(row['got'], QTY),
      taken: readOr0(row['taken'], QTY),
      poLine: row['po_line_id'] ?? null,
      expected: row['expected_on'] ?? null,
    });
  }
  return [...seen.values()].sort(byAge);
}

/** Writes what changed of each hold, one change a row. */
export function keep(book: Book, line: string, holds: readonly Hold[]): void {
  for (const hold of holds) {
    const set: Record<string, Value> = {};
    if (hold.state !== String(hold.row['state'])) set['state'] = hold.state;
    // Beside it the same amount as something set aside, which a customer's order never is: what the totals of it add up.
    if (hold.qty !== readOr0(hold.row['qty'], QTY)) set['qty'] = set['aside_qty'] = text(hold.qty, QTY);
    if (hold.got !== readOr0(hold.row['got'], QTY)) set['got'] = text(hold.got, QTY);
    if (hold.taken !== readOr0(hold.row['taken'], QTY)) set['taken'] = text(hold.taken, QTY);
    if (!same(hold.poLine, hold.row['po_line_id']) && !(blank(hold.poLine) && blank(hold.row['po_line_id']))) set['po_line_id'] = hold.poLine;
    if (String(hold.expected ?? '') !== String(hold.row['expected_on'] ?? '')) set['expected_on'] = hold.expected;
    if (Object.keys(set).length > 0) book.update(line, 'reservations', hold.row['id'] as PostingScalar, set);
  }
}

/**
 * What a stock point can still set aside: what it has available, and never
 * stock past its date or stopped. `available` leaves out every promise; the dates are
 * judged on the batches, less what is promised from them without a name.
 */
export function spare(book: Book, point: Point): { amount: bigint; cause: 'out-of-stock' | 'expired' } {
  const available = book.available(point);
  const levels = book.levelsOf(point);
  let good = 0n;
  let old = false;
  for (const level of levels) {
    const left = book.pickable(level);
    if (left <= 0n) continue;
    if (!level.unassigned && expired(level, book.input.today)) old = true;
    else good += left;
  }
  const named = levels.reduce((sum, level) => sum + (level.row === null ? 0n : readOr0(level.row['set_aside'], QTY)), 0n);
  const unnamed = max(0n, (point.row === null ? 0n : readOr0(point.row['reserved'], QTY)) - named) + book.looseAt(point);
  const able = max(0n, good - unnamed);
  return able < available ? { amount: able, cause: old ? 'expired' : 'out-of-stock' } : { amount: available, cause: 'out-of-stock' };
}

/** The holds that still miss something at a stock point, oldest first. */
const missingAt = (holds: readonly Hold[], point: Point): Hold[] => holds.filter((hold) => MISSING.includes(hold.state) && same(hold.row['stock_point_id'], point.row?.['id']));

/** Gives what a stock point can spare to who waits there, oldest first; a part of what is wanted is given too. */
export function serve(book: Book, line: string, point: Point, holds: readonly Hold[], most?: bigint): void {
  const able = spare(book, point).amount;
  let left = most === undefined ? able : min(able, most);
  for (const hold of missingAt(holds, point)) {
    if (left <= 0n) return;
    const give = min(left, hold.qty);
    if (give <= 0n) continue;
    if (give === hold.qty) hold.state = 'held';
    else {
      hold.qty -= give;
      book.insert(line, 'reservations', {
        ...asideRow(book, point, give, 'held', give, give),
        // The piece is named as its first row is: one from before the names were told apart carries what that carried.
        held_table: hold.row['held_table'] ?? hold.row['source_table'] ?? null,
        held_row: hold.row['held_row'] ?? hold.row['source_row'] ?? null,
        by_app: hold.row['by_app'] ?? null,
        source_table: hold.row['source_table'] ?? null,
        source_row: hold.row['source_row'] ?? null,
        for_label: hold.row['for_label'] ?? null,
        waits: true,
        part_of_id: hold.row['id'] ?? null,
        for_receipt_id: hold.row['receipt_id'] ?? null,
      });
    }
    hold.got += give;
    book.promiseLoose(point, give);
    left -= give;
  }
}

/** The supplier's line a hold reads as ordered on, when the call knows it. */
export interface Coming {
  poLine: Value;
  expected: Value;
}

/** Says of each hold still missing something whether what is on its way covers it. `onOrder`: what is on order once this call is done. */
export function cover(point: Point, holds: readonly Hold[], onOrder: bigint, coming?: Coming): void {
  let left = onOrder;
  for (const hold of missingAt(holds, point)) {
    // One that does not fit is not stepped over for a smaller, younger one.
    const fits = left >= hold.qty;
    left = fits ? left - hold.qty : 0n;
    if (!fits) {
      hold.state = 'waiting';
      hold.poLine = null;
      hold.expected = null;
    } else if (hold.state === 'waiting') {
      hold.state = 'ordered';
      // With no order in hand, the one it stood on before is the best that is known.
      hold.poLine = coming?.poLine ?? hold.poLine;
      hold.expected = coming?.expected ?? hold.expected;
    }
  }
}

const onOrderOf = (point: Point): bigint => (point.row === null ? 0n : readOr0(point.row['on_order'], QTY));

/** A hold's row as an answer adds it. */
const asideRow = (book: Book, point: Point, qty: bigint, state: string, wanted: bigint, got: bigint): Record<string, Value | { '@row': string }> =>
  book.hold(point, { qty: text(qty, QTY), aside_qty: text(qty, QTY), state, aside: true, wanted: text(wanted, QTY), got: text(got, QTY) });

/** Who a hold is for, on one line. */
function forWhom(line: PostingLine): string | null {
  const plain = plainText(line.inputs['for']).slice(0, FOR_LENGTH);
  return plain === '' ? null : plain;
}

/**
 * Whose a hold is. `held_*` always names the row, for this code alone: no role
 * of the stockroom reads it. What the stockroom reads (`source_*`) is filled
 * where the app says so, with `paper` or a name in `for`, as on a movement.
 */
function whose(book: Book, line: PostingLine): Record<string, Value> {
  const { by_app, source_table, source_row } = book.paper(line.line);
  return { held_table: book.input.source.table, held_row: book.input.source.row, by_app, source_table, source_row };
}

/** An amount of one batch over the levels it lies on: on a single one if one holds it all. */
function onShelves(book: Book, levels: readonly Level[], amount: bigint): { level: Level; amount: bigint }[] {
  const whole = levels.find((level) => book.left(level) >= amount);
  if (whole !== undefined) return [{ level: whole, amount }];
  let rest = amount;
  return levels.flatMap((level) => {
    const part = min(rest, max(0n, book.left(level)));
    rest -= part;
    return part > 0n ? [{ level, amount: part }] : [];
  });
}

/** One line set aside: all of it, or — for a row that waits — what there is, and a place in the line for the rest. */
function setAside(book: Book, line: PostingLine, holds: readonly Hold[]): void {
  const amount = quantityOf(line);
  if (amount === 0n) return;
  const item = book.item(line.inputs['item']);
  const name = textOf(item['name']) ?? undefined;
  const decimals = Number(item['decimals'] ?? 0);
  const refuse = (reason: 'out-of-stock' | 'expired' | 'blocked' | 'not-ours', left: bigint): void => book.refuse(line.line, reason, { left: shown(left, decimals), ...(name === undefined ? {} : { item: name }) });
  // Goods of somebody else are set aside only by an app that says it knows whose they are.
  if (isTheirs(item) && !yes(line.inputs['theirs'])) return refuse('not-ours', 0n);
  const point = pointOf(book, line, item, null);
  if (point === null) return refuse('out-of-stock', 0n);
  // Whoever waited before this row is served first.
  serve(book, line.line, point, holds);

  const batch = inputKey(line, 'batch');
  let levels: Level[] = [];
  let can = spare(book, point);
  if (batch !== null) {
    // One batch may lie on several shelves.
    levels = book.batchLevels(point, batch).sort(byShelf);
    if (levels.some((level) => expired(level, book.input.today))) return refuse('expired', 0n);
    if (levels.some((level) => book.stopped(level))) return refuse('blocked', 0n);
    // What is set aside with no batch named may stand on this one: `spare` has already left room for it.
    can = { amount: min(levels.reduce((sum, level) => sum + max(0n, book.left(level)), 0n), can.amount), cause: 'out-of-stock' };
  }
  const got = min(can.amount, amount);
  // A stranger never makes the business order goods, and one exact batch cannot be waited for.
  const waits = yes(line.inputs['wait']) && book.input.origin !== 'public' && batch === null;
  if (got < amount && !waits) return refuse(can.cause, can.amount);

  const missing = amount - got;
  const who = { ...whose(book, line), for_label: forWhom(line), waits };
  const ahead = missingAt(holds, point).reduce((sum, hold) => sum + hold.qty, 0n) + book.waitingAt(point);
  const state = missing === 0n ? 'held' : onOrderOf(point) - ahead >= missing ? 'ordered' : 'waiting';
  const label = `h:${line.line}`.slice(0, 64);
  const parts = batch === null ? [] : onShelves(book, levels, got);
  book.insert(line.line, 'reservations', { ...asideRow(book, point, missing > 0n ? missing : (parts[0]?.amount ?? amount), state, amount, got), ...who, level_id: (parts[0]?.level.ref ?? null) as Value }, label);
  // What lies on another shelf is a piece of its own: a hold names one level.
  for (const { level, amount: part } of parts.slice(1)) book.insert(line.line, 'reservations', { ...asideRow(book, point, part, 'held', part, part), ...who, level_id: level.ref as Value, part_of_id: { '@row': label } });
  if (missing > 0n) {
    book.waitFor(point, missing);
    if (got > 0n) book.insert(line.line, 'reservations', { ...asideRow(book, point, got, 'held', got, got), ...who, part_of_id: { '@row': label } });
  }
  if (got > 0n) {
    if (parts.length === 0) book.promiseLoose(point, got);
    else {
      book.promise(point, got);
      for (const { level, amount: part } of parts) book.take(level, part);
    }
  }
}

/** The holds of the round in hand: what its own call wrote, and the pieces deliveries added to it. */
export function ownHolds(book: Book, holds: readonly Hold[]): Hold[] {
  const mine = book.written('reservations');
  const calls = mine.map((row) => row['receipt_id']);
  return holds.filter((hold) => mine.some((row) => same(row['id'], hold.id)) || calls.some((call) => same(call, hold.row['for_receipt_id'])));
}

/** Sets aside, for each line of the call. */
export function reserveItem(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) setAside(book, line, holds);
  keep(book, book.first(), holds);
}

/**
 * Takes for each line of the call. The round's own holds are done with first,
 * so what they kept is there to take; one whose goods never came is taken all
 * the same, as any work a shop has done is. A customer who set nothing aside
 * is held to what is there.
 *
 * WHAT THE JOB TOOK IN PARTS BEFORE (`take`) is out of the shelf already: only
 * the rest is taken now.
 */
export function useItem(book: Book): void {
  const own = ownHolds(book, holdsOf(book, 'open')).filter((hold) => OPEN.includes(hold.state));
  const kept: { at: string; level: unknown; qty: bigint }[] = [];
  for (const hold of own) {
    if (hold.state === 'held') kept.push({ at: String(hold.row['stock_point_id']), level: hold.row['level_id'], qty: hold.qty });
    hold.state = 'fulfilled';
  }
  keep(book, book.first(), own);
  const firsts = own.filter((hold) => !isPiece(hold));
  const before = new Map<string, bigint>();
  for (const hold of own) before.set(String(hold.row['item_id']), (before.get(String(hold.row['item_id'])) ?? 0n) + hold.taken);
  for (const line of book.input.lines) {
    const asked = quantityOf(line);
    if (asked === 0n) continue;
    const item = book.item(line.inputs['item']);
    const place = heldPlace(book, firsts, item, asked);
    const gone = min(asked, before.get(String(item['id'])) ?? 0n);
    const amount = asked - gone;
    if (gone > 0n) before.set(String(item['id']), (before.get(String(item['id'])) ?? 0n) - gone);
    if (amount === 0n) continue;
    const point = pointOf(book, line, item, place);
    if (book.input.origin === 'public' && own.length === 0) {
      const can = point === null ? { amount: 0n, cause: 'out-of-stock' as const } : spare(book, point);
      if (amount > can.amount) {
        const name = textOf(item['name']);
        book.refuse(line.line, can.cause, { left: shown(can.amount, Number(item['decimals'] ?? 0)), ...(name === null ? {} : { item: name }) });
        continue;
      }
      if (point !== null) book.promise(point, amount);
    }
    const mine = nothing();
    if (point !== null) for (const one of kept) if (same(one.at, point.row?.['id'])) addOwn(book, mine, point, one.level, one.qty);
    const kind = inputText(line, 'kind');
    take(
      book,
      line,
      { item, amount, action: 'use', place, to: null },
      { kind: kind !== null && TAKES.includes(kind) ? kind : 'used', batch: inputKey(line, 'batch'), strict: false, byItem: true, shelf: null, theirs: yes(line.inputs['theirs']), reason: null, note: null },
      { promise: false, own: mine },
    );
  }
}

/** Where a line's own hold stands: the first of the item and the quantity that no earlier line used. */
function heldPlace(book: Book, holds: Hold[], item: Row, amount: bigint): PostingScalar | null {
  const at = holds.findIndex((hold) => same(hold.row['item_id'], item['id']) && readOr0(hold.row['wanted'], QTY) === amount);
  if (at === -1) return null;
  const [hold] = holds.splice(at, 1);
  const point = book.read('points').find((row) => same(row['id'], hold?.row['stock_point_id']));
  return point === undefined ? null : keyOf(point['place_id']);
}

/** A round undone: the stock it took is put back, its holds are let go, and what that leaves is given to who waits. */
export function releaseItem(book: Book): void {
  reverseMoves(book);
  const at = book.first();
  const holds = holdsOf(book, 'open');
  const own = ownHolds(book, holds);
  const points = new Map<string, Point>();
  const pointAt = (id: unknown): Point | null => {
    const row = book.read('points').find((one) => same(one['id'], id));
    if (row === undefined) return null;
    const point = points.get(String(id)) ?? { key: `p${String(row['id'])}`, ref: row['id'] as Ref, row, item: { id: row['item_id'] ?? null }, place: String(row['place_id']), placeKey: row['place_id'] ?? null };
    points.set(String(id), point);
    return point;
  };
  for (const hold of own) {
    if (!OPEN.includes(hold.state)) continue;
    const point = pointAt(hold.row['stock_point_id']);
    if (hold.state === 'held' && point !== null) {
      const level = blank(hold.row['level_id']) ? undefined : book.levelsOf(point).find((one) => same(one.row?.['id'], hold.row['level_id']));
      if (level === undefined) book.promiseLoose(point, -hold.qty);
      else {
        // Stopped goods let go are still nobody's to have.
        if (!book.stopped(level)) book.promise(point, -hold.qty);
        book.take(level, -hold.qty);
      }
    }
    hold.state = 'released';
  }
  // Stock the round had taken is back on its level.
  for (const row of book.written('movements')) {
    const point = pointAt(row['stock_point_id']);
    if (point === null) continue;
    const qty = readOr0(row['qty'], QTY);
    const level = book.levelsOf(point).find((one) => same(one.row?.['id'], row['level_id']));
    if (level !== undefined) book.take(level, qty);
    if (level === undefined || !book.stopped(level)) book.promise(point, qty);
  }
  for (const point of points.values()) {
    serve(book, at, point, holds);
    cover(point, holds, onOrderOf(point));
  }
  keep(book, at, holds);
}

/** What is on its way, judged again in every place of an item: a delivery may arrive somewhere else than it was ordered to. */
function coverAll(book: Book, item: Row, holds: readonly Hold[]): void {
  for (const row of book.read('points')) {
    if (!same(row['item_id'], item['id'])) continue;
    const point = book.pointRead(item, row['place_id']);
    if (point !== null) cover(point, holds, book.onOrderAt(point));
  }
}

/**
 * WHO WAITS, AFTER GOODS CAME INTO A PLACE OR LEFT IT AGAIN (a receipt undone,
 * a line sent back, a transfer undone).
 *
 * Where the shelf no longer covers what is set aside, the youngest holds that
 * would wait go back to waiting. One that never said it waits stays as it
 * is: a person decides, and the stock point says it is not covered. Then
 * whoever waits is served, oldest first.
 */
export function serveWaiting(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const item = book.item(line.inputs['item']);
    serveAt(book, line.line, item, book.pointRead(item, line.inputs['place']), holds);
  }
  keep(book, book.first(), holds);
}

/**
 * The same for one line. `came`: what this very call brings into the place that
 * anybody may have, or takes from it (below nothing); the totals read do not
 * hold it yet. `own`: how much of that is set aside by name. It was promised
 * before and stays so, and frees or takes nothing.
 */
export function serveAt(book: Book, line: string, item: Row, point: Point | null, holds: readonly Hold[], came = 0n, own = 0n): void {
  // Nobody waits at a stock point that was not there before.
  if (point !== null && point.row !== null) {
    if (came !== own) book.promise(point, own - came);
    takeBack(book, point, holds, came);
    serve(book, line, point, holds);
  }
  coverAll(book, item, holds);
}

/** Holds the shelf does not cover any more, back to waiting: the youngest first. */
function takeBack(book: Book, point: Point, holds: readonly Hold[], came: bigint): void {
  // What is set aside by name stays with its batch, stopped or gone again: no other goods stand in for it, and nobody gives theirs up for it.
  const beside = book.levelsOf(point).reduce((sum, level) => sum + max(0n, readOr0(level.row?.['set_aside'], QTY) - (book.stopped(level) ? 0n : max(0n, book.left(level, true)))), 0n);
  let lack = readOr0(point.row?.['reserved'], QTY) - beside - (readOr0(point.row?.['on_hand'], QTY) - readOr0(point.row?.['blocked'], QTY)) - came;
  let undone = 0n;
  for (const hold of [...holds].reverse()) {
    if (lack <= 0n) break;
    if (hold.state !== 'held' || !same(hold.row['stock_point_id'], point.row?.['id'])) continue;
    lack -= hold.qty;
    undone += hold.qty;
    const first = isPiece(hold) ? holds.find((one) => same(one.row['id'], hold.row['part_of_id'])) : undefined;
    if (first !== undefined) {
      hold.state = 'released';
      // A first row whose own part is still here keeps it as a piece would: what is missing joins it.
      if (first.state === 'held') {
        lack -= first.qty;
        undone += first.qty;
        first.got -= first.qty;
      }
      first.qty += hold.qty;
    }
    const back = first ?? hold;
    back.got -= hold.qty;
    back.state = 'waiting';
  }
  if (undone > 0n) book.promiseLoose(point, -undone);
}
