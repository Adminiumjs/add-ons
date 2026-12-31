/**
 * GOODS MADE HERE.
 *
 * What a kitchen cooks or a workshop builds goes on the shelf with a batch, a
 * best-before date, what it cost, and, where it has to be looked at first,
 * waiting for a check. It moves the average as a delivery does, once; a cost
 * of nothing is a price, not a gap. A second output with the same code joins
 * its batch and takes that batch's state. Whoever waits for the item is
 * served in this save, oldest first; goods that wait for a check, or are
 * stopped, serve nobody.
 */

import { type Book, inputText, isTheirs, textOf } from './book.ts';
import { holdsOf, keep, serveAt } from './aside.ts';
import { COST, readOr0 } from './decimal.ts';
import { quantityOf } from './expand.ts';
import { bringIn, resumeReorder } from './receive.ts';
import { STATES } from './state.ts';

export function make(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const qty = quantityOf(line);
    if (qty === 0n) continue;
    const item = book.item(line.inputs['item']);
    // What belongs to somebody else is brought by them, never made here.
    if (isTheirs(item)) {
      book.refuse(line.line, 'not-ours', textOf(item['name']) === null ? {} : { item: textOf(item['name']) as string });
      continue;
    }
    const asked = inputText(line, 'state');
    if (asked !== null && !STATES.includes(asked)) throw new Error(`a batch has no state "${asked}"`);
    const level = bringIn(book, line, { item, qty, cost: readOr0(line.inputs['cost'] as unknown, COST), kind: 'made', anyDate: false, state: asked });
    if (level === null) continue;
    const came = book.stopped(level) ? 0n : qty;
    resumeReorder(book, line.line, level.point, came);
    serveAt(book, line.line, item, level.point, holds, came);
  }
  keep(book, book.first(), holds);
}
