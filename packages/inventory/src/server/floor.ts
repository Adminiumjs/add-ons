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
import { QTY, readOr0 } from './decimal.ts';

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

/**
 * Whether a pallet's move to another place brings along exactly what lies on
 * it: a line for each batch, all of it, from the place it leaves. A line may
 * leave the batch out where only one of its item lies there. Read once every
 * line of the save is written, and before the stock ledger moves one.
 */
function bringsAll(book: Book, pallet: Row, to: Value): boolean {
  const left = new Map<string, bigint>();
  const goods = book.read('goods');
  const batchOf = (row: Row): unknown => {
    const lies = goods.filter((one) => same(one['item_id'], row['item_id']));
    return row['batch_id'] ?? (lies.length === 1 ? lies[0]?.['batch_id'] : null);
  };
  const add = (row: Row, qty: bigint): void => {
    const key = `${String(row['item_id'])}:${String(batchOf(row))}`;
    left.set(key, (left.get(key) ?? 0n) + qty);
  };
  for (const row of goods) add(row, readOr0(row['qty'], QTY));
  for (const row of book.read('brings')) {
    if (!same(row['place_id'], pallet['place_id']) || !same(row['to_place_id'], to) || !same(row['from_spot_id'], pallet['id']) || !same(row['to_spot_id'], pallet['id'])) return false;
    add(row, -readOr0(row['qty'], QTY));
  }
  return [...left.values()].every((qty) => qty === 0n);
}

/** A fixed shelf stays where it is. It is only taken out of use, when nothing lies or stands on it, and used again. */
function keepShelf(book: Book, line: string, shelf: Row, gone: boolean, moved: boolean): void {
  const holds = book.read('goods').length > 0 || book.read('stands').length > 0;
  if (moved || (gone ? holds || !inUse(shelf) : inUse(shelf))) book.refuse(line, 'not-allowed', { item: textOf(shelf['code']) ?? '' });
  else book.update(line, 'spots', shelf['id'] as never, { state: gone ? 'gone' : 'in_use' });
}

export function movePallet(book: Book): void {
  for (const line of book.input.lines) {
    const pallet = book.readBy('pallet', 'id', line.inputs['pallet'])[0];
    if (pallet === undefined) throw new Error('the pallet of a move was not read');
    const told = { item: textOf(pallet['code']) ?? '' };
    const asked = inputKey(line, 'place');
    const gone = yes(line.inputs['gone']);
    const place = asked ?? pallet['place_id'] ?? null;
    const stays = same(place, pallet['place_id']);
    if (String(pallet['kind']) === 'fixed') {
      keepShelf(book, line.line, pallet, gone, !stays || inputKey(line, 'to') !== null);
      continue;
    }
    // The place it goes to is named by the move: a shelf of another one is not reached by its own name alone. And whoever says where it stood is right about it.
    const shelf = shelfOf(book, inputKey(line, 'to'), place);
    const from = inputKey(line, 'from');
    if (shelf === 'wrong' || (from !== null && !same(from, pallet['place_id']))) {
      book.refuse(line.line, 'not-allowed', told);
      continue;
    }
    if (gone) {
      // A pallet with goods on it is not gone: they would lie nowhere.
      if (book.read('goods').length > 0) book.refuse(line.line, 'not-allowed', told);
      else book.update(line.line, 'spots', pallet['id'] as never, { ...taken(null), state: 'gone' });
      continue;
    }
    if (!stays && book.read('there').some((row) => same(row['place_id'], place) && String(row['code']) === String(pallet['code']))) {
      book.refuse(line.line, 'number-known', told);
      continue;
    }
    // To another place it goes with all that lies on it, or not at all.
    if (!stays && !bringsAll(book, pallet, place)) {
      book.refuse(line.line, 'not-allowed', told);
      continue;
    }
    const set: Record<string, Value> = { ...taken(shelf), ...(stays ? {} : { place_id: place }), ...(inUse(pallet) ? {} : { state: 'in_use' }) };
    book.update(line.line, 'spots', pallet['id'] as never, set);
  }
}

/**
 * The number a line names. It is handed over as it is kept, in capitals and
 * with no spaces or dashes: the row of a number was looked up by what was
 * handed over, so another spelling would be another piece.
 */
