/**
 * THE FLOOR: PALLETS, NUMBERS, AND WHOSE GOODS THEY ARE.
 *
 * The second ledger. It writes no quantity: how much there is, and on which
 * shelf, is the stock ledger's. A pallet moved is one row here; its goods lie
 * on the pallet and go with it. Both ledgers may write in one save.
 *
 * A PALLET lies on a fixed shelf or on none, never on another pallet. It takes
 * over the shelf's walking number and its "take from here first", so its goods
 * are picked in the shelf's turn.
 *
 * A NUMBER is one piece: here, or gone, with the paper it came and left by.
 * Its shelf is not kept. As on a movement, an app's row is named only where
 * the app says so (`paper`).
 *
 * AN OWNER is a row of an app (a client whose goods lie here) under the name
 * the app gives. A new name is posted again, and every item reads it.
 */

import { type Book, inputKey, inputRow, inputText, type Row, same, textOf, type Value, yes } from './book.ts';

const KINDS = ['pallet', 'box'];
const inUse = (row: Row): boolean => String(row['state'] ?? 'in_use') === 'in_use';

/** What a pallet takes over from the shelf it is put on; nothing of it while it stands on none. */
const taken = (shelf: Row | null): Record<string, Value> => ({ lies_in_id: shelf?.['id'] ?? null, area: shelf?.['area'] ?? null, walk: shelf?.['walk'] ?? null, first: shelf === null ? false : yes(shelf['first']) });

/** The fixed shelf a line puts a pallet on: none named, or `'wrong'` when nothing can lie on it. */
function shelfOf(book: Book, key: unknown, place: unknown): Row | null | 'wrong' {
  if (key === null) return null;
  const row = book.readBy('shelf', 'id', key)[0];
  if (row === undefined) throw new Error('the shelf a pallet is put on was not read');
  return String(row['kind']) === 'fixed' && inUse(row) && (place === null || same(row['place_id'], place)) ? row : 'wrong';
}

export function newPallet(book: Book): void {
  for (const line of book.input.lines) {
    const code = (inputText(line, 'code') ?? '').trim().slice(0, 40);
    const kind = inputText(line, 'kind') ?? 'pallet';
    if (code === '') throw new Error('a pallet with no number');
    if (!KINDS.includes(kind)) throw new Error(`"${kind}" is no kind of pallet`);
    const place = book.readBy('places', 'id', line.inputs['place'])[0];
    if (place === undefined) throw new Error('the place of a pallet was not read');
    const shelf = shelfOf(book, inputKey(line, 'lies_in'), place['id']);
    if (shelf === 'wrong') {
      book.refuse(line.line, 'not-allowed', { item: code });
      continue;
    }
    const known = book.read('there').find((row) => same(row['place_id'], place['id']) && String(row['code']) === code);
    if (known !== undefined) {
      // A pallet that was gone and stands here again keeps its row, and its history.
      if (inUse(known) || String(known['kind']) === 'fixed') book.refuse(line.line, 'number-known', { item: code });
      else book.update(line.line, 'spots', known['id'] as never, { ...taken(shelf), state: 'in_use' });
      continue;
    }
    book.insert(line.line, 'spots', { place_id: place['id'] ?? null, code, kind, ...taken(shelf) });
  }
}

export function movePallet(book: Book): void {
  for (const line of book.input.lines) {
    const pallet = book.readBy('pallet', 'id', line.inputs['pallet'])[0];
    if (pallet === undefined) throw new Error('the pallet of a move was not read');
    const told = { item: textOf(pallet['code']) ?? '' };
    const asked = inputKey(line, 'place');
    // The place it goes to is named by the move: a shelf of another one is not reached by its own name alone.
    const shelf = shelfOf(book, inputKey(line, 'to'), asked ?? pallet['place_id']);
    if (shelf === 'wrong' || String(pallet['kind']) === 'fixed') {
      book.refuse(line.line, 'not-allowed', told);
      continue;
    }
    if (yes(line.inputs['gone'])) {
      // A pallet with goods on it is not gone: they would lie nowhere.
      if (book.read('goods').some((row) => same(row['spot_id'], pallet['id']))) book.refuse(line.line, 'not-allowed', told);
      else book.update(line.line, 'spots', pallet['id'] as never, { ...taken(null), state: 'gone' });
      continue;
    }
    const place = asked ?? pallet['place_id'] ?? null;
    if (!same(place, pallet['place_id']) && book.read('there').some((row) => same(row['place_id'], place) && String(row['code']) === String(pallet['code']))) {
      book.refuse(line.line, 'number-known', told);
      continue;
    }
    const set: Record<string, Value> = { ...taken(shelf), ...(same(place, pallet['place_id']) ? {} : { place_id: place }), ...(inUse(pallet) ? {} : { state: 'in_use' }) };
    book.update(line.line, 'spots', pallet['id'] as never, set);
  }
}

