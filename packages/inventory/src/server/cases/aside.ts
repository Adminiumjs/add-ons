/**
 * SET ASIDE FOR ONE JOB, WAITED FOR, ORDERED, SERVED — the worked examples.
 *
 * A repair shop: a pump of which one is left, a charger kept by serial
 * number, and three jobs that want them.
 */

import type { PostingOutput } from '@adminium/add-on-contracts';

import { batch, call, type Case, ITEMS, level, lineFor, movement, PLACE, point } from './world.ts';

const PUMP = { ...ITEMS.tote, id: 50, name: 'Pump, 12 V', when_out: 'default' };
const CHARGER = { ...ITEMS.tote, id: 51, name: 'Charger', tracks_batches: true };
const LOOSE = batch(550, PUMP, '-', null, true);
const pumps = (onHand: string, more: Parameters<typeof point>[4] = {}) => point(500, PUMP, PLACE.back, onHand, { item_name: PUMP.name, place_name: 'Back room', set_aside: '0.000', reorder_level: null, reorder_qty: null, to_reorder: 0, ...more });
const BACK = [{ id: PLACE.back, name: 'Back room' }];

type Row = ReturnType<typeof point>;
/** A hold as it is read. Whoever waits is made by receipt 9000 and a number of its own. */
const hold = (id: number, state: string, qty: string, more: Row = {}): Row => ({
  id, stock_point_id: 500, item_id: 50, qty, state, aside: true, waits: true, wanted: qty, got: state === 'held' ? qty : '0.000', for_label: `J-${String(id)}`, source_table: 'shop:things', source_row: String(id), level_id: null, part_of_id: null, for_receipt_id: null, po_line_id: null, expected_on: null, receipt_id: 9000 + id, ...more,
});
const shelf = (onHand: string, more: Row = {}, open: Row[] = []) => {
  const at = pumps(onHand, more);
  return { items: [PUMP], points: [at], levels: [level(5000, at, LOOSE, onHand)], batches: [LOOSE], places: BACK, open };
};
const one = (inputs: Record<string, string | number | boolean | null> = {}) => [lineFor('L1', { item: 50, quantity: 1, place: PLACE.back, for: 'J-1042', ...inputs })];
const ask = (reads: Record<string, Row[]>, inputs = {}, more: Partial<Parameters<typeof call>[0]> = {}) => call({ action: 'hold-item', phase: 'reserve', lines: one(inputs), reads, ...more });

const WHO = { by_app: 'shop', source_table: 'shop:things', source_row: '1', for_label: 'J-1042' };
const kept = (values: Record<string, unknown>, label?: string, line = 'L1') => ({ op: 'insert', table: 'reservations', ...(label === undefined ? {} : { label }), line, values: { stock_point_id: 500, ...(values['stock_point_id'] === 510 ? { item_id: CHARGER.id, item_name: CHARGER.name } : { item_id: PUMP.id, item_name: PUMP.name }), place_id: PLACE.back, place_name: 'Back room', aside_qty: values['qty'], aside: true, ...values } }) as PostingOutput['rows'][number];
const change = (id: number, set: Record<string, unknown>, table = 'reservations', line = 'L1') => ({ op: 'update', table, line, key: { id }, set: table === 'reservations' && 'qty' in set ? { ...set, aside_qty: set['qty'] } : set }) as PostingOutput['rows'][number];
const short = (left: string, reason = 'out-of-stock', item = PUMP.name) => ({ rows: [], refusals: [{ line: 'L1', reason, left, item }] }) as Case['expect'];

// ── a serial number ─────────────────────────────────────────────────────────
const SN1 = batch(561, CHARGER, 'SN1', null);
const SN2 = batch(562, CHARGER, 'SN2', null);
const chargers = (more: Row = {}, first: Row = {}) => {
  const at = point(510, CHARGER, PLACE.back, '2.000', { set_aside: '0.000', ...more });
  return { items: [CHARGER], points: [at], levels: [{ ...level(5101, at, SN1, '1.000'), ...first }, level(5102, at, SN2, '1.000')], batches: [], places: BACK, open: [] };
};
const SN1_KEPT = [{ reserved: '1.000', available: '1.000', set_aside: '1.000' }, { set_aside: '1.000' }] as const;
const OWN_SN1 = hold(21, 'held', '1.000', { stock_point_id: 510, item_id: 51, waits: false, level_id: 5101 });

