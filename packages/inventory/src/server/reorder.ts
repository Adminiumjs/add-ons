/**
 * "REORDER", PRESSED ON A STOCK POINT THAT IS LOW.
 *
 * The request is a row a person makes; this decides what becomes of it, in
 * the same save. Enough of the item somewhere else for sale: say where, and
 * order nothing. Made here: say how much to make, and order nothing. No
 * preferred supplier: say so. Somebody else's goods: nothing at all. Otherwise put whole packs on
 * a draft order for that supplier and place — the draft that already has the
 * item, else one with room, else a new one. Pressed again, the line is
 * raised if it is short and never added twice.
 *
 * What rows wait for (a job's part) is ordered with it: as much as is not on
 * its way yet, with who it is for on the draft's line. A request made because
 * somebody waits orders for the shelf only when the shelf is low as well, and
 * one made after they stopped waiting takes their names off the draft and
 * leaves its quantity for a person: they may have typed it themselves.
 */

import { type Book, blank, inputKey, inputText, type Ref, type Row, same, textOf, type Value, yes } from './book.ts';
import { COST, max, QTY, readOr0, text, whole } from './decimal.ts';

/** The most lines a draft order takes. */
const DRAFT_LINES = 50;

/** The most of who waits that a draft's line names. */
const NAMES_LENGTH = 200;

/** Who waits, by the names their rows gave, each once, as many as fit. */
function namesOf(rows: readonly Row[]): string | null {
  const names = [...new Set(rows.map((row) => textOf(row['for_label'])).filter((name): name is string => name !== null))];
  const all = names.join(', ');
  if (all.length <= NAMES_LENGTH) return all === '' ? null : all;
  return `${all.slice(0, NAMES_LENGTH - 1)}…`;
}

/** `a ÷ b` rounded up to a whole number: packs are whole. */
const ceilDiv = (a: bigint, b: bigint): bigint => (a + b - 1n) / b;

