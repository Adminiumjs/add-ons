/**
 * STOCK THAT ARRIVED, AND STOCK SENT BACK.
 *
 * A receipt line is one item, a quantity, a cost and, for an item kept by
 * batch, the batch it came in. It puts the quantity on the level of that
 * batch in the place it arrived, moves the item's average cost, takes what
 * arrived off what was on order, and gives it to whoever waits for the item,
 * oldest first, in this same save.
 * Opening stock is the same action with another kind.
 */

import type { PostingLine } from '@adminium/add-on-contracts';

import { holdsOf, keep, serveAt } from './aside.ts';
import { byShelf } from './batches.ts';
import { type Book, inputKey, inputText, isTheirs, type Level, type Point, type Row, same, textOf, type Value, yes } from './book.ts';
import { averageAfter, averageBefore, onHand, setAverage } from './cost.ts';
import { COST, max, min, QTY, read, readOr0 } from './decimal.ts';
import { quantityOf } from './expand.ts';
import { reorderAgain, takeBackIn } from './use.ts';

const OPEN_ORDER = ['sent', 'part_received'];

interface Arrived {
  item: Row;
  qty: bigint;
  cost: bigint;
  guessed: boolean;
}

function arrived(book: Book, line: PostingLine): Arrived {
  const item = book.item(line.inputs['item']);
  const qty = read(line.inputs['quantity'] as unknown, QTY) ?? 0n;
  if (qty <= 0n) throw new Error('a receipt line with nothing on it');
  // Somebody else's goods cost nothing here, whatever a paper says: they are in no value of the stock.
  if (isTheirs(item)) return { item, qty, cost: 0n, guessed: false };
  const guessed = Number(line.inputs['guessed'] ?? 0) === 1;
  return { item, qty, cost: guessed ? readOr0(item['cost_avg'], COST) : readOr0(line.inputs['cost'] as unknown, COST), guessed };
}

/** An order as far as a receipt needs it: its key, how far it has come, and where it is delivered. */
interface OrderFacts {
  id: Value;
  status: string;
  place: Value;
}

/**
 * The order a line is against, while it still has something on order. A
 * receipt reads the order's lines, each of which carries its order's state
 * and place; a line sent back reads the order itself.
 */
function openOrder(book: Book, line: PostingLine): OrderFacts | null {
  const po = line.inputs['po'];
  if (po === null || po === undefined || po === '') return null;
  const whole = book.read('order').find((row) => same(row['id'], po));
  const anyLine = book.read('order_lines').find((row) => same(row['po_id'], po));
  const facts: OrderFacts | null =
    whole !== undefined
      ? { id: whole['id'] ?? null, status: String(whole['status']), place: whole['place_id'] ?? null }
      : anyLine !== undefined
        ? { id: anyLine['po_id'] ?? null, status: String(anyLine['order_status']), place: anyLine['order_place_id'] ?? null }
        : null;
  return facts !== null && OPEN_ORDER.includes(facts.status) ? facts : null;
}

/** The levels a line's batch lies on in a place, as read: what is not put away first. A line sent back names a batch that is there. */
function levelsFor(book: Book, line: PostingLine, item: Row, point: Point): Level[] {
  const shelves = (levels: Level[]): Level[] => levels.sort((a, b) => byShelf(b, a));
  if (!yes(item['tracks_batches'])) return shelves(book.levelsOf(point).filter((level) => level.unassigned));
  const code = inputText(line, 'batch_code');
  const batch = code === null ? undefined : book.read('batches').find((row) => same(row['item_id'], item['id']) && String(row['code']) === code);
  return batch === undefined ? [] : shelves(book.batchLevels(point, batch['id'] as never));
}

/** Goods that come in, by a delivery or because they were made here. */
export interface Incoming {
  item: Row;
  qty: bigint;
  cost: bigint;
  kind: string;
  /** Old stock loaded at the start may be past its date; on anything else such a date is typed wrong. */
  anyDate: boolean;
  /** The state a new batch starts in; one that is there keeps its own, and one that is clear takes in nothing that is not. */
  state: string | null;
}