// ── orders ──────────────────────────────────────────────────────────────────
const LINE = { id: 700, po_id: 70, item_id: 50, qty: '2.000', received: '0.000' };
const ORDER = { id: 70, expected_on: '2026-10-08', status: 'sent' };
const toBack = [lineFor('700', { po: 70, place: PLACE.back })];
const orderReads = (onOrder: string, open: Row[], received = '0.000') => ({ order_lines: [{ ...LINE, received }], items: [PUMP], points: [pumps('0.000', { on_order: onOrder })], places: BACK, open, order: [ORDER] });
const ordered = (qty: string, kind: string) => ({ op: 'insert', table: 'on_order_moves', line: '700', values: { stock_point_id: 500, qty, kind } }) as PostingOutput['rows'][number];
const ON_IT = { state: 'ordered', po_line_id: 700, expected_on: '2026-10-08' };

/** Two pumps that arrive at what they cost before. */
const arrives = (inputs: Record<string, string | number | null> = {}) => [lineFor('L1', { item: 50, quantity: 2, cost: '3.1000', guessed: 0, place: PLACE.back, ...inputs })];

const PREF = { id: 9, item_id: 50, supplier_id: 5, supplier_code: 'P-12', pack_name: 'box', pack_size: '2.000', price: '30.0000', rank: 'preferred', supplier_name: 'Northgate' };
const DRAFT = { id: 71, supplier_id: 5, place_id: PLACE.back, status: 'draft', lines: 1 };
const reorder = (points: Row[], open: Row[], lines: Row[] = [], because = 'waiting', prefs: Row[] = [PREF]) =>
  call({ action: 'reorder', source: { table: 'inventory:reorder_requests', row: '1' }, lines: [lineFor('1', { item: 50, point: 500, because })], reads: { request: [{ id: 1, stock_point_id: 500, item_id: 50, status: 'open', because }], points, prefs, drafts: lines.length === 0 ? [] : [DRAFT], draft_lines: lines, open } });
const asked = (set: Record<string, unknown>) => change(1, set, 'reorder_requests', '1');
const noted = (request_note: string, request_supplier: string | null = 'Northgate') => change(500, { request_note, request_supplier, request_elsewhere: null }, 'stock_points', '1');
const draftLine = (more: Row = {}): Row => ({ id: 710, po_id: 71, item_id: 50, packs: '1.000', waiting_for: null, waiting_qty: null, ...more });

