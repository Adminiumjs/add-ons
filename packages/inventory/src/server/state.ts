/**
 * A BATCH STOPPED, AND LET GO AGAIN.
 *
 * Clear, waiting for a check, or blocked. A batch that is not clear is on hand
 * and not available: nothing picks it, and no shop sells it. Each of its
 * levels carries the mark itself, the empty ones too, so goods that come back
 * are stopped as the rest are.
 *
 * With a place named only the goods there are stopped, and the batch stays as
 * it is.
 *
 * Whoever had the item set aside without naming a batch, and is no longer
 * covered, waits again: the youngest first. What was set aside from this very
 * batch stays, and its stock point says it is not covered. Let go, the goods
 * go to whoever waits, oldest first. There is no undoing: going back is an
 * act of its own.
 */

import { type Book, inputKey, inputText, type Point, same, textOf, yes } from './book.ts';
import { holdsOf, keep, serveAt } from './aside.ts';
import { max } from './decimal.ts';

export const STATES = ['clear', 'waiting', 'blocked'];
/** The most levels one call marks: an answer holds 500 rows, and the holds it moves want room. */
const MOST = 400;
const NOTE_LENGTH = 200;

export function batchState(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const batch = book.readBy('batch', 'id', line.inputs['batch'])[0];
    if (batch === undefined) throw new Error('the batch of a state was not read');
    const state = inputText(line, 'state') ?? '';
    if (!STATES.includes(state)) throw new Error(`a batch has no state "${state}"`);
    const item = book.item(batch['item_id']);
    const name = textOf(item['name']);
    // The batch nobody has named is no batch: there is nothing to look for on the shelf.
    if (yes(batch['unassigned'])) {
      book.refuse(line.line, 'needs-batch', name === null ? {} : { item: name });
      continue;
    }
    const place = inputKey(line, 'place');
    const rows = book.readBy('levels', 'batch_id', batch['id']).filter((row) => place === null || same(row['place_id'], place));
    if (rows.length > MOST) {
      book.refuse(line.line, 'over-limit', name === null ? {} : { item: name });
      continue;
    }
    if (place === null) {
      const note = inputText(line, 'note')?.slice(0, NOTE_LENGTH) ?? null;
      if (state !== (textOf(batch['state']) ?? 'clear') || note !== textOf(batch['state_note'])) book.update(line.line, 'batches', batch['id'] as never, { state, state_note: note, state_at: book.input.now });
    }
    const came = new Map<string, { point: Point; qty: bigint; own: bigint }>();
    for (const row of rows) {
      const point = book.pointRead(item, row['place_id']);
      const level = point === null ? null : book.levelOfRow(point, row);
      if (point === null || level === null || book.stopped(level) === (state !== 'clear')) continue;
      book.stop(line.line, level, state !== 'clear');
      const there = max(0n, book.left(level, true));
      const own = there - max(0n, book.left(level));
      if (there <= 0n) continue;
      // The batch may lie on many shelves of one place: they count together.
      const sum = came.get(point.key) ?? { point, qty: 0n, own: 0n };
      const sign = state === 'clear' ? 1n : -1n;
      came.set(point.key, { point, qty: sum.qty + sign * there, own: sum.own + sign * own });
    }
    for (const { point, qty, own } of came.values()) serveAt(book, line.line, item, point, holds, qty, own);
  }
  keep(book, book.first(), holds);
}