/**
 * Puts goods onto the level of their batch, and moves the item's average.
 * The batch: the one nobody names for an item not kept by batch; else the
 * code typed, found or made. Nothing when the line was refused.
 */
export function bringIn(book: Book, line: PostingLine, { item, qty, cost, kind, anyDate, state }: Incoming): Level | null {
  const place = inputKey(line, 'place');
  if (place === null) throw new Error('goods that come in with no place');
  const named = textOf(item['name']) === null ? {} : { item: textOf(item['name']) as string };
  // The average this leaves, worked out first: a stock point added for it starts there.
  const average = averageAfter(onHand(book, item), readOr0(item['cost_avg'], COST), qty, cost);
  const here = book.point(line.line, item, place, average);
  if (here === null) throw new Error('the place goods come into was not read');
  const shelf = book.spot(line, 'spot', here.place);
  if (shelf === 'wrong') {
    book.refuse(line.line, 'not-allowed', named);
    return null;
  }
  let level: Level;
  if (!yes(item['tracks_batches'])) {
    // Only a batch can wait for a check.
    if (state !== null && state !== 'clear') {
      book.refuse(line.line, 'needs-batch', named);
      return null;
    }
    level = book.unassignedLevel(line.line, here, shelf);
  } else {
    const code = inputText(line, 'batch_code');
    if (code === null) {
      book.refuse(line.line, 'needs-batch', named);
      return null;
    }
    const expires = inputText(line, 'expires')?.slice(0, 10) ?? null;
    const known = book.read('batches').some((row) => same(row['item_id'], item['id']) && !yes(row['unassigned']) && String(row['code']) === code);
    if (!known && !anyDate && expires !== null && expires < book.input.today) {
      book.refuse(line.line, 'expired', named);
      return null;
    }
    const batch = book.codedBatch(line.line, item, code, { expires, received: book.input.today, state: state === 'clear' ? null : state });
    const now = batch.row === null ? batch.state : textOf(batch.row['state']);
    const off = now !== null && now !== 'clear';
    const lies = book.batchLevels(here, batch.ref);
    // Stopped in this place alone, a batch itself reads as good: what lies here already says so, whichever shelf the rest comes to.
    const stopped = lies.length === 0 ? off : lies.some((one) => book.stopped(one));
    // Goods that wait for a check never join goods on sale: they would be sold with them.
    if (state !== null && state !== 'clear' && !stopped) {
      book.refuse(line.line, 'needs-batch', named);
      return null;
    }
    level = book.level(line.line, here, batch.ref, false, stopped, shelf);
    if (level.row === null) level.expires = batch.row === null ? expires : (batch.row['expires_on'] ?? null);
  }
  book.move(line.line, level, kind, qty, { cost });
  setAverage(book, line.line, item, average);
  return level;
}

/** A reorder that was paused starts again once stock is back above its level. */
export function resumeReorder(book: Book, line: string, point: Point, came: bigint): void {
  if (point.row !== null && yes(point.row['reorder_paused']) && point.row['reorder_level'] !== null && readOr0(point.row['available'], QTY) + came > readOr0(point.row['reorder_level'], QTY)) {
    book.update(line, 'stock_points', point.row['id'] as never, { reorder_paused: false });
  }
}