export const ASIDE_CASES: Case[] = [
  {
    name: 'S1 · the last pump is set aside for a job',
    input: ask(shelf('1.000')),
    expect: { rows: [kept({ ...WHO, qty: '1.000', state: 'held', waits: false, wanted: '1.000', got: '1.000', level_id: null }, 'h:L1')] },
  },
  {
    name: 'S1b · for a row its app does not name: the hold finds it, the stockroom does not read it',
    input: ask(shelf('1.000'), { for: null }),
    expect: { rows: [kept({ by_app: 'shop', held_table: 'shop:things', held_row: '1', source_table: null, source_row: null, for_label: null, qty: '1.000', state: 'held', waits: false, wanted: '1.000', got: '1.000', level_id: null }, 'h:L1')] },
  },
  {
    name: 'S2 · it is set aside for somebody already: the next job is told none is left',
    input: ask(shelf('1.000', { reserved: '1.000', available: '0.000', set_aside: '1.000' })),
    expect: short('0'),
  },
  {
    name: 'S3 · an item that may go below zero is still not promised twice',
    input: ask({ ...shelf('1.000'), items: [{ ...PUMP, when_out: 'allow' }] }, { quantity: 2 }),
    expect: short('1'),
  },
  {
    name: 'S4 · a job that waits gets what there is, and a place in the line for the rest',
    input: ask(shelf('1.000'), { quantity: 3, wait: true }),
    expect: {
      rows: [
        kept({ ...WHO, qty: '2.000', state: 'waiting', waits: true, wanted: '3.000', got: '1.000', level_id: null }, 'h:L1'),
        kept({ ...WHO, qty: '1.000', state: 'held', waits: true, wanted: '1.000', got: '1.000', part_of_id: { '@row': 'h:L1' } }),
      ],
    },
  },
  {
    name: 'S5 · a customer on a public page never waits: they are told',
    input: ask(shelf('1.000'), { quantity: 3, wait: true }, { origin: 'public' }),
    expect: short('1'),
  },
  {
    name: 'S6 · enough that nobody claimed is on its way: the job reads ordered at once',
    input: ask(shelf('0.000', { on_order: '5.000' }, [hold(11, 'ordered', '4.000')]), { wait: true }),
    expect: { rows: [kept({ ...WHO, qty: '1.000', state: 'ordered', waits: true, wanted: '1.000', got: '0.000', level_id: null }, 'h:L1')] },
  },
  {
    name: 'S7 · whoever waited first is served first, even by a new job\'s save',
    input: ask(shelf('1.000', { on_order: '1.000' }, [hold(11, 'waiting', '1.000')]), { wait: true }),
    expect: { rows: [kept({ ...WHO, qty: '1.000', state: 'ordered', waits: true, wanted: '1.000', got: '0.000', level_id: null }, 'h:L1'), change(11, { state: 'held', got: '1.000' })] },
  },
  {
    name: 'S8 · who it is for is one short line, whatever was typed',
    input: ask(shelf('1.000'), { for: `J-1\r\nBcc: x\u0007 ${'y'.repeat(100)}` }),
    expect: { rows: [kept({ ...WHO, for_label: `J-1 Bcc: x  ${'y'.repeat(68)}`, qty: '1.000', state: 'held', waits: false, wanted: '1.000', got: '1.000', level_id: null }, 'h:L1')] },
  },
  {
    name: 'S9 · one exact serial number is set aside',
    input: ask(chargers(), { item: 51, batch: 561, wait: true }),
    expect: { rows: [kept({ ...WHO, stock_point_id: 510, qty: '1.000', state: 'held', waits: false, wanted: '1.000', got: '1.000', level_id: 5101 }, 'h:L1')] },
  },
  {
    name: 'S10 · that number is nobody else\'s: a second job asking for it is refused, with another on the shelf',
    input: ask(chargers(...SN1_KEPT), { item: 51, batch: 561, wait: true }),
    expect: short('0', 'out-of-stock', 'Charger'),
  },
  {
    name: 'S11 · and a sale that names no number takes the other one',
    input: call({ action: 'use-item', lines: [lineFor('L1', { item: 51, quantity: 1, place: PLACE.back, kind: 'sold' })], reads: chargers(...SN1_KEPT) }),
    expect: { rows: [movement('L1', 5102, 'sold', '-1.000', '3.1000')] },
  },
  {
    name: 'S12 · the job uses the very number it kept',
    input: call({ action: 'hold-item', lines: one({ item: 51, batch: 561 }), reads: chargers(...SN1_KEPT), written: { reservations: [OWN_SN1] } }),
    expect: { rows: [change(21, { state: 'fulfilled' }), movement('L1', 5101, 'used', '-1.000', '3.1000', { source_table: 'shop:things', source_row: '1' })] },
  },
  {
    name: 'S13 · used: every piece of the hold is done with, and the stock leaves the shelf once',
    input: call({ action: 'hold-item', lines: one({ quantity: 3, place: null, kind: 'consumed' }), reads: shelf('3.000', { reserved: '3.000', available: '0.000', set_aside: '3.000' }, [hold(11, 'held', '1.000', { wanted: '3.000', got: '3.000' }), hold(12, 'held', '2.000', { receipt_id: 7777, part_of_id: 11, for_receipt_id: 9011 })]), written: { reservations: [hold(11, 'held', '1.000', { wanted: '3.000', got: '3.000' })] } }),
    expect: { rows: [change(11, { state: 'fulfilled' }), change(12, { state: 'fulfilled' }), movement('L1', 5000, 'consumed', '-3.000', '3.1000', { source_table: 'shop:things', source_row: '1' })] },
  },
  {
    name: 'S14 · let go: both pieces, and the next in line has the part in the same save',
    input: call({ action: 'hold-item', phase: 'reverse', lines: one({ quantity: 2 }), reads: shelf('2.000', { reserved: '2.000', available: '0.000', set_aside: '2.000' }, [hold(11, 'held', '1.000', { wanted: '2.000', got: '2.000' }), hold(12, 'held', '1.000', { receipt_id: 7777, part_of_id: 11, for_receipt_id: 9011 }), hold(13, 'waiting', '1.000')]), written: { reservations: [hold(11, 'held', '1.000', { wanted: '2.000', got: '2.000' })] } }),
    expect: { rows: [change(11, { state: 'released' }), change(12, { state: 'released' }), change(13, { state: 'held', got: '1.000' })] },
  },
  {
    name: 'S15 · given back after it was used: back on the shelf',
    input: call({ action: 'hold-item', phase: 'reverse', lines: one(), reads: shelf('0.000'), written: { reservations: [hold(11, 'fulfilled', '1.000')], movements: [{ id: 1, level_id: 5000, stock_point_id: 500, kind: 'used', qty: '-1.000', unit_cost: '3.1000', receipt_id: 8000, by_app: 'shop', source_table: 'shop:things', source_row: '1' }] } }),
    expect: { rows: [movement('L1', 5000, 'used', '1.000', '3.1000', { reverses_id: 1, source_table: 'shop:things', source_row: '1' })] },
  },
  {
    name: 'S16 · a delivery serves the oldest first, and the next with what is left',
    input: call({ action: 'serve-waiting', lines: one(), reads: shelf('2.000', { on_order: '1.000' }, [hold(11, 'ordered', '1.000', { po_line_id: 700, expected_on: '2026-10-08' }), hold(12, 'ordered', '2.000', { po_line_id: 700, expected_on: '2026-10-08' })]) }),
    expect: {
      rows: [
        kept({ qty: '1.000', state: 'held', wanted: '1.000', got: '1.000', source_table: 'shop:things', source_row: '12', for_label: 'J-12', waits: true, part_of_id: 12, for_receipt_id: 9012 }),
        change(11, { state: 'held', got: '1.000' }),
        change(12, { qty: '1.000', got: '1.000' }),
      ],
    },
  },
  {
    name: 'S16b · in the very save that books the delivery: the goods come off what is on order, the oldest has its part, and the next waits for the rest',
    input: call({ action: 'receive', lines: arrives({ po: 70, po_line: 700 }), reads: { ...shelf('0.000', { on_order: '2.000' }, [hold(11, 'ordered', '1.000', { po_line_id: 700, expected_on: '2026-10-08' }), hold(12, 'ordered', '2.000', { po_line_id: 700, expected_on: '2026-10-08' })]), order_lines: [{ ...LINE, received: '2.000', order_status: 'sent', order_place_id: PLACE.back }] } }),
    expect: {
      rows: [
        movement('L1', 5000, 'received', '2.000', '3.1000'),
        { op: 'insert', table: 'on_order_moves', line: 'L1', values: { stock_point_id: 500, qty: '-2.000', kind: 'received' } },
        kept({ qty: '1.000', state: 'held', wanted: '1.000', got: '1.000', source_table: 'shop:things', source_row: '12', for_label: 'J-12', waits: true, part_of_id: 12, for_receipt_id: 9012 }),
        change(11, { state: 'held', got: '1.000' }),
        change(12, { state: 'waiting', qty: '1.000', got: '1.000', po_line_id: null, expected_on: null }),
      ],
    },
  },
  {
    name: 'S16c · old stock loaded past its date is given to nobody',
    input: call({ action: 'receive', lines: arrives({ item: 51, batch_code: 'OLD', expires: '2026-09-30', kind: 'opening' }), reads: { ...chargers(), levels: [], batches: [], order_lines: [], open: [hold(31, 'waiting', '1.000', { stock_point_id: 510, item_id: 51 })] } }),
    expect: {
      rows: [
        { op: 'insert', table: 'batches', label: 'b:51:OLD', line: 'L1', values: { item_id: 51, code: 'OLD', unassigned: false, expires_on: '2026-09-30', received_on: '2026-10-01' } },
        { op: 'insert', table: 'levels', label: 'l:p510:b:51:OLD', line: 'L1', values: { stock_point_id: 510, batch_id: { '@row': 'b:51:OLD' } } },
        movement('L1', { '@row': 'l:p510:b:51:OLD' }, 'opening', '2.000', '3.1000'),
      ],
    },
  },
  {
    name: 'S16d · a delivery undone lets go of nothing it had set aside: whom it is taken from is judged after',
    input: call({ action: 'receive', phase: 'reverse', lines: arrives(), reads: { ...shelf('5.000'), order_lines: [] }, written: { movements: [{ id: 1, level_id: 5000, stock_point_id: 500, kind: 'received', qty: '2.000', unit_cost: '3.1000', receipt_id: 8000 }], reservations: [hold(13, 'held', '1.000', { receipt_id: 8000, part_of_id: 12, for_receipt_id: 9012 })] } }),
    expect: { rows: [movement('L1', 5000, 'received', '-2.000', '3.1000', { reverses_id: 1 })] },
  },
  {
    name: 'S17 · stock past its date is given to nobody',
    input: call({ action: 'serve-waiting', lines: one(), reads: { ...shelf('1.000', {}, [hold(11, 'waiting', '1.000')]), levels: [level(5001, pumps('1.000'), batch(551, PUMP, 'OLD', '2026-09-30'), '1.000')] } }),
    expect: { rows: [] },
  },
  {
    name: 'S18 · a delivery undone: the youngest waits again, and its pieces are one again',
    input: call({ action: 'serve-waiting', lines: one(), reads: shelf('1.000', { reserved: '3.000', available: '-2.000', set_aside: '3.000', on_order: '2.000' }, [hold(11, 'held', '1.000'), hold(12, 'held', '1.000', { wanted: '2.000', got: '2.000' }), hold(13, 'held', '1.000', { receipt_id: 7777, part_of_id: 12, for_receipt_id: 9012 })]) }),
    expect: { rows: [change(12, { state: 'ordered', qty: '2.000', got: '0.000' }), change(13, { state: 'released' })] },
  },
  {
    name: 'S19 · and a hold that never said it waits is left for a person',
    input: call({ action: 'serve-waiting', lines: one(), reads: shelf('0.000', { reserved: '1.000', available: '-1.000', set_aside: '1.000' }) }),
    expect: { rows: [] },
  },
  {
    name: 'S20 · an order is sent: who it covers reads ordered with its day, and who it does not goes on waiting',
    input: call({ action: 'on-order', lines: toBack, reads: orderReads('0.000', [hold(11, 'waiting', '1.000'), hold(12, 'waiting', '2.000'), hold(13, 'waiting', '1.000')]) }),
    expect: { rows: [ordered('2.000', 'sent'), change(11, ON_IT, 'reservations', '700')] },
  },
  {
    name: 'S21 · the order is cancelled: they wait again',
    input: call({ action: 'on-order-close', lines: [lineFor('700', { po: 70, place: PLACE.back, how: 'cancelled' })], reads: orderReads('2.000', [hold(11, 'ordered', '1.000', { po_line_id: 700, expected_on: '2026-10-08' })]) }),
    expect: { rows: [ordered('-2.000', 'cancelled'), change(11, { state: 'waiting', po_line_id: null, expected_on: null }, 'reservations', '700')] },
  },
  {
    name: 'S22 · a closed order is opened again: they read ordered',
    input: call({ action: 'on-order-close', phase: 'reverse', lines: [lineFor('700', { po: 70, place: PLACE.back, how: 'received' })], reads: orderReads('0.000', [hold(11, 'waiting', '1.000')], '1.000'), written: { on_order_moves: [{ id: 3, stock_point_id: 500, qty: '-1.000', kind: 'closed' }] } }),
    expect: { rows: [ordered('1.000', 'reopened'), change(11, ON_IT, 'reservations', '700')] },
  },
  {
    name: 'S23 · what is waited for goes on a draft, in whole packs, with who it is for',
    input: reorder([pumps('0.000')], [hold(11, 'waiting', '1.000'), hold(12, 'waiting', '2.000')]),
    expect: {
      rows: [
        { op: 'insert', table: 'purchase_orders', label: 'po:5:3', line: '1', values: { supplier_id: 5, place_id: PLACE.back, status: 'draft', note: null } },
        { op: 'insert', table: 'po_lines', line: '1', values: { po_id: { '@row': 'po:5:3' }, item_id: 50, supplier_code: 'P-12', pack_name: 'box', packs: '2.000', pack_size: '2.000', price: '30.0000', waiting_for: 'J-11, J-12', waiting_qty: '3.000' } },
        asked({ status: 'drafted', qty: '4.000' }),
        noted('drafted'),
      ],
    },
  },
  {
    name: 'S24 · asked again with one job fewer: the names change, and the packs a person sees are not lowered',
    input: reorder([pumps('0.000')], [hold(11, 'waiting', '1.000')], [draftLine({ packs: '2.000', waiting_for: 'J-11, J-12', waiting_qty: '3.000' })]),
    expect: { rows: [change(710, { waiting_for: 'J-11', waiting_qty: '1.000' }, 'po_lines', '1'), asked({ status: 'drafted', qty: '2.000', po_line_id: 710 }), noted('drafted')] },
  },
  {
    name: 'S25 · nobody waits any more: the names come off, and a person is told the line is still there',
    input: reorder([pumps('1.000')], [], [draftLine({ waiting_for: 'J-11', waiting_qty: '1.000' })]),
    expect: { rows: [change(710, { waiting_for: null, waiting_qty: null }, 'po_lines', '1'), noted('nobody_waits'), asked({ status: 'dismissed' })] },
  },
  {
    name: 'S26 · nobody waits and nothing was drafted: nothing is ordered',
    input: reorder([pumps('1.000')], []),
    expect: { rows: [asked({ status: 'dismissed' })] },
  },
  {
    name: 'S27 · a low shelf and a waiting job are ordered together',
    input: reorder([pumps('0.000', { reorder_level: '4.000', reorder_qty: '4.000', to_reorder: 1 })], [hold(11, 'waiting', '1.000')], [draftLine({ packs: '2.000' })]),
    expect: { rows: [change(710, { packs: '3.000', waiting_for: 'J-11', waiting_qty: '1.000' }, 'po_lines', '1'), asked({ status: 'drafted', qty: '6.000', po_line_id: 710 }), noted('drafted')] },
  },
  {
    name: 'S28 · what is set aside is not moved to another place',
    input: call({ action: 'transfer', lines: [lineFor('L1', { item: 50, quantity: 2, from: PLACE.back, to: PLACE.shop })], reads: { ...shelf('2.000', { reserved: '1.000', available: '1.000', set_aside: '1.000' }), points: [pumps('2.000', { set_aside: '1.000' }), point(501, PUMP, PLACE.shop, '0.000')] } }),
    expect: short('1'),
  },
  {
    name: 'S29 · nor taken by "Use stock"',
    input: call({ action: 'use-item', lines: one({ strict: true, kind: 'used' }), reads: shelf('1.000', { reserved: '1.000', available: '0.000', set_aside: '1.000' }) }),
    expect: short('0'),
  },
  {
    name: 'S30 · one that broke is written off all the same',
    input: call({ action: 'use-item', lines: one({ strict: true, kind: 'written_off', for: null }), reads: shelf('1.000', { reserved: '1.000', available: '0.000', set_aside: '1.000' }) }),
    expect: { rows: [movement('L1', 5000, 'written_off', '-1.000', '3.1000')] },
  },
  {
    name: 'S31 · a till that sold it goes through, and staff are told to look',
    input: call({ action: 'use-item', lines: one({ kind: 'sold', for: null }), reads: shelf('1.000', { reserved: '1.000', available: '0.000', set_aside: '1.000' }) }),
    expect: { rows: [movement('L1', 5000, 'sold', '-1.000', '3.1000')], notes: [{ line: 'L1', note: 'to-check', item: PUMP.name }] },
  },
  {
    name: 'S32 · a part used that nobody set aside, by a customer: only what is there',
    input: call({ action: 'hold-item', origin: 'public', lines: one({ quantity: 2 }), reads: shelf('1.000') }),
    expect: short('1'),
  },
];