export function reorder(book: Book): void {
  const at = book.first();
  /*
   * The request itself is read once it is written. Before that — the look
   * Adminium takes ahead of the save, to learn which locks the answer stands
   * on — there is no row yet, and the stock point comes from what the request
   * hands in. What is planned for the order is the same either way; only what
   * is written back onto the request waits for the request to be there.
   */
  const request = book.read('request').find((row) => same(row['id'], book.input.source.row));
  const pointId = request === undefined ? inputKey(book.input.lines[0]!, 'point') : (request['stock_point_id'] ?? null);
  const settle = (set: Record<string, Value>): void => {
    if (request !== undefined) book.update(at, 'reorder_requests', request['id'] as never, set);
  };
  const point = book.read('points').find((row) => same(row['id'], pointId));
  if (point === undefined) throw new Error('the stock point of a reorder request was not read');
  const item: Row = { id: point['item_id'] ?? null, name: point['item_name'] ?? null };
  const level = readOr0(point['reorder_level'], QTY);
  const lack = max(0n, level - readOr0(point['available'], QTY));

  // What is waited for here and not on its way yet, and by whom.
  const waits = book.read('open').filter((row) => same(row['stock_point_id'], point['id']));
  const missing = max(0n, waits.reduce((sum, row) => sum + readOr0(row['qty'], QTY), 0n) - max(0n, readOr0(point['on_order'], QTY)));
  const names = missing > 0n ? namesOf(waits.filter((row) => row['state'] === 'waiting').sort((a, b) => Number(a['id']) - Number(b['id']))) : null;
  const forShelf = inputText(book.input.lines[0]!, 'because') !== 'waiting' || yes(point['to_reorder']);
  const need = (forShelf ? lack : 0n) + missing;
  const pref = book.read('prefs').find((row) => same(row['item_id'], item['id']));
  const drafts = book
    .read('drafts')
    .filter((row) => same(row['supplier_id'], pref?.['supplier_id']) && same(row['place_id'], point['place_id']))
    .sort((a, b) => Number(a['id']) - Number(b['id']));
  const lines = book.read('draft_lines').filter((row) => same(row['item_id'], item['id']));

  if (!forShelf && missing === 0n) {
    const named = lines.find((row) => (!blank(row['waiting_for']) || readOr0(row['waiting_qty'], QTY) > 0n) && drafts.some((draft) => same(draft['id'], row['po_id'])));
    if (named !== undefined) {
      book.update(at, 'po_lines', named['id'] as never, { waiting_for: null, waiting_qty: null });
      book.update(at, 'stock_points', point['id'] as never, { request_note: 'nobody_waits', request_supplier: textOf(pref?.['supplier_name']), request_elsewhere: null });
    }
    settle({ status: 'dismissed' });
    return;
  }

  // Somebody else's goods are ordered by them.
  if (textOf(point['source']) === 'theirs') {
    settle({ status: 'dismissed' });
    return;
  }

  // Enough elsewhere: what the other places for sale hold above their own levels.
  const others = book.read('points').filter((row) => same(row['item_id'], item['id']) && !same(row['id'], point['id']) && yes(row['for_sale']));
  const spareOf = (row: Row): bigint => max(0n, readOr0(row['available'], QTY) - readOr0(row['reorder_level'], QTY));
  const spare = others.reduce((sum, row) => sum + spareOf(row), 0n);
  if (spare > 0n && spare >= need) {
    const most = others.reduce((best, row) => (spareOf(row) > spareOf(best) ? row : best));
    const where = textOf(most['place_name']);
    settle({ status: 'elsewhere', elsewhere: where });
    book.update(at, 'stock_points', point['id'] as never, { request_note: 'elsewhere', request_elsewhere: where, request_supplier: null });
    return;
  }

  const wanted = (forShelf ? max(max(readOr0(point['reorder_qty'], QTY), lack), whole(1, QTY)) : 0n) + missing;
  if (textOf(point['source']) === 'made') {
    settle({ status: 'to_make', qty: text(wanted, QTY) });
    book.update(at, 'stock_points', point['id'] as never, { request_note: 'to_make', request_elsewhere: null, request_supplier: null });
    return;
  }

  if (pref === undefined) {
    settle({ status: 'needs_supplier' });
    book.update(at, 'stock_points', point['id'] as never, { request_note: 'needs_supplier', request_elsewhere: null, request_supplier: null });
    book.note(at, 'no-supplier', textOf(item['name']) ?? undefined);
    return;
  }

  const packSize = readOr0(pref['pack_size'], QTY);
  if (packSize <= 0n) throw new Error('a preferred supplier with no pack size');
  const packs = ceilDiv(wanted, packSize);

  // The draft for this supplier and place: the one that has the item already, else one with room, else a new one.
  const holding = drafts.find((draft) => lines.some((row) => same(row['po_id'], draft['id'])));
  const draft = holding ?? drafts.find((row) => Number(row['lines'] ?? 0) < DRAFT_LINES);
  let order: Ref;
  if (draft !== undefined) order = draft['id'] as never;
  else {
    const label = `po:${String(pref['supplier_id'])}:${String(point['place_id'])}`;
    book.insert(at, 'purchase_orders', { supplier_id: pref['supplier_id'] ?? null, place_id: point['place_id'] ?? null, status: 'draft', note: null }, label);
    order = { '@row': label };
  }

  const line = draft === undefined ? undefined : lines.find((row) => same(row['po_id'], draft['id']));
  const qty = text(packs * packSize, QTY);
  if (line !== undefined) {
    const set: Record<string, Value> = {};
    if (readOr0(line['packs'], QTY) < whole(Number(packs), QTY)) set['packs'] = text(whole(Number(packs), QTY), QTY);
    if ((textOf(line['waiting_for']) ?? '') !== (names ?? '')) set['waiting_for'] = names;
    if (readOr0(line['waiting_qty'], QTY) !== missing) set['waiting_qty'] = missing > 0n ? text(missing, QTY) : null;
    if (Object.keys(set).length > 0) book.update(at, 'po_lines', line['id'] as never, set);
    settle({ status: 'drafted', qty, po_line_id: line['id'] ?? null });
  } else {
    book.insert(at, 'po_lines', {
      po_id: order as never,
      item_id: item['id'] ?? null,
      supplier_code: pref['supplier_code'] ?? null,
      pack_name: pref['pack_name'] ?? null,
      packs: text(whole(Number(packs), QTY), QTY),
      pack_size: text(packSize, QTY),
      price: text(readOr0(pref['price'], COST), COST),
      ...(missing > 0n ? { waiting_for: names, waiting_qty: text(missing, QTY) } : {}),
    });
    // A line this answer adds has no key yet for the request to name: the stock point says where it went.
    settle({ status: 'drafted', qty });
  }
  book.update(at, 'stock_points', point['id'] as never, { request_note: 'drafted', request_supplier: textOf(pref['supplier_name']), request_elsewhere: null });
}
