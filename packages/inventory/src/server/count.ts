/**
 * A COUNT.
 *
 * Typing a count is a snapshot: what the clerk counted, and what the books
 * held at that moment, kept on the count line. Posting the line writes the
 * difference between the two, so a sale made after the count was typed still
 * stands, and one made before it is already in what the books held.
 *
 * Two sheets may be open for the same shelf. What the first one books was
 * missing in the books when the second was counted too, so every open line of
 * that level is told (`told`): the second books only what it says beyond it.
 *
 * `count-item` is a count with no sheet: one item in one place, its batch and
 * its shelf where they are known. Whoever counts hands over what the books
 * said at that moment (`seen`), and only the difference is booked, so a count
 * that arrives late takes back nothing. It may find goods where nobody
 * expected any (`found`): then the books said nothing, and what they hold
 * there by the time it is posted, put away in between, is not booked again.
 */

import { type Book, inputKey, inputText, isTheirs, NO_SPOT, type Point, type Row, same, textOf, yes } from './book.ts';
import { noWorth } from './cost.ts';
import { COST, max, QTY, read, readOr0, text } from './decimal.ts';
import { pointOf } from './place.ts';
import { reverse, stands } from './use.ts';

/** What a piece counted is worth: goods of somebody else nothing, whatever they cost while they were bought. */
const costOf = (item: Row): bigint => (isTheirs(item) ? 0n : readOr0(item['cost_avg'], COST));

const one = (book: Book, name: string, id: unknown): Row | undefined => book.read(name).find((row) => same(row['id'], id));

/** The states of a sheet whose open lines may still be posted. */
const UNDER_WAY = ['open', 'posting'];

/** A count typed (or un-typed) on a line that is still open. */
export function countMark(book: Book): void {
  for (const line of book.input.lines) {
    const counted = one(book, 'line', line.inputs['line']);
    if (counted === undefined) throw new Error('the count line was not read');
    if (counted['status'] !== 'open') {
      book.refuse(line.line, 'not-allowed');
      continue;
    }
    const typed = read(line.inputs['counted'] as unknown, QTY);
    if (typed === null) {
      book.update(line.line, 'count_lines', counted['id'] as never, { counted: null, qty_when_counted: null, counted_at: null, unit_cost: null });
      continue;
    }
    const level = one(book, 'level', counted['level_id']);
    if (level === undefined) throw new Error('the level a count line is of was not read');
    book.update(line.line, 'count_lines', counted['id'] as never, {
      counted: text(typed, QTY),
      qty_when_counted: text(readOr0(level['qty'], QTY), QTY),
      counted_at: book.input.now,
      unit_cost: text(costOf(book.item(counted['item_id'])), COST),
    });
  }
}

/**
 * What was booked onto a level by a count (or taken off again): the books
 * would have said it already when the other sheets were counted. Only a sheet
 * still under way is told: a cancelled one keeps its lines as they were, and
 * takes no change. In the order of their keys, so two sheets posted at the
 * same moment write each other's lines the same way round.
 */
function told(book: Book, line: string, own: Row, qty: bigint): void {
  if (qty === 0n) return;
  const others = book
    .read('others')
    .filter((other) => !same(other['id'], own['id']) && UNDER_WAY.includes(String(one(book, 'sheet', other['count_id'])?.['status'])))
    .sort((a, b) => Number(a['id']) - Number(b['id']));
  for (const other of others) {
    const said = read(other['qty_when_counted'], QTY);
    if (said !== null) book.update(line, 'count_lines', other['id'] as never, { qty_when_counted: text(said + qty, QTY) });
  }
}

