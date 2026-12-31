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
/**
 * ONE STEP OF A PIECE: it came in, or it left, when and by which row. The
 * steps are kept newest first in one list (`trail`), for the undo alone: a row
 * undone takes out its own step, in whatever order rows are undone, and the
 * newest step left says whether the piece is here. The row is known there also
 * where an app does not name its paper to the stockroom (`named`), so no role
 * may read the list.
 */
interface Step {
  way: 'in' | 'out';
  at: string;
  table: string;
  row: string;
  named: boolean;
}
/** The steps kept, and what the piece was before the oldest of them: said only where older ones are no longer kept. */
interface Trail {
  steps: Step[];
  before: string | null;
}
const TRAIL_MAX = 1000;
/** A moment by its digits alone, and back: this file has no clock of its own, and the list has little room. */
const digits = (at: string): string => at.replace(/\D/g, '');
const moment = (at: string): string => `${at.slice(0, 4)}-${at.slice(4, 6)}-${at.slice(6, 8)}T${at.slice(8, 10)}:${at.slice(10, 12)}:${at.slice(12, 14)}.${at.slice(14, 17)}Z`;

function trailOf(row: Row): Trail {
  const said = textOf(row['trail']);
  if (said === null) return { steps: [], before: textOf(row['state']) };
  const kept = JSON.parse(said) as { steps: [string, string, string, string, number?][]; before?: string };
  return { steps: kept.steps.map(([way, at, table, id, named]) => ({ way: way === '+' ? 'in' : 'out', at: moment(at), table, row: id, named: named === 1 })), before: kept.before ?? null };
}

/** What the steps make of a piece. One that left and never came in was never booked in; with no step at all it was never here. */
function stateOf({ steps, before }: Trail): string {
  if (steps[0] === undefined) return before ?? 'undone';
  if (steps[0].way === 'in') return 'here';
  return steps.some((step) => step.way === 'in') || before === 'here' || before === 'gone' ? 'gone' : 'never_in';
}

/** The list as it is kept: when it grows too long the oldest steps go, and what they made of the piece stays said. */
function kept({ steps, before }: Trail): string {
  const last = steps.at(-1);
  const all = JSON.stringify({ steps: steps.map((step) => [step.way === 'in' ? '+' : '-', digits(step.at), step.table, step.row, ...(step.named ? [1] : [])]), ...(before === null ? {} : { before }) });
  return all.length <= TRAIL_MAX || last === undefined ? all : kept({ steps: steps.slice(0, -1), before: stateOf({ steps: [last], before }) });
}

function stepOf(book: Book, line: string, way: Step['way']): Step {
  const { table, row } = book.input.source;
  return { way, at: book.input.now, table, row: String(row), named: book.paper(line).source_row !== null };
}

/** When a piece came or left, and by which paper, as its page shows it: nothing where no step says it. */
function shownAs(step: Step | undefined, way: Step['way']): Record<string, Value> {
  const cut = step?.table.indexOf(':') ?? -1;
  const app = step === undefined || step.table.startsWith('inventory:') ? null : cut > 0 ? step.table.slice(0, cut) : '-';
  return { [way === 'in' ? 'came_at' : 'left_at']: step?.at ?? null, [`${way}_app`]: app, [`${way}_table`]: step?.named === true ? step.table : null, [`${way}_row`]: step?.named === true ? step.row : null };
}

const cameBy = (steps: readonly Step[]): Step | undefined => steps.find((step) => step.way === 'in');
/** The step a piece left by: named again while it was gone, the first of those leavings stands. */
function leftBy(steps: readonly Step[]): Step | undefined {
  let at = steps.findIndex((step) => step.way === 'out');
  if (at < 0) return undefined;
  while (steps[at + 1]?.way === 'out') at += 1;
  return steps[at];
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
    const step = stepOf(book, line.line, 'in');
    const batch = inputText(line, 'batch_code');
    if (known === undefined) {
      book.insert(line.line, 'serials', { item_id: item['id'] ?? null, number, batch_code: batch, state: 'here', ...shownAs(step, 'in'), trail: kept({ steps: [step], before: null }) });
    } else if (known['state'] === 'here') {
      book.refuse(line.line, 'number-known', { item: number });
    } else {
      // Gone, and here again: a piece brought back. When it left last, and by which paper, stays said.
      const trail = trailOf(known);
      book.update(line.line, 'serials', known['id'] as never, { state: 'here', ...shownAs(step, 'in'), trail: kept({ ...trail, steps: [step, ...trail.steps] }), ...(batch === null ? {} : { batch_code: batch }) });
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
    // It never came in, or left before. Inventory's own page asks again; work an app has done is done, and told.
    if (known === undefined || known['state'] !== 'here') {
      if (yes(line.inputs['strict'])) {
        book.refuse(line.line, 'number-unknown', { item: number });
        continue;
      }
      book.note(line.line, 'number-unknown', number);
    }
    const step = stepOf(book, line.line, 'out');
    if (known === undefined) {
      book.insert(line.line, 'serials', { item_id: item['id'] ?? null, number, batch_code: inputText(line, 'batch_code'), state: 'never_in', ...shownAs(step, 'out'), trail: kept({ steps: [step], before: null }) });
      continue;
    }
    // A piece already gone is named again: that is kept too, for the first of the two may be the mistake.
    const trail = trailOf(known);
    const next = { ...trail, steps: [step, ...trail.steps] };
    book.update(line.line, 'serials', known['id'] as never, { state: stateOf(next), ...shownAs(leftBy(next.steps), 'out'), trail: kept(next) });
  }
}

/** Takes out the step a row wrote, and leaves the piece as the steps that remain say it is. A row that wrote none, or one no longer kept, takes nothing back. */
function undoStep(book: Book, way: Step['way']): void {
  const { table, row } = book.input.source;
  for (const line of book.input.lines) {
    const known = serial(book, line);
    if (known === undefined) continue;
    const trail = trailOf(known);
    const mine = trail.steps.findIndex((step) => step.way === way && step.table === table && step.row === String(row));
    if (mine < 0) continue;
    const next = { ...trail, steps: trail.steps.filter((_, at) => at !== mine) };
    const state = stateOf(next);
    // Booked in by mistake and never here: its page still says by which delivery.
    const shown = way === 'out' ? shownAs(leftBy(next.steps), 'out') : state === 'undone' ? {} : shownAs(cameBy(next.steps), 'in');
    book.update(line.line, 'serials', known['id'] as never, { state, ...shown, trail: kept(next) });
  }
}

export const numberInReverse = (book: Book): void => undoStep(book, 'in');
export const numberOutReverse = (book: Book): void => undoStep(book, 'out');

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
