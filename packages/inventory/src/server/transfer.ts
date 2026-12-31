/**
 * STOCK MOVED, FROM ONE PLACE TO ANOTHER OR FROM SHELF TO SHELF.
 *
 * A move is two movements of the same batch, out of one level and into the
 * other, the second naming the first. The item's total does not change and
 * neither does what it costs. Stock past its date may be moved. Staff are
 * refused only for stock set aside for somebody: otherwise what the books do not hold goes out of, and into, the batch
 * nobody has named, and the place it left is marked to be counted.
 *
 * WITHIN ONE PLACE goods go from one shelf to another. No shelf named there
 * means what is not put away yet. What is set aside at the place without
 * naming a batch stays covered wherever in it the goods lie, so it holds
 * nothing up; what is set aside by its batch stays on its shelf, for its hold
 * names that level.
 */

import type { PostingLine } from '@adminium/add-on-contracts';

import { type Book, inputKey, type Level, NO_SPOT, type Point, type Row, same, type Spot, textOf, yes } from './book.ts';
import { noWorth } from './cost.ts';
import { pick } from './batches.ts';
import { max, min, QTY, read, shown } from './decimal.ts';

export interface MoveOptions {
  batch?: unknown;
  /** Only what lies on this shelf; `NO_SPOT`: only what is not put away. */
  fromSpot?: string | null;
  toSpot?: Spot | null;
}

/** Moves an amount of an item between two of its stock points (or two shelves of one), batch by batch. */
export function movePair(book: Book, line: string, from: Point, to: Point, amount: bigint, options: MoveOptions = {}): void {
  const today = book.input.today;
  const shelf = options.toSpot ?? null;
  const picked = pick(book, from, amount, today, { batch: options.batch ?? null, anyDate: true, spot: options.fromSpot ?? null, loose: true });
  let n = book.rows.length;
  const pair = (out: Level, into: Level, part: bigint): void => {
    n += 1;
    const label = `o${String(n)}:${line}`.slice(0, 64);
    book.move(line, out, 'moved_out', -part, { label });
    book.move(line, into, 'moved_in', part, { pair: { '@row': label } });
  };
  for (const take of picked.takes) {
    const stopped = book.stopped(take.level);
    const into = take.level.unassigned ? book.unassignedLevel(line, to, shelf) : book.level(line, to, take.level.row?.['batch_id'] ?? take.level.batch, false, stopped, shelf);
    // Stopped goods stay stopped wherever they are carried.
    if (stopped) book.stop(line, into, true);
    pair(take.level, into, take.amount);
  }
  if (picked.shortfall > 0n) {
    pair(book.unassignedLevel(line, from), book.unassignedLevel(line, to, shelf), picked.shortfall);
    book.needsCount(line, from);
    book.note(line, 'short', textOf(from.item['name']) ?? undefined);
  }
}

/** The `transfer` action: one line, one item, from a place to another, or from a shelf to another. */
export function transfer(book: Book, line: PostingLine): void {
  const quantity = read(line.inputs['quantity'] as unknown, QTY) ?? 0n;
  if (quantity <= 0n) return;
  const from = inputKey(line, 'from');
  const to = inputKey(line, 'to');
  if (from === null || to === null) throw new Error('a transfer names two places');
  const item: Row = book.item(line.inputs['item']);
  const name = textOf(item['name']);
  const told = name === null ? {} : { item: name };
  const inside = same(from, to);
  const leaves = book.spot(line, 'from_spot', String(from));
  // A pallet carried to another place takes its goods along. Its own move is written first, in the same save: it stands there already.
  const carried = inputKey(line, 'from_spot') !== null && same(line.inputs['from_spot'], line.inputs['to_spot']);
  const reaches = carried && !inside ? palletOf(book, line, String(to)) : book.spot(line, 'to_spot', String(to));
  const source = carried && !inside ? reaches : leaves;
  if (source === 'wrong' || reaches === 'wrong' || (inside && (source?.key ?? NO_SPOT) === (reaches?.key ?? NO_SPOT))) {
    book.refuse(line.line, 'not-allowed', inside && inputKey(line, 'from_spot') === null && inputKey(line, 'to_spot') === null ? {} : told);
    return;
  }
  const out = book.point(line.line, item, from);
  const into = book.point(line.line, item, to);
  if (out === null || into === null) throw new Error('a place of a transfer was not read');
  const fromSpot = source?.key ?? (inside ? NO_SPOT : null);
  const refuse = (reason: 'out-of-stock' | 'blocked', left: bigint): void => book.refuse(line.line, reason, { left: shown(left, Number(item['decimals'] ?? 0)), ...told });
  // What is set aside for somebody stays where it is: its box is not this move's to take. Shelves of one place are one box.
  const open = inside ? null : book.beyondAside(out);
  const batch = inputKey(line, 'batch');
  const levels = batch === null ? [] : book.batchLevels(out, batch, fromSpot);
  const loose = levels.reduce((sum, level) => sum + max(0n, book.left(level)), 0n);
  // A stopped batch may be carried away, all but what is set aside from it by name.
  const stopped = levels.some((level) => book.stopped(level));
  const left = levels.length === 0 ? open : stopped ? loose : open !== null ? min(open, loose) : levels.some((level) => held(book, level)) ? loose : null;
  if (left !== null && quantity > left) return refuse('out-of-stock', left);
  // Moved with no batch named, stopped goods stay: whoever means them says so, or they would be written as missing.
  const lie = book.levelsOf(out).filter((level) => fromSpot === null || level.spot === fromSpot);
  if (batch === null) {
    const able = lie.reduce((sum, level) => sum + max(0n, book.pickable(level)), 0n);
    if (quantity > able && lie.some((level) => book.stopped(level) && book.left(level) > 0n)) return refuse('blocked', able);
  }
  // From shelf to shelf, Inventory's own page moves what the books hold there and no more: a shelf that holds more is counted, not moved.
  if (inside && yes(line.inputs['strict'])) {
    const there = (batch === null ? lie : levels).reduce((sum, level) => sum + max(0n, batch === null ? book.pickable(level) : book.left(level)), 0n);
    if (quantity > there) return refuse('out-of-stock', there);
  }
  movePair(book, line.line, out, into, quantity, { batch, fromSpot, toSpot: reaches });
  noWorth(book, line.line, item);
}

/** Whether something of a level is set aside by its batch. */
const held = (book: Book, level: Level): boolean => book.left(level, true) !== book.left(level);

/** The pallet a line carries to another place, standing there by now: goods never go without it. */
function palletOf(book: Book, line: PostingLine, to: string): Spot | 'wrong' {
  const found = book.spot(line, 'to_spot', to);
  return found === null || found === 'wrong' || String(found.row['kind']) === 'fixed' ? 'wrong' : found;
}