/** A counted line posted: the difference between what was counted and what the books held then. */
export function count(book: Book): void {
  const at = book.first();
  const counted = one(book, 'line', book.input.source.row);
  if (counted === undefined) throw new Error('the count line was not read');
  const level = one(book, 'level', counted['level_id']);
  const point = one(book, 'points', counted['stock_point_id']);
  if (level === undefined || point === undefined) throw new Error('the level a count line is of was not read');
  const sheet = one(book, 'sheet', counted['count_id']);
  let difference = (read(counted['counted'], QTY) ?? 0n) - (read(counted['qty_when_counted'], QTY) ?? 0n);
  let check = false;
  // A named batch never goes below nothing, nor does a shelf: one sold from since the count takes only what it still holds.
  const holds = readOr0(level['qty'], QTY);
  if (difference < 0n && !(yes(level['unassigned']) && Number(level['spot_key'] ?? 0) === 0) && holds < -difference) {
    difference = -holds;
    check = true;
  }
  if (difference !== 0n) {
    const item = book.item(counted['item_id']);
    const cost = isTheirs(item) ? 0n : (read(counted['unit_cost'], COST) ?? costOf(item));
    const reason = sheet?.['reason_id'] ?? null;
    const there: Point = { key: `p${String(point['id'])}`, ref: point['id'] as never, row: point, item, place: String(point['place_id']), placeKey: point['place_id'] ?? null };
    const lay = book.levelsOf(there).find((one) => same(one.row?.['id'], level['id']));
    const spot = book.readBy('spots', 'id', level['spot_id'])[0];
    if (difference > 0n && spot !== undefined && !same(spot['place_id'], point['place_id'])) {
      // The pallet was carried to another place since: what there was more on it went along, and is counted there.
      check = true;
    } else if (difference > 0n && lay !== undefined && !stands(book, lay)) {
      // Its shelf is gone since it was counted: what there is more is in the place, and not put away.
      book.move(at, book.level(at, there, level['batch_id'] as never, lay.unassigned, book.stopped(lay)), 'adjusted', difference, { cost, reason });
      told(book, at, counted, difference);
      check = true;
    } else {
      book.moveAt(at, counted['level_id'] ?? null, 'adjusted', difference, cost, { reason });
      told(book, at, counted, difference);
    }
    if (difference > 0n) noWorth(book, at, book.item(counted['item_id']));
  }
  book.update(at, 'stock_points', point['id'] as never, { needs_count: check, last_counted_at: book.input.now });
  if (check) book.note(at, 'to-check');
}

/** A counted line undone: its adjustment given back, and the place to be counted again. */
export function countReverse(book: Book): void {
  reverse(book);
  const counted = one(book, 'line', book.input.source.row);
  const point = counted === undefined ? undefined : one(book, 'points', counted['stock_point_id']);
  if (counted !== undefined) for (const row of book.written('movements')) told(book, book.first(), counted, -readOr0(row['qty'], QTY));
  if (point !== undefined) book.update(book.first(), 'stock_points', point['id'] as never, { needs_count: true });
}

/** Goods counted without a sheet: by an app, or found on a shelf beside what the sheet lists. */
export function countItem(book: Book): void {
  for (const line of book.input.lines) {
    const item = book.item(line.inputs['item']);
    const told = textOf(item['name']) === null ? {} : { item: textOf(item['name']) as string };
    const point = pointOf(book, line, item, null);
    if (point === null) {
      book.refuse(line.line, 'not-allowed', told);
      continue;
    }
    const shelf = book.spot(line, 'spot', point.place);
    if (shelf === 'wrong') {
      book.refuse(line.line, 'not-allowed', told);
      continue;
    }
    let difference = (read(line.inputs['counted'] as unknown, QTY) ?? 0n) - (read(line.inputs['seen'] as unknown, QTY) ?? 0n);
    const batch = inputKey(line, 'batch');
    const code = yes(item['tracks_batches']) ? inputText(line, 'batch_code') : null;
    const known = code === null ? undefined : book.readBy('batches', 'item_id', item['id']).find((row) => !yes(row['unassigned']) && String(row['code']) === code)?.['id'];
    const named = batch ?? known ?? null;
    let check = false;
    const levels = named === null ? book.levelsOf(point).filter((level) => level.unassigned && level.spot === (shelf?.key ?? NO_SPOT)) : book.batchLevels(point, named as never, shelf?.key ?? NO_SPOT);
    const there = levels.reduce((sum, level) => sum + max(0n, book.left(level, true)), 0n);
    if (yes(line.inputs['found']) && there > 0n) {
      difference = max(0n, difference - there);
      check = true;
    }
    if (difference < 0n && !(named === null && shelf === null)) {
      if (there < -difference) {
        difference = -there;
        check = true;
      }
    }
    if (difference !== 0n) {
      const ref = named ?? (code === null ? null : book.codedBatch(line.line, item, code, { expires: inputText(line, 'expires')?.slice(0, 10) ?? null, received: book.input.today }).ref);
      const level = ref === null ? book.unassignedLevel(line.line, point, shelf) : book.level(line.line, point, ref as never, false, undefined, shelf);
      book.move(line.line, level, 'adjusted', difference, { cost: costOf(item), reason: line.inputs['reason'] as never });
      if (difference > 0n) noWorth(book, line.line, item);
    }
    if (point.row !== null) book.update(line.line, 'stock_points', point.row['id'] as never, check ? { needs_count: true, last_counted_at: book.input.now } : { last_counted_at: book.input.now });
    if (check) book.note(line.line, 'to-check', textOf(item['name']) ?? undefined);
  }
}