export function receive(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const { item, qty, cost, guessed } = arrived(book, line);
    const opening = inputText(line, 'kind') === 'opening';
    const level = bringIn(book, line, { item, qty, cost, kind: opening ? 'opening' : 'received', anyDate: opening, state: null });
    if (level === null) continue;
    const point = level.point;
    if (isTheirs(item) && !yes(line.inputs['theirs'])) book.note(line.line, 'not-ours', textOf(item['name']) ?? undefined);
    if (guessed) book.note(line.line, 'cost-to-check', textOf(item['name']) ?? undefined);

    // What arrived comes off what was on order, and the order moves on.
    const order = openOrder(book, line);
    const lines = book.read('order_lines');
    const orderLine = order === null ? undefined : lines.find((row) => same(row['id'], line.inputs['po_line']));
    if (order !== null && orderLine !== undefined) {
      // The line's own total already counts this receipt: it settled before this was asked.
      const before = readOr0(orderLine['received'], QTY) - qty;
      const take = min(qty, max(0n, readOr0(orderLine['qty'], QTY) - before));
      const ordered = take > 0n ? book.point(line.line, item, order.place) : null;
      if (ordered !== null) book.onOrder(line.line, ordered, -take, 'received');
    }
    const came = book.stopped(level) ? 0n : qty;
    resumeReorder(book, line.line, point, came);
    serveAt(book, line.line, item, point, holds, came);
  }
  keep(book, book.first(), holds);
}

/**
 * Goods that came in, taken back out: what the round wrote is given back, and
 * the average worked back. The order stays as it reads. What the round had
 * set aside for whoever waited is theirs, not the round's to let go: where
 * the shelf no longer covers them, the youngest wait again.
 */
export function receiveReverse(book: Book): void {
  const holds = holdsOf(book, 'open');
  const points = new Map<string, Point>();
  for (const line of book.input.lines) {
    const point = book.pointRead(book.item(line.inputs['item']), line.inputs['place']);
    if (point !== null) points.set(point.key, point);
  }
  const back = takeBackIn(book, [...points.values()]);
  reorderAgain(book);
  for (const line of book.input.lines) {
    if (quantityOf(line) === 0n) continue;
    const { item, qty, cost } = arrived(book, line);
    const before = averageBefore(onHand(book, item), readOr0(item['cost_avg'], COST), qty, cost);
    if (before !== null) setAverage(book, line.line, item, before);
  }
  const done = new Set<string>();
  for (const line of book.input.lines) {
    const item = book.item(line.inputs['item']);
    const point = book.pointRead(item, line.inputs['place']);
    // The round's movements are all counted at once: two lines of one item are one look at who waits.
    if (point !== null && done.has(point.key)) continue;
    if (point !== null) done.add(point.key);
    serveAt(book, line.line, item, point, holds, point === null ? 0n : (back.get(point.key) ?? 0n));
  }
  keep(book, book.first(), holds);
}

/** A whole receipt line sent back to its supplier: out of its batch, the average worked back, expected again, and whoever it was set aside for waits. */
export function sendBack(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const { item, qty, cost } = arrived(book, line);
    const place = inputKey(line, 'place');
    if (place === null) throw new Error('a line sent back with no place');
    const point = book.point(line.line, item, place);
    if (point === null) throw new Error('the place a line is sent back from was not read');
    const levels = levelsFor(book, line, item, point);
    if (levels[0] === undefined) throw new Error('the batch a line is sent back from was not read');
    // From the shelves it lies on; more than all of them hold is asked of the first, and refused there as ever.
    let rest = qty;
    const parts = levels.map((level) => {
      const part = min(rest, max(0n, book.left(level, true)));
      rest -= part;
      return { level, part };
    });
    parts[0]!.part += rest;
    for (const { level, part } of parts) if (part > 0n) book.move(line.line, level, 'sent_back', -part, { cost });
    const before = averageBefore(onHand(book, item), readOr0(item['cost_avg'], COST), qty, cost);
    if (before !== null) setAverage(book, line.line, item, before);
    const order = openOrder(book, line);
    const ordered = order === null ? null : book.point(line.line, item, order.place);
    if (ordered !== null) book.onOrder(line.line, ordered, qty, 'sent_back');
    serveAt(book, line.line, item, point, holds, book.stopped(levels[0]) ? 0n : -qty);
  }
  keep(book, book.first(), holds);
}
