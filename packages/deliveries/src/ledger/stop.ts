/**
 * An app's order as a stop.
 *
 * The order says `stop` once: there is something to deliver. `address` says
 * who and where, and is said again whenever the order's address changes. Each
 * line says `line`. All three find the stop by the order they come from.
 *
 * CALLED BACK. A stop the van has not left with is taken back. One that is
 * out there is marked, never taken: a phone with no line cannot hear it, and
 * its "delivered" an hour later must still land.
 *
 * HANDED OVER AGAIN. The order gets a second stop. The first one keeps what
 * happened to it.
 */
import type { PostingInput, PostingLine, PostingOutput } from '@adminium/add-on-contracts';

import { amount, type Book, day, isYes, letters, type Read, safely, same, type Values, words } from './book.ts';
import { keyOf } from '../shared/address.ts';
import { LENGTHS } from './lengths.ts';

const OPEN = ['waiting', 'planned', 'on_way', 'in_doubt', 'failed'];
const isOpen = (stop: Read): boolean => OPEN.includes(String(stop['state'])) && !isYes(stop['recalled']);

/** The order's stop that counts: the last it was given. */
function theStop(book: Book): Read | undefined {
  return [...book.read('stops')].sort((a, b) => Number(b['turn'] ?? 0) - Number(a['turn'] ?? 0) || Number(b['id']) - Number(a['id']))[0];
}
const isOut = (book: Book, stop: Read): boolean => book.one('runs', stop['run_id'])?.['state'] === 'out';

function handOver(book: Book, line: PostingLine, worked: boolean): void {
  const { inputs } = line;
  const text = (name: keyof typeof LENGTHS): string | null => words(inputs[name], LENGTHS[name]);
  const count = Number(inputs['package_count'] ?? NaN);
  book.insert(line, 'stops', {
    reference: (worked ? text('reference') : null) ?? words(book.input.source.row, LENGTHS.reference) ?? '?',
    language: worked ? text('language') : null,
    currency: worked ? letters(inputs['currency'], 3) : null,
    package_count: worked && Number.isInteger(count) && count > 0 && count < 100_000 ? count : null,
    source_table: book.input.source.table,
    source_row: book.input.source.row,
    turn: worked ? Number(theStop(book)?.['turn'] ?? 0) + 1 : book.read('stops').length + 1,
    state: 'waiting',
    needs_look: !worked,
  });
}

function callBack(book: Book, line: PostingLine): void {
  const mine = book.input.written['stops']?.map((row) => row['id']) ?? [];
  for (const stop of book.read('stops').filter((row) => mine.some((id) => same(id, row['id'])))) {
    const state = String(stop['state']);
    if (!OPEN.includes(state) || isYes(stop['recalled'])) continue;
    if (state !== 'waiting' && isOut(book, stop)) book.update(line, 'stops', stop, { recalled: true, changed_at: book.input.now });
    else book.update(line, 'stops', stop, { state: 'withdrawn' });
  }
}

export function stop(input: PostingInput): PostingOutput {
  if (input.phase === 'reverse') return safely(input, (book) => input.lines.forEach((line) => callBack(book, line)));
  return safely(input, (book) => input.lines.forEach((line) => handOver(book, line, true)), (book) => input.lines.forEach((line) => handOver(book, line, false)));
}

const WHERE = ['line1', 'line2', 'postcode', 'town', 'country'] as const;

export function address(input: PostingInput): PostingOutput {
  // The first half of "said again", or the order called back: `stop` answers for that. What was written stays until something better comes.
  if (input.phase === 'reverse') return { rows: [] };
  return safely(input, (book) => {
    for (const line of book.input.lines) {
      const found = theStop(book);
      // Nothing to write it on, or it is over: where a parcel was handed over is not changed afterwards.
      // Nor does a person come back whose details were removed here.
      if (found === undefined || !isOpen(found) || isYes(found['emptied'])) continue;
      const { inputs } = line;
      const text = (name: keyof typeof LENGTHS): string | null => words(inputs[name], LENGTHS[name]);
      const door = { line1: text('line1'), postcode: text('postcode'), town: text('town') };
      const set: Values = {
        name: text('name'),
        phone: text('phone'),
        email: text('email'),
        ...door,
        line2: text('line2'),
        country: letters(inputs['country'], 2),
        note: text('note'),
        amount_open: amount(inputs['amount_open']),
        // The day the office has put in stands, where the app says none.
        ...(day(inputs['wanted_day']) === null ? {} : { wanted_day: day(inputs['wanted_day']) }),
      };
      const before = WHERE.some((column) => !same(found[column], ''));
      const moved = before && WHERE.some((column) => !same(found[column], set[column]));
      const changed = before && ['name', 'phone', 'note', ...WHERE].some((column) => !same(found[column], set[column]));
      book.update(line, 'stops', found, {
        ...set,
        address_key: keyOf(door),
        given_mark: Number(found['given_mark'] ?? 0) + 1,
        // A pin belongs to an address, so it goes with it.
        ...(moved ? { place: null } : {}),
        ...(changed && ['ready', 'out'].includes(String(book.one('runs', found['run_id'])?.['state'])) ? { changed_at: book.input.now } : {}),
      });
    }
  });
}

export function lines(input: PostingInput): PostingOutput {
  if (input.phase === 'reverse') {
    return safely(input, (book) => {
      const stops = new Map(book.read('stops').map((row) => [String(row['id']), row]));
      for (const line of input.lines) {
        for (const item of input.written['stop_items']?.filter((row) => same(row['source_line'], line.line)) ?? []) {
          const its = stops.get(String(item['stop_id']));
          // With the whole order called back the lines stay as they are: they say what the driver brings along.
          if (its !== undefined && isOpen(its)) book.update(line, 'stop_items', item, { gone: true });
        }
      }
    });
  }
  const written = (whole: boolean) => (book: Book): void => {
    const found = theStop(book);
    if (found === undefined || !isOpen(found)) return;
    for (const line of input.lines) {
      const { inputs } = line;
      book.insert(line, 'stop_items', {
        stop_id: found['id'] ?? null,
        name: words(inputs['name'], LENGTHS.item) ?? '?',
        quantity: whole ? (amount(inputs['quantity']) ?? '1') : '1',
        unit: whole ? words(inputs['unit'], LENGTHS.unit) : null,
        item_note: whole ? words(inputs['note'], LENGTHS.item_note) : null,
        source_table: line.lineTable,
        source_line: line.line,
      });
    }
  };
  return safely(input, written(true), written(false));
}
