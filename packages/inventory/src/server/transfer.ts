/**
 * STOCK MOVED FROM ONE PLACE TO ANOTHER.
 *
 * A move is two movements of the same batch, out of one place and into the
 * other, the second naming the first. The item's total does not change and
 * neither does what it costs. Stock past its date may be moved. Staff are
 * refused only for stock set aside for somebody: otherwise what the books do not hold goes out of, and into, the batch
 * nobody has named, and the place it left is marked to be counted.
 */

import type { PostingLine } from '@adminium/add-on-contracts';

import { type Book, inputKey, type Point, type Row, same, textOf } from './book.ts';
import { pick } from './batches.ts';
import { max, min, QTY, read, shown } from './decimal.ts';

/** Moves an amount of an item between two of its stock points, batch by batch. */
export function movePair(book: Book, line: string, from: Point, to: Point, amount: bigint, options: { batch?: unknown } = {}): void {
  const today = book.input.today;
  const picked = pick(book, from, amount, today, { batch: options.batch ?? null, anyDate: true });
  let n = book.rows.length;
  const pair = (out: Parameters<Book['move']>[1], into: Parameters<Book['move']>[1], part: bigint): void => {
    n += 1;
    const label = `o${String(n)}:${line}`.slice(0, 64);
    book.move(line, out, 'moved_out', -part, { label });
    book.move(line, into, 'moved_in', part, { pair: { '@row': label } });
  };
  for (const take of picked.takes) {
    const stopped = book.stopped(take.level);
    const into = take.level.unassigned ? book.unassignedLevel(line, to) : book.level(line, to, take.level.row?.['batch_id'] ?? take.level.batch, false, stopped);
    // Stopped goods stay stopped wherever they are carried.
    if (stopped) book.stop(line, into, true);
    pair(take.level, into, take.amount);
  }
  if (picked.shortfall > 0n) {
    pair(book.unassignedLevel(line, from), book.unassignedLevel(line, to), picked.shortfall);
    book.needsCount(line, from);
    book.note(line, 'short', textOf(from.item['name']) ?? undefined);
  }
}

/** The `transfer` action: one line, one item, from a place to another. */
export function transfer(book: Book, line: PostingLine): void {
  const quantity = read(line.inputs['quantity'] as unknown, QTY) ?? 0n;
  if (quantity <= 0n) return;
  const from = inputKey(line, 'from');
  const to = inputKey(line, 'to');
  if (from === null || to === null) throw new Error('a transfer names two places');
  if (same(from, to)) {
    book.refuse(line.line, 'not-allowed');
    return;
  }
  const item: Row = book.item(line.inputs['item']);
  const out = book.point(line.line, item, from);
  const into = book.point(line.line, item, to);
  if (out === null || into === null) throw new Error('a place of a transfer was not read');
  // What is set aside for somebody stays where it is: its box is not this move's to take.
  const open = book.beyondAside(out);
  const batch = inputKey(line, 'batch');
  const named = batch === null ? null : book.levelRead(out, batch);
  // A stopped batch may be carried away, all but what is set aside from it by name.
  const left = named !== null && book.stopped(named) ? max(0n, book.left(named)) : named === null || open === null ? open : min(open, max(0n, book.left(named)));
  if (left !== null && quantity > left) {
    const name = textOf(item['name']);
    book.refuse(line.line, 'out-of-stock', { left: shown(left, Number(item['decimals'] ?? 0)), ...(name === null ? {} : { item: name }) });
    return;
  }
  // Moved with no batch named, stopped goods stay: whoever means them says so, or they would be written as missing.
  if (batch === null) {
    const levels = book.levelsOf(out);
    const able = levels.reduce((sum, level) => sum + max(0n, book.pickable(level)), 0n);
    if (quantity > able && levels.some((level) => book.stopped(level) && book.left(level) > 0n)) {
      const name = textOf(item['name']);
      book.refuse(line.line, 'blocked', { left: shown(able, Number(item['decimals'] ?? 0)), ...(name === null ? {} : { item: name }) });
      return;
    }
  }
  movePair(book, line.line, out, into, quantity, { batch });
}