const numberOf = (line: Parameters<typeof inputText>[0]): string => (inputText(line, 'number') ?? '').trim().slice(0, 60);
const spelt = (number: string): boolean => number === number.toUpperCase().replace(/[\s-]+/g, '');
/** What a number can have been before it last came (`was_state`): anything but here. */
const BEFORE = ['gone', 'never_in', 'undone'];
const stateOf = (value: unknown): string => String((typeof value === 'object' && value !== null ? (value as Row)['state'] : value) ?? '');
/**
 * Which row a piece came or left by, for the undo alone. The paper is named to
 * the stockroom only where an app says so; which row it was has to be known
 * all the same, or undoing one row would undo what another one did. No role
 * may read it.
 */
const markOf = (book: Book): string => `${book.input.source.table}#${book.input.source.row}`.slice(0, 200);
/** The rows a piece came by, the last one first: one undone from the middle takes nothing back, and the ones before it are not forgotten. */
const cameBy = (row: Row | undefined): string[] => String(row?.['in_mark'] ?? '').split('|').filter((one) => one !== '');
const marks = (all: readonly string[]): Value => (all.length === 0 ? null : all.slice(0, 5).join('|').slice(0, 1000));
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
    if (!spelt(number)) {
      book.refuse(line.line, 'not-allowed', { item: number });
      continue;
    }
    const known = serial(book, line);
    const came = { state: 'here', came_at: book.input.now, in_mark: marks([markOf(book), ...cameBy(known)]), ...paperAs('in', book.paper(line.line)) };
    const batch = inputText(line, 'batch_code');
    if (known === undefined) {
      book.insert(line.line, 'serials', { item_id: item['id'] ?? null, number, batch_code: batch, ...came });
    } else if (known['state'] === 'here') {
      book.refuse(line.line, 'number-known', { item: number });
    } else {
      // Gone, and here again: a piece brought back. When it left last, and by which paper, stays said.
      book.update(line.line, 'serials', known['id'] as never, { ...came, was_state: stateOf(known), ...(batch === null ? {} : { batch_code: batch }) });
    }
  }
}

export function numberOut(book: Book): void {
  for (const line of book.input.lines) {
    const item = book.item(line.inputs['item']);
    const number = numberOf(line);
    if (number === '') throw new Error('a number with nothing in it');
    if (!spelt(number)) {
      book.refuse(line.line, 'not-allowed', { item: number });
      continue;
    }
    const known = serial(book, line);
    const left = { left_at: book.input.now, out_mark: markOf(book), ...paperAs('out', book.paper(line.line)) };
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
    // It has left already: the first leaving stands as it was noted, and only the note says that it was named again.
    else if (known['state'] === 'undone') book.update(line.line, 'serials', known['id'] as never, { state: 'never_in', ...left });
  }
}

/** Booked in by mistake: the number is what it was before, or was never here. One that left and came again since is here by another row, and stays. */
export function numberInReverse(book: Book): void {
  for (const line of book.input.lines) {
    const known = serial(book, line);
    const by = cameBy(known);
    const mine = by.indexOf(markOf(book));
    if (known === undefined || known['state'] !== 'here' || mine < 0) continue;
    const rest = { in_mark: marks(by.filter((_, i) => i !== mine)) };
    if (mine > 0) book.update(line.line, 'serials', known['id'] as never, rest);
    else book.update(line.line, 'serials', known['id'] as never, BEFORE.includes(stateOf(known['was_state'])) ? { ...rest, state: known['was_state'] ?? null, was_state: null } : { ...rest, state: 'undone', left_at: null });
  }
}

/**
 * Given back: the piece is here again; one nobody had booked in is no piece
 * of ours. A row that named a piece already gone wrote nothing on it, and
 * takes nothing back: the row it left by says whose leaving is undone.
 */
export function numberOutReverse(book: Book): void {
  for (const line of book.input.lines) {
    const known = serial(book, line);
    if (known === undefined || !['gone', 'never_in'].includes(String(known['state']))) continue;
    if (known['out_mark'] !== markOf(book)) continue;
    book.update(line.line, 'serials', known['id'] as never, { state: known['state'] === 'gone' ? 'here' : 'undone', left_at: null, out_mark: null, ...paperAs('out', NO_PAPER) });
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
