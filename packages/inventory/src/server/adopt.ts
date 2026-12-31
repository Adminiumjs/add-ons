/**
 * A STOCK ITEM MADE FROM A ROW OF ANOTHER TABLE.
 *
 * "Make stock items from this table": each row that is linked to nothing yet
 * gets an item of its own name, and the link to it. A row already linked is
 * left alone. No code is made up and none is matched: all that is handed over
 * is the row, what it is called and, where an app knows it, its number, its
 * unit, how it is kept, and whose it is.
 *
 * GOODS OF SOMEBODY ELSE (`source` "theirs") name their owner by the app's own
 * row for them (`owner`), which the app has handed over before (the action
 * `owner` of the ledger `floor`). Their number for the item goes into a field
 * of its own: two owners may both have an article 100.
 */

import { type Book, inputRow, inputText, same, type Value, yes } from './book.ts';
import { QTY, text, whole } from './decimal.ts';

const SOURCES = ['bought', 'made', 'theirs'];
const NUMBERS = ['no', 'out', 'in_out'];

export function adopt(book: Book): void {
  for (const line of book.input.lines) {
    const what = inputRow(line, 'what');
    if (what === null) throw new Error('a row to adopt was not named');
    if (book.read('links').some((link) => same(link['source_table'], what.table) && same(link['source_row'], what.row))) continue;
    const code = inputText(line, 'unit');
    const unit = (code === null ? undefined : book.read('units').find((row) => String(row['code']).toLowerCase() === code.toLowerCase())) ?? book.read('unit')[0];
    if (unit === undefined) {
      // No default unit has been chosen in the settings: an item cannot be made without one.
      book.refuse(line.line, 'not-allowed');
      continue;
    }
    const more: Record<string, Value> = {};
    const sku = inputText(line, 'sku');
    if (sku !== null) more['sku'] = sku.slice(0, 40);
    const source = inputText(line, 'source');
    if (source !== null) {
      if (!SOURCES.includes(source)) throw new Error(`an item does not come from "${source}"`);
      more['source'] = source;
    }
    const numbers = inputText(line, 'asks_number');
    if (numbers !== null) {
      if (!NUMBERS.includes(numbers)) throw new Error(`an item does not ask for numbers "${numbers}"`);
      more['asks_number'] = numbers;
    }
    if (yes(line.inputs['tracks_batches'])) more['tracks_batches'] = true;
    if (source === 'theirs') {
      const who = inputRow(line, 'owner');
      const owner = who === null ? undefined : book.read('owners').find((row) => same(row['source_table'], who.table) && same(row['source_row'], who.row));
      if (owner !== undefined) more['owner_id'] = owner['id'] ?? null;
      else book.note(line.line, 'to-check', inputText(line, 'name') ?? undefined);
      const number = inputText(line, 'owner_number');
      if (number !== null) more['owner_number'] = number.slice(0, 60);
    }
    const label = `i:${line.line}`.slice(0, 64);
    book.insert(line.line, 'items', { name: inputText(line, 'name') ?? what.row, unit_id: unit['id'] ?? null, ...more }, label);
    book.insert(line.line, 'links', { source_table: what.table, source_row: what.row, kind: 'item', item_id: { '@row': label }, qty: text(whole(1, QTY), QTY), per: 'unit', action: 'use' });
  }
}