const numberOf = (line: Parameters<typeof inputText>[0]): string => (inputText(line, 'number') ?? '').trim().slice(0, 60);
const NO_PAPER = { by_app: null, source_table: null, source_row: null };

/** The columns that say by which paper a piece came, or left. */
function paperAs(way: 'in' | 'out', paper: { by_app: Value; source_table: Value; source_row: Value }): Record<string, Value> {
  return { [`${way}_app`]: paper.by_app, [`${way}_table`]: paper.source_table, [`${way}_row`]: paper.source_row };
}

/** The number a line names, as it is kept: one a row, whatever the case of its letters is the page's to settle. */
const serial = (book: Book, line: Parameters<typeof inputText>[0]): Row | undefined => book.read('known').find((row) => same(row['item_id'], line.inputs['item']) && String(row['number']) === numberOf(line));

export function numberIn(book: Book): void {
  for (const line of book.input.lines) {
    const item = book.item(line.inputs['item']);
    const number = numberOf(line);
    if (number === '') throw new Error('a number with nothing in it');
    const known = serial(book, line);
    const came = { state: 'here', came_at: book.input.now, ...paperAs('in', book.paper(line.line)) };
    const batch = inputText(line, 'batch_code');
    if (known === undefined) {
      book.insert(line.line, 'serials', { item_id: item['id'] ?? null, number, batch_code: batch, ...came });
    } else if (known['state'] === 'here') {
      book.refuse(line.line, 'number-known', { item: number });
    } else {
      // Gone, and here again: a piece brought back.
      book.update(line.line, 'serials', known['id'] as never, { ...came, ...(batch === null ? {} : { batch_code: batch }), left_at: null, ...paperAs('out', NO_PAPER) });
    }
  }
}

export function numberOut(book: Book): void {
  for (const line of book.input.lines) {
    const item = book.item(line.inputs['item']);
    const number = numberOf(line);
    if (number === '') throw new Error('a number with nothing in it');
    const known = serial(book, line);
    const left = { left_at: book.input.now, ...paperAs('out', book.paper(line.line)) };
    if (known !== undefined && known['state'] === 'here') {
      book.update(line.line, 'serials', known['id'] as never, { state: 'gone', ...left });
      continue;
    }
    // It never came in, or left before. Inventory's own page asks again; work an app has done is done.
    if (yes(line.inputs['strict'])) {
      book.refuse(line.line, 'number-unknown', { item: number });
      continue;
    }
    book.note(line.line, 'number-unknown', number);
    if (known === undefined) book.insert(line.line, 'serials', { item_id: item['id'] ?? null, number, batch_code: inputText(line, 'batch_code'), state: 'never_in', ...left });
    else book.update(line.line, 'serials', known['id'] as never, { state: known['state'] === 'gone' ? 'gone' : 'never_in', ...left });
  }
}

/** Booked in by mistake: the number was not here. */
export function numberInReverse(book: Book): void {
  for (const line of book.input.lines) {
    const known = serial(book, line);
    if (known !== undefined && known['state'] === 'here') book.update(line.line, 'serials', known['id'] as never, { state: 'undone', left_at: null });
  }
}

/** Given back: the piece is here again; one nobody had booked in is no piece of ours. */
export function numberOutReverse(book: Book): void {
  for (const line of book.input.lines) {
    const known = serial(book, line);
    if (known === undefined || !['gone', 'never_in'].includes(String(known['state']))) continue;
    book.update(line.line, 'serials', known['id'] as never, { state: known['state'] === 'gone' ? 'here' : 'undone', left_at: null, ...paperAs('out', NO_PAPER) });
  }
}

export function owner(book: Book): void {
  for (const line of book.input.lines) {
    const who = inputRow(line, 'who');
    if (who === null) throw new Error('an owner with no row');
    const name = (textOf(line.inputs['name']) ?? who.row).trim().slice(0, 120);
    const known = book.read('owners').find((row) => same(row['source_table'], who.table) && same(row['source_row'], who.row));
    if (known === undefined) {
      const cut = who.table.indexOf(':');
      book.insert(line.line, 'owners', { name, by_app: cut > 0 ? who.table.slice(0, cut) : null, source_table: who.table, source_row: who.row });
    } else if (textOf(known['name']) !== name) book.update(line.line, 'owners', known['id'] as never, { name });
  }
}
