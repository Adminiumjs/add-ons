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
 *
 * Goods an app's own row brings in say so on their movement: whoever then
 * books the same goods by hand is asked first, or they would be there twice.
 */

import { type Book, inputText } from './book.ts';
import { holdsOf, keep, serveAt } from './aside.ts';
import { COST, readOr0 } from './decimal.ts';
import { quantityOf } from './expand.ts';
import { bringIn, resumeReorder } from './receive.ts';
import { STATES } from './state.ts';

/** How Inventory's own tables are named to it. */
const OWN = 'inventory:';

export function make(book: Book): void {
  const holds = holdsOf(book, 'open');
  const fromApp = !book.input.source.table.startsWith(OWN);
  for (const line of book.input.lines) {
    const qty = quantityOf(line);
    if (qty === 0n) continue;
    const item = book.item(line.inputs['item']);
    const asked = inputText(line, 'state');
    if (asked !== null && !STATES.includes(asked)) throw new Error(`a batch has no state "${asked}"`);
    const level = bringIn(book, line, { item, qty, cost: readOr0(line.inputs['cost'] as unknown, COST), kind: 'made', anyDate: false, state: asked, fromApp });
    if (level === null) continue;
    const came = book.stopped(level) ? 0n : qty;
    resumeReorder(book, line.line, level.point, came);
    serveAt(book, line.line, item, level.point, holds, came);
  }
  keep(book, book.first(), holds);
}
