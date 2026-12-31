/**
 * THIS BATCH, FOR THAT JOB.
 *
 * A worker at a bench takes a part of what a job needs, with the batch in
 * hand; a picker takes one order's goods from the batch the list names. What
 * the job had set aside goes down with it and the rest stays set aside, so a
 * job is fitted in as many steps as it takes. More than was set aside, or
 * with nothing set aside at all, is taken from what is left; more than is
 * left beside what others wait for goes through, and a person is told: the
 * piece is in the hand already.
 *
 * An item kept by batch needs the batch: which one it was is what this action
 * is for.
 *
 * TAKEN TO THE LAST PIECE, A HOLD STAYS OPEN with nothing left in it until
 * its job is done: undone, the goods go back into it. What a job took over
 * and above what it wanted is counted with it, so that undone, that much goes
 * to nobody's box.
 */

import type { PostingLine } from '@adminium/add-on-contracts';

import { type Book, inputKey, inputText, type Level, type Point, type Row, same, textOf, yes } from './book.ts';
import { type Hold, holdsOf, keep, MISSING, OPEN, serve } from './aside.ts';
import { max, min, QTY, readOr0 } from './decimal.ts';
import { quantityOf } from './expand.ts';
import { pointOf } from './place.ts';
import { addOwn, nothing, OUT_KINDS, type Own, reverseMoves, shelfFor, take } from './use.ts';

/** The open holds of the job a line names, for its item: those of this batch (`levels`: wherever it lies), then the loose, then the rest; goods that are here before those that are not. */
function holdsFor(holds: readonly Hold[], item: Row, levels: readonly Level[]): Hold[] {
  const rank = (hold: Hold): number => (MISSING.includes(hold.state) ? 3 : levels.some((level) => same(hold.row['level_id'], level.row?.['id'])) ? 0 : hold.row['level_id'] === null || hold.row['level_id'] === undefined ? 1 : 2);
  return holds.filter((hold) => OPEN.includes(hold.state) && same(hold.row['item_id'], item['id'])).sort((a, b) => rank(a) - rank(b) || a.id - b.id);
}

/** Takes an amount out of a job's holds; says what of it was set aside at this very stock point. */
function spend(book: Book, holds: readonly Hold[], amount: bigint, point: Point | null): Own {
  let left = amount;
  const here = nothing();
  for (const hold of holds) {
    const part = min(left, hold.qty);
    if (part <= 0n) continue;
    left -= part;
    hold.qty -= part;
    hold.taken += part;
    if (MISSING.includes(hold.state)) {
      // The goods never were set aside, and the job has them all the same: that much is waited for no longer.
      hold.got += part;
      if (hold.qty === 0n) {
        hold.state = 'held';
        hold.poLine = null;
        hold.expected = null;
      }
    } else if (point !== null && same(hold.row['stock_point_id'], point.row?.['id'])) addOwn(book, here, point, hold.row['level_id'], part);
  }
  const first = holds.find(isFirst);
  if (first !== undefined) first.taken += left;
  return here;
}

const isFirst = (hold: Hold): boolean => hold.row['part_of_id'] === null || hold.row['part_of_id'] === undefined;

/** How much more than it wanted a job has taken. */
function over(holds: readonly Hold[]): bigint {
  if (holds.some((hold) => isFirst(hold) && textOf(hold.row['wanted']) === null)) return 0n;
  const has = holds.reduce((sum, hold) => sum + hold.qty + hold.taken, 0n);
  return max(0n, has - holds.filter(isFirst).reduce((sum, hold) => sum + readOr0(hold.row['wanted'], QTY), 0n));
}

export function takeFor(book: Book): void {
  const holds = holdsOf(book, 'hold', 'hold_before');
  for (const line of book.input.lines) {
    const amount = quantityOf(line);
    if (amount === 0n) continue;
    const item = book.item(line.inputs['item']);
    const batch = inputKey(line, 'batch');
    if (batch === null && yes(item['tracks_batches'])) {
      book.refuse(line.line, 'needs-batch', textOf(item['name']) === null ? {} : { item: textOf(item['name']) as string });
      continue;
    }
    const point = pointOf(book, line, item, null);
    const own = spend(book, holdsFor(holds, item, point === null || batch === null ? [] : book.batchLevels(point, batch)), amount, point);
    const kind = inputText(line, 'kind');
    take(
      book,
      line,
      { item, amount, action: 'use', place: null, to: null },
      { kind: kind !== null && OUT_KINDS.includes(kind) ? kind : 'consumed', batch, strict: yes(line.inputs['strict']), byItem: true, shelf: shelfFor(book, line, 'spot'), theirs: yes(line.inputs['theirs']), reason: line.inputs['reason'] ?? null, note: line.inputs['note'] ?? null },
      { promise: false, own },
    );
  }
  // Refused, nothing is written: the holds stand as they were.
  if (book.refusals.length === 0) keep(book, book.first(), holds);
}

/** Taken by mistake: the goods are back on their level, and back in the job's hold while the job is still open. */
export function takeReverse(book: Book): void {
  reverseMoves(book);
  const holds = holdsOf(book, 'hold', 'hold_before');
  for (const line of book.input.lines) giveBackTo(book, line, holds);
  keep(book, book.first(), holds);
}

function giveBackTo(book: Book, line: PostingLine, holds: readonly Hold[]): void {
  let left = quantityOf(line);
  const item = book.item(line.inputs['item']);
  const point = pointOf(book, line, item, null);
  if (point === null) return;
  // Back on the shelf before anybody is asked, as the movements will have it.
  for (const row of book.written('movements')) {
    const level = book.levelsOf(point).find((one) => same(one.row?.['id'], row['level_id']));
    if (level === undefined) continue;
    const qty = readOr0(row['qty'], QTY);
    book.take(level, qty);
    if (!book.stopped(level)) book.promise(point, qty);
  }
  const batch = inputKey(line, 'batch');
  const own = holdsFor(holds, item, batch === null ? [] : book.batchLevels(point, batch));
  // What it took beyond what it wanted goes back to everybody first.
  let beyond = min(left, over(own));
  left -= beyond;
  for (const hold of own.filter(isFirst)) {
    const part = min(beyond, hold.taken);
    beyond -= part;
    hold.taken -= part;
  }
  for (const hold of own) {
    const part = min(left, hold.taken);
    if (part <= 0n) continue;
    left -= part;
    hold.taken -= part;
    hold.qty += part;
    if (MISSING.includes(hold.state)) {
      hold.got -= part;
      serve(book, line.line, point, [hold], part);
    } else if (same(hold.row['stock_point_id'], point.row?.['id'])) book.promise(point, part);
  }
}
