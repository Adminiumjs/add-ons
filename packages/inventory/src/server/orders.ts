/**
 * WHAT IS ON ORDER.
 *
 * When an order is sent, each of its lines is on order at the place it will
 * arrive. A receipt takes off what arrives. When a person closes or cancels
 * the order, what is still open is taken off; reopening puts it back. The
 * order's own state is the person's move: nothing here changes an order.
 */

import { cover, holdsOf, keep } from './aside.ts';
import { type Book, inputKey, inputText, type Point, type Row, same } from './book.ts';
import { max, QTY, readOr0 } from './decimal.ts';

const onOrderAt = (point: Point): bigint => readOr0(point.row?.['on_order'], QTY);

/** The day an order is expected, for whoever waits for something on it. */
const expectedOf = (book: Book, line: Row): string | null => {
  const day = book.read('order').find((row) => same(row['id'], line['po_id']))?.['expected_on'];
  return day === undefined || day === null || day === '' ? null : String(day).slice(0, 10);
};

/** The order line a call's line stands for: lines are handed by their own key. */
function orderLine(book: Book, key: string): Row {
  const found = book.read('order_lines').find((row) => same(row['id'], key));
  if (found === undefined) throw new Error(`order line ${key} was not read`);
  return found;
}

export function onOrder(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const row = orderLine(book, line.line);
    const place = inputKey(line, 'place');
    if (place === null) throw new Error('an order with no place');
    const qty = readOr0(row['qty'], QTY);
    const point = book.point(line.line, book.item(row['item_id']), place);
    if (point === null) throw new Error('the place of an order was not read');
    if (qty > 0n) book.onOrder(line.line, point, qty, 'sent');
    cover(point, holds, onOrderAt(point) + qty, { poLine: row['id'] ?? null, expected: expectedOf(book, row) });
  }
  keep(book, book.first(), holds);
}

export function onOrderClose(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const row = orderLine(book, line.line);
    const place = inputKey(line, 'place');
    if (place === null) throw new Error('an order with no place');
    const open = max(0n, readOr0(row['qty'], QTY) - readOr0(row['received'], QTY));
    const point = book.point(line.line, book.item(row['item_id']), place);
    if (point === null) throw new Error('the place of an order was not read');
    if (open > 0n) book.onOrder(line.line, point, -open, inputText(line, 'how') === 'cancelled' ? 'cancelled' : 'closed');
    // Nobody waits on a line that is over; another order may still cover them.
    for (const hold of holds) if (hold.state === 'ordered' && same(hold.poLine, row['id'])) [hold.poLine, hold.expected] = [null, null];
    cover(point, holds, onOrderAt(point) - open);
  }
  keep(book, book.first(), holds);
}

/** An order opened again: what was taken off is on its way once more, and covers who waits. The moves are put back by the caller. */
export function onOrderReopened(book: Book): void {
  const holds = holdsOf(book, 'open');
  for (const line of book.input.lines) {
    const row = orderLine(book, line.line);
    const point = book.pointRead(book.item(row['item_id']), line.inputs['place']);
    if (point === null) continue;
    const back = book.written('on_order_moves').filter((move) => same(move['stock_point_id'], point.row?.['id'])).reduce((sum, move) => sum - readOr0(move['qty'], QTY), 0n);
    cover(point, holds, onOrderAt(point) + back, { poLine: row['id'] ?? null, expected: expectedOf(book, row) });
  }
  keep(book, book.first(), holds);
}

/**
 * AN ORDER MOVES ON AS ITS DELIVERIES ARRIVE: part received while a line is
 * still to come, received — with the moment — once none is. Asked once for a
 * receipt, when the whole of it is posted and every order line's own total
 * has taken its lines in: a call of its own, because the order is a row this
 * one reads and locks and a delivery's call has no read left for it — and
 * after every line, because a line takes what it brings off what is on order
 * while its order still reads open.
 */
export function orderProgress(book: Book): void {
  for (const line of book.input.lines) {
    const po = inputKey(line, 'po');
    if (po === null) continue;
    const order = book.read('order').find((row) => same(row['id'], po));
    // An order somebody closed or cancelled meanwhile stays as they left it: the stock is in all the same.
    if (order === undefined || (order['status'] !== 'sent' && order['status'] !== 'part_received')) continue;
    const open = book
      .read('order_lines')
      .filter((row) => same(row['po_id'], po))
      .reduce((sum, row) => sum + max(0n, readOr0(row['qty'], QTY) - readOr0(row['received'], QTY)), 0n);
    if (open === 0n) book.update(line.line, 'purchase_orders', order['id'] as never, { status: 'received', received_at: book.input.now });
    else if (order['status'] !== 'part_received') book.update(line.line, 'purchase_orders', order['id'] as never, { status: 'part_received' });
  }
}
