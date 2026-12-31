/**
 * SHELVES, PALLETS, NUMBERS AND SOMEBODY ELSE'S GOODS — the worked examples.
 *
 * A store room with shelves. Screws are kept without batches, jam by batch;
 * one owner's crates lie there too.
 */

import type { PostingOutput } from '@adminium/add-on-contracts';

import { batch, call, type Case, ITEMS, level, lineFor, movement, PLACE, point } from './world.ts';

type Row = ReturnType<typeof point>;
type Rows = PostingOutput['rows'];
const SCREW = { ...ITEMS.tote, id: 70, name: 'Screws, box' };
const JAM = { ...ITEMS.tote, id: 71, name: 'Plum jam', tracks_batches: true };
const CRATE = { ...ITEMS.tote, id: 72, name: 'Crate of parts', source: 'theirs', cost_avg: '0.0000' };
const LOOSE = batch(700, SCREW, '-', null, true);
const LOOSE_JAM = batch(710, JAM, '-', null, true);
const EARLY = { ...batch(711, JAM, 'E1', '2026-11-01'), state: 'clear', state_note: null };
const LATE = { ...batch(712, JAM, 'L1', '2027-03-01'), state: 'clear', state_note: null };
const HERE = { id: PLACE.back, name: 'Back room' };
const SHOP = { id: PLACE.shop, name: 'Shop' };

const shelf = (id: number, code: string, more: Row = {}): Row => ({ id, place_id: PLACE.back, code, kind: 'fixed', area: null, walk: null, first: false, lies_in_id: null, state: 'in_use', ...more });
const A1 = shelf(801, 'A-01', { walk: 1 });
const A2 = shelf(802, 'A-02', { walk: 2 });
const PICK = shelf(803, 'P-01', { walk: 9, first: true });
const PALLET = shelf(810, 'P-0007', { kind: 'pallet' });
const THERE = { ...PALLET, place_id: PLACE.shop };

/** A level that lies on a shelf, with what it carries of it. */
const on = (of: Row, base: Row, more: Row = {}): Row => ({ ...base, spot_id: of['id'] ?? null, spot_key: Number(of['id']), spot_first: of['first'] ?? null, spot_walk: of['walk'] ?? null, held_back: false, set_aside: '0.000', ...more });
const off = (base: Row, more: Row = {}): Row => ({ ...base, spot_id: null, spot_key: 0, spot_first: null, spot_walk: null, held_back: false, set_aside: '0.000', ...more });

const room = (id: number, of: Row, onHand: string, more: Row = {}) => point(id, of, PLACE.back, onHand, { item_name: of['name'] as string, place_name: 'Back room', set_aside: '0.000', blocked: '0.000', blocked_aside: '0.000', reorder_level: null, ...more });
const screws = (onHand: string, more: Row = {}) => room(7000, SCREW, onHand, more);
const jars = (onHand: string, more: Row = {}) => room(7100, JAM, onHand, more);
const change = (table: string, id: number, set: Record<string, unknown>, line = 'L1') => ({ op: 'update', table, line, key: { id }, set }) as Rows[number];
const newLevel = (label: string, stock: number, of: number, to: Row, more: Record<string, unknown> = {}) =>
  ({ op: 'insert', table: 'levels', label, line: 'L1', values: { stock_point_id: stock, batch_id: of, spot_id: to['id'], spot_key: Number(to['id']), ...more } }) as Rows[number];
const refused = (reason: string, more: Record<string, unknown> = {}) => ({ rows: [], refusals: [{ line: 'L1', reason, ...more }] }) as Case['expect'];

const STOCK: Record<string, Row[]> = { places: [HERE], idle: [], batches: [LOOSE], reasons: [], open: [], spots: [] };
const ask = (action: string, item: Row, inputs: Record<string, unknown>, reads: Record<string, Row[]>, more = {}) =>
  call({ action, lines: [lineFor('L1', { item: item['id'] as number, ...inputs } as never)], reads: { ...STOCK, items: [item], ...reads }, ...more });

/** Moved inside the store room, as Inventory's own page asks for it. */
const move = (item: Row, inputs: Record<string, unknown>, reads: Record<string, Row[]>) => ask('transfer', item, { quantity: 5, from: PLACE.back, to: PLACE.back, strict: true, ...inputs }, reads);
/** The two halves of a move. */
const pair = (n: number, out: number, into: number | { '@row': string }, qty: string, cost = '3.1000') => [
  movement('L1', out, 'moved_out', `-${qty}`, cost, {}, `o${String(n)}:L1`),
  movement('L1', into, 'moved_in', qty, cost, { pair_id: { '@row': `o${String(n)}:L1` } }),
];

const floor = (action: string, inputs: Record<string, unknown>, reads: Record<string, Row[]>, more = {}) => call({ ledger: 'floor', action, lines: [lineFor('L1', inputs as never)], reads, ...more });
const ON = (of: Row | null) => ({ lies_in_id: of?.['id'] ?? null, area: of?.['area'] ?? null, walk: of?.['walk'] ?? null, first: of?.['first'] ?? false });
/** A level on the pallet, and the line of its move that brings it, as the floor ledger reads them. */
const lies = (of: number, qty: string): Row => ({ id: of * 100, spot_id: 810, item_id: 71, batch_id: of, place_id: PLACE.back, qty });
const brings = (of: number, qty: string): Row => ({ id: of, pallet_move_id: 1, item_id: 71, batch_id: of, place_id: PLACE.back, to_place_id: PLACE.shop, from_spot_id: 810, to_spot_id: 810, qty });
/** A movement a round wrote, and what gives it back. */
const wrote = (at: number, kind: string, qty: string, spot: number | null, of = 700, stock = 7000): Row => ({ id: 1, level_id: at, stock_point_id: stock, item_id: stock === 7000 ? 70 : 71, place_id: PLACE.back, batch_id: of, spot_id: spot, kind, qty, unit_cost: '3.1000', by_app: 'shop', source_table: null, source_row: null });
const undo = (action: string, item: Row, movements: Row[], reads: Record<string, Row[]>) => ask(action, item, { quantity: 1, place: PLACE.back, from: PLACE.shop, to: PLACE.back }, reads, { phase: 'reverse', written: { movements } });
const undone = (at: number | { '@row': string }, kind: string, qty: string) => movement('L1', at, kind, qty, '3.1000', { reverses_id: 1 });
const PIECE: Row = { id: 900, item_id: 70, number: 'SN1', batch_code: null, state: 'here' };
const number = (action: string, inputs: Record<string, unknown>, known: Row[], more = {}) => floor(action, { item: 70, number: 'SN1', ...inputs }, { items: [SCREW], known }, more);
const AT = '2026-10-01T09:00:00.000Z';
const LEFT = { left_at: AT, out_app: 'shop', out_table: null, out_row: null };
/** The steps of a piece as its row keeps them, the newest first: `+3` it came in by row 3, `-4` it left by row 4; with `!` where the app names its paper. */
const steps = (...all: string[]): string => JSON.stringify({ steps: all.map((one) => [one.slice(0, 1), '20261001090000000', 'shop:things', one.slice(1).replace('!', ''), ...(one.endsWith('!') ? [1] : [])]) });
const CLIENT = { table: 'shop:clients', row: '5' };

/** A line of a count of screws posted, with the other sheets open for its level. */
const sheetPosted = (line: Row, holds: string, others: Row[], of: Row, sheets: Row[] = [{ id: 71, status: 'open' }, { id: 72, status: 'cancelled' }]) =>
  call({
    action: 'count',
    source: { table: 'inventory:count_lines', row: '701' },
    lines: [lineFor('L1', {})],
    reads: { ...STOCK, line: [{ id: 701, count_id: 70, level_id: 70001, stock_point_id: 7000, item_id: 70, status: 'posted', counted_at: AT, unit_cost: '3.1000', ...line }], sheet: [{ id: 70, reason_id: null, status: 'posting' }, ...sheets], level: [on(of, level(70001, screws(holds), LOOSE, holds))], beside: [on(of, level(70001, screws(holds), LOOSE, holds))], items: [SCREW], points: [screws(holds)], spots: [of], others },
  });

export const SHELF_CASES: Case[] = [
  // ── put away and moved ──────────────────────────────────────────────────────
  {
    name: 'F1 · put away: what lies nowhere yet goes onto a shelf, on a level of its own',
    input: move(SCREW, { to_spot: 801 }, { points: [screws('12.000')], levels: [off(level(70001, screws('12.000'), LOOSE, '12.000'))], spots: [A1] }),
    expect: { rows: [newLevel('l:p7000:700:801', 7000, 700, A1), ...pair(1, 70001, { '@row': 'l:p7000:700:801' }, '5.000')] },
  },
  {
    name: 'F2 · from shelf to shelf, onto what lies there already',
    input: move(SCREW, { from_spot: 801, to_spot: 802 }, { points: [screws('12.000')], levels: [on(A1, level(70001, screws('12.000'), LOOSE, '8.000')), on(A2, level(70002, screws('12.000'), LOOSE, '4.000'))], spots: [A1, A2] }),
    expect: { rows: pair(1, 70001, 70002, '5.000') },
  },
  {
    name: 'F3 · more than the shelf holds: refused, with what it holds, however much lies elsewhere in the place',
    input: move(SCREW, { from_spot: 801, to_spot: 802 }, { points: [screws('12.000')], levels: [on(A1, level(70001, screws('12.000'), LOOSE, '3.000')), on(A2, level(70002, screws('12.000'), LOOSE, '9.000'))], spots: [A1, A2] }),
    expect: refused('out-of-stock', { left: '3', item: SCREW.name }),
  },
  {
    name: 'F4 · onto the shelf it lies on: no move',
    input: move(SCREW, { from_spot: 801, to_spot: 801 }, { points: [screws('12.000')], levels: [on(A1, level(70001, screws('12.000'), LOOSE, '12.000'))], spots: [A1] }),
    expect: refused('not-allowed', { item: SCREW.name }),
  },
  {
    name: 'F5 · set aside for a job without a batch: the goods may still change shelf, the job is covered in the place',
    input: move(SCREW, { from_spot: 801, to_spot: 802, quantity: 12 }, { points: [screws('12.000', { reserved: '10.000', set_aside: '10.000', available: '2.000' })], levels: [on(A1, level(70001, screws('12.000'), LOOSE, '12.000')), on(A2, level(70002, screws('12.000'), LOOSE, '0.000'))], spots: [A1, A2] }),
    expect: { rows: pair(1, 70001, 70002, '12.000') },
  },
  {
    name: 'F6 · set aside by its batch: those jars stay on their shelf, the others may go',
    input: move(JAM, { batch: 711, from_spot: 801, to_spot: 802, quantity: 7 }, { points: [jars('10.000', { reserved: '4.000', set_aside: '4.000', available: '6.000' })], batches: [LOOSE_JAM], levels: [on(A1, level(71001, jars('10.000'), EARLY, '10.000'), { set_aside: '4.000' })], spots: [A1, A2] }),
    expect: refused('out-of-stock', { left: '6', item: JAM.name }),
  },
  {
    name: 'F7 · stopped goods stay stopped on the next shelf',
    input: move(JAM, { batch: 711, from_spot: 801, to_spot: 802 }, { points: [jars('10.000', { blocked: '10.000', available: '0.000' })], batches: [LOOSE_JAM], levels: [on(A1, level(71001, jars('10.000'), EARLY, '10.000'), { held_back: true })], spots: [A1, A2] }),
    expect: { rows: [newLevel('l:p7100:711:802', 7100, 711, A2, { held_back: true }), ...pair(1, 71001, { '@row': 'l:p7100:711:802' }, '5.000')] },
  },
  {
    name: 'F8 · a shelf that is gone, or of another place, takes nothing',
    input: move(SCREW, { to_spot: 802 }, { points: [screws('12.000')], levels: [off(level(70001, screws('12.000'), LOOSE, '12.000'))], spots: [{ ...A2, state: 'gone' }] }),
    expect: refused('not-allowed', { item: SCREW.name }),
  },
  {
    name: 'F9 · to another place, from wherever it lies: off the first shelf on the way, and not put away there',
    input: ask('transfer', SCREW, { quantity: 6, from: PLACE.back, to: PLACE.shop }, { places: [HERE, SHOP], points: [screws('12.000'), point(7001, SCREW, PLACE.shop, '0.000')], levels: [on(A2, level(70002, screws('12.000'), LOOSE, '8.000')), on(A1, level(70001, screws('12.000'), LOOSE, '4.000')), off(level(70009, point(7001, SCREW, PLACE.shop, '0.000'), LOOSE, '0.000'))] }),
    expect: { rows: [...pair(1, 70001, 70009, '4.000'), ...pair(2, 70002, 70009, '2.000')] },
  },
  {
    name: 'F10 · a pallet carried to another place takes its goods along: it stands there already, its goods are still in the old one',
    input: ask('transfer', JAM, { quantity: 10, batch: 711, from: PLACE.back, to: PLACE.shop, from_spot: 810, to_spot: 810, strict: true }, { places: [HERE, SHOP], batches: [LOOSE_JAM], points: [jars('10.000'), point(7101, JAM, PLACE.shop, '0.000')], levels: [on(PALLET, level(71001, jars('10.000'), EARLY, '10.000'))], spots: [THERE] }),
    expect: { rows: [newLevel('l:p7101:711:810', 7101, 711, PALLET), ...pair(1, 71001, { '@row': 'l:p7101:711:810' }, '10.000')] },
  },

  // ── taken, set aside, brought in ────────────────────────────────────────────
  {
    name: 'F11 · taken by itself: the earliest date first, and of one batch the shelf marked for it, then in walking order, last what is not put away',
    input: ask('use-item', JAM, { quantity: 12, kind: 'used' }, {
      batches: [LOOSE_JAM],
      points: [jars('17.000')],
      levels: [off(level(71001, jars('17.000'), EARLY, '3.000')), on(A2, level(71002, jars('17.000'), EARLY, '3.000')), on(A1, level(71003, jars('17.000'), EARLY, '3.000')), on(PICK, level(71004, jars('17.000'), EARLY, '2.000')), on(PICK, level(71005, jars('17.000'), LATE, '6.000'))],
    }),
    expect: { rows: [movement('L1', 71004, 'used', '-2.000', '3.1000'), movement('L1', 71003, 'used', '-3.000', '3.1000'), movement('L1', 71002, 'used', '-3.000', '3.1000'), movement('L1', 71001, 'used', '-3.000', '3.1000'), movement('L1', 71005, 'used', '-1.000', '3.1000')] },
  },
  {
    name: 'F12 · more than there is: the shelves go to nothing, and only what lies nowhere goes below it',
    input: ask('use-item', SCREW, { quantity: 9, kind: 'used' }, { points: [screws('6.000')], levels: [on(A1, level(70001, screws('6.000'), LOOSE, '6.000')), off(level(70002, screws('6.000'), LOOSE, '0.000'))] }),
    expect: { rows: [movement('L1', 70001, 'used', '-6.000', '3.1000'), movement('L1', 70002, 'used', '-3.000', '3.1000'), change('stock_points', 7000, { needs_count: true })], notes: [{ line: 'L1', note: 'short', item: SCREW.name }] },
  },
  {
    name: 'F13 · from a shelf an app names that is gone: the work stands, taken as it lies, and somebody is told',
    input: ask('use-item', SCREW, { quantity: 2, kind: 'used', spot: 802 }, { points: [screws('6.000')], levels: [on(A1, level(70001, screws('6.000'), LOOSE, '6.000'))], spots: [{ ...A2, state: 'gone' }] }),
    expect: { rows: [movement('L1', 70001, 'used', '-2.000', '3.1000')], notes: [{ line: 'L1', note: 'to-check', item: SCREW.name }] },
  },
  {
    name: 'F14 · set aside from one batch that lies on two shelves: a piece for each',
    input: ask('hold-item', JAM, { quantity: 8, batch: 711, for: 'J-9', place: PLACE.back }, { batches: [LOOSE_JAM], points: [jars('10.000')], levels: [on(A1, level(71001, jars('10.000'), EARLY, '6.000')), on(A2, level(71002, jars('10.000'), EARLY, '4.000'))] }, { phase: 'reserve' }),
    expect: {
      rows: ([['6.000', 71001, { label: 'h:L1' }, { part_of_id: undefined }], ['2.000', 71002, {}, { part_of_id: { '@row': 'h:L1' } }]] as const).map(([qty, on_, label, more]) => {
        const first = 'label' in label;
        const values: Record<string, unknown> = { stock_point_id: 7100, qty, aside_qty: qty, item_id: 71, item_name: JAM.name, place_id: PLACE.back, place_name: 'Back room', state: 'held', aside: true, wanted: first ? '8.000' : qty, got: first ? '8.000' : qty, by_app: 'shop', held_table: 'shop:things', held_row: '1', source_table: 'shop:things', source_row: '1', for_label: 'J-9', waits: false, level_id: on_ };
        if (more.part_of_id !== undefined) values['part_of_id'] = more.part_of_id;
        return { op: 'insert', table: 'reservations', ...label, line: 'L1', values };
      }) as Rows,
    },
  },
  {
    name: 'F15 · a delivery straight onto a shelf; a second shelf of a batch that is stopped in this place is stopped as well',
    input: ask('receive', JAM, { quantity: 6, cost: '3.1000', guessed: 0, batch_code: 'E1', place: PLACE.back, spot: 802, unnamed: '-', kind: 'delivery' }, { batches: [EARLY], points: [jars('4.000', { blocked: '4.000', available: '0.000' })], levels: [on(A1, level(71001, jars('4.000'), EARLY, '4.000'), { held_back: true })], spots: [A2] }),
    expect: { rows: [newLevel('l:p7100:711:802', 7100, 711, A2, { held_back: true }), movement('L1', { '@row': 'l:p7100:711:802' }, 'received', '6.000', '3.1000')] },
  },

  // ── counted without a sheet ─────────────────────────────────────────────────
  {
    name: 'F16 · found where nobody expected it: a level there, and only what was found is booked',
    input: ask('count-item', JAM, { place: PLACE.back, batch_code: 'E1', spot: 802, counted: 3, seen: 0, unnamed: '-' }, { batches: [EARLY], points: [jars('4.000')], levels: [on(A1, level(71001, jars('4.000'), EARLY, '4.000'))], spots: [A2] }),
    expect: { rows: [newLevel('l:p7100:711:802', 7100, 711, A2), movement('L1', { '@row': 'l:p7100:711:802' }, 'adjusted', '3.000', '3.1000'), change('stock_points', 7100, { last_counted_at: '2026-10-01T09:00:00.000Z' })] },
  },
  {
    name: 'F17 · fewer than the books said, and some sold since: the shelf stops at nothing and the place is counted again',
    input: ask('count-item', SCREW, { place: PLACE.back, spot: 801, counted: 2, seen: 9, unnamed: '-' }, { points: [screws('5.000')], levels: [on(A1, level(70001, screws('5.000'), LOOSE, '5.000'))], spots: [A1] }),
    expect: { rows: [movement('L1', 70001, 'adjusted', '-5.000', '3.1000'), change('stock_points', 7000, { needs_count: true, last_counted_at: '2026-10-01T09:00:00.000Z' })], notes: [{ line: 'L1', note: 'to-check', item: SCREW.name }] },
  },

  // ── pallets ─────────────────────────────────────────────────────────────────
  {
    name: 'F18 · a new pallet on a shelf takes over its turn when picking',
    input: floor('new-pallet', { code: 'P-0007', place: PLACE.back, lies_in: 803 }, { places: [HERE], shelf: [PICK], there: [] }),
    expect: { rows: [{ op: 'insert', table: 'spots', line: 'L1', values: { place_id: PLACE.back, code: 'P-0007', kind: 'pallet', ...ON(PICK) } }] as Rows },
  },
  {
    name: 'F19 · its label is in use there',
    input: floor('new-pallet', { code: 'P-0007', place: PLACE.back }, { places: [HERE], shelf: [], there: [PALLET] }),
    expect: refused('number-known', { item: 'P-0007' }),
  },
  {
    name: 'F20 · a pallet never stands on another pallet',
    input: floor('move-pallet', { pallet: 810, to: 811 }, { pallet: [PALLET], shelf: [{ ...PALLET, id: 811, code: 'P-0008' }], there: [], goods: [] }),
    expect: refused('not-allowed', { item: 'P-0007' }),
  },
  {
    name: 'F21 · moved to a shelf of another place: the pallet is there now',
    input: floor('move-pallet', { pallet: 810, place: PLACE.shop, to: 850 }, { pallet: [PALLET], shelf: [shelf(850, 'S-1', { place_id: PLACE.shop, area: 'Hall 2' })], there: [PALLET], goods: [] }),
    expect: { rows: [change('spots', 810, { lies_in_id: 850, area: 'Hall 2', walk: null, first: false, place_id: PLACE.shop })] },
  },
  {
    name: 'F22 · with goods on it, a pallet is not gone',
    input: floor('move-pallet', { pallet: 810, gone: true }, { pallet: [PALLET], shelf: [], there: [], goods: [{ id: 71001, spot_id: 810 }] }),
    expect: refused('not-allowed', { item: 'P-0007' }),
  },

  {
    name: 'F34 · carried to another place while something lies on it that its move does not bring: refused',
    input: floor('move-pallet', { pallet: 810, place: PLACE.shop }, { pallet: [PALLET], shelf: [], there: [PALLET], goods: [lies(711, '10.000')], brings: [] }),
    expect: refused('not-allowed', { item: 'P-0007' }),
  },
  {
    name: 'F35 · with a line for each batch on it, all of it',
    input: floor('move-pallet', { pallet: 810, from: PLACE.back, place: PLACE.shop }, { pallet: [PALLET], shelf: [], there: [PALLET], goods: [lies(711, '10.000'), lies(710, '2.000')], brings: [brings(711, '10.000'), brings(710, '2.000')] }),
    expect: { rows: [change('spots', 810, { ...ON(null), place_id: PLACE.shop })] },
  },
  {
    name: 'F36 · with less than lies on it by now',
    input: floor('move-pallet', { pallet: 810, from: PLACE.back, place: PLACE.shop }, { pallet: [PALLET], shelf: [], there: [PALLET], goods: [lies(711, '14.000')], brings: [brings(711, '10.000')] }),
    expect: refused('not-allowed', { item: 'P-0007' }),
  },
  {
    name: 'F57 · a line may leave the batch out where one of its item lies there',
    input: floor('move-pallet', { pallet: 810, from: PLACE.back, place: PLACE.shop }, { pallet: [PALLET], shelf: [], there: [PALLET], goods: [lies(711, '10.000')], brings: [{ ...brings(711, '10.000'), batch_id: null }] }),
    expect: { rows: [change('spots', 810, { ...ON(null), place_id: PLACE.shop })] },
  },
  {
    name: 'F58 · and has to name it where two lie there',
    input: floor('move-pallet', { pallet: 810, from: PLACE.back, place: PLACE.shop }, { pallet: [PALLET], shelf: [], there: [PALLET], goods: [lies(711, '10.000'), lies(710, '2.000')], brings: [{ ...brings(711, '12.000'), batch_id: null }] }),
    expect: refused('not-allowed', { item: 'P-0007' }),
  },
  {
    name: 'F37 · from a place it does not stand in',
    input: floor('move-pallet', { pallet: 810, from: PLACE.linen, place: PLACE.shop }, { pallet: [PALLET], shelf: [], there: [PALLET], goods: [], brings: [] }),
    expect: refused('not-allowed', { item: 'P-0007' }),
  },
  {
    name: 'F38 · its goods never go to another place without it',
    input: ask('transfer', JAM, { quantity: 10, batch: 711, from: PLACE.back, to: PLACE.shop, from_spot: 810, to_spot: 810, strict: true }, { places: [HERE, SHOP], batches: [LOOSE_JAM], points: [jars('10.000'), point(7101, JAM, PLACE.shop, '0.000')], levels: [on(PALLET, level(71001, jars('10.000'), EARLY, '10.000'))], spots: [PALLET] }),
    expect: refused('not-allowed', { item: JAM.name }),
  },
  {
    name: 'F39 · a shelf is taken out of use when nothing lies on it',
    input: floor('move-pallet', { pallet: 801, gone: true }, { pallet: [A1], shelf: [], there: [A1], goods: [], stands: [] }),
    expect: { rows: [change('spots', 801, { state: 'gone' })] },
  },
  {
    name: 'F40 · not while a pallet stands on it',
    input: floor('move-pallet', { pallet: 801, gone: true }, { pallet: [A1], shelf: [], there: [A1], goods: [], stands: [PALLET] }),
    expect: refused('not-allowed', { item: 'A-01' }),
  },
  {
    name: 'F41 · and is used again; it goes nowhere',
    input: floor('move-pallet', { pallet: 801 }, { pallet: [{ ...A1, state: 'gone' }], shelf: [], there: [A1], goods: [], stands: [] }),
    expect: { rows: [change('spots', 801, { state: 'in_use' })] },
  },
  {
    name: 'F42 · a fixed shelf is not carried to another place',
    input: floor('move-pallet', { pallet: 801, place: PLACE.shop }, { pallet: [A1], shelf: [], there: [A1], goods: [], stands: [] }),
    expect: refused('not-allowed', { item: 'A-01' }),
  },

  // ── undone after the goods were moved ───────────────────────────────────────
  {
    name: 'F43 · a sale off a pallet that was carried away since: the goods are back in the place they left, not put away',
    input: undo('use-item', SCREW, [wrote(70001, 'sold', '-5.000', 810)], { points: [screws('0.000')], levels: [], beside: [on(PALLET, level(70001, screws('0.000'), LOOSE, '0.000')), off(level(70002, screws('0.000'), LOOSE, '0.000'))], spots: [THERE] }),
    expect: { rows: [undone(70002, 'sold', '5.000')] },
  },
  {
    name: 'F44 · of a batch that lies nowhere else in the place: on a level of its own',
    input: undo('use-item', JAM, [wrote(71001, 'sold', '-5.000', 802, 711, 7100)], { points: [jars('0.000')], levels: [], beside: [on(A2, level(71001, jars('0.000'), EARLY, '0.000'))], spots: [{ ...A2, state: 'gone' }] }),
    expect: { rows: [{ op: 'insert', table: 'levels', label: 'l:p7100:711', line: 'L1', values: { stock_point_id: 7100, batch_id: 711 } } as Rows[number], undone({ '@row': 'l:p7100:711' }, 'sold', '5.000')] },
  },
  {
    name: 'F45 · off a shelf that is still in use: back onto it',
    input: undo('use-item', SCREW, [wrote(70001, 'sold', '-5.000', 801)], { points: [screws('0.000')], levels: [], beside: [on(A1, level(70001, screws('0.000'), LOOSE, '0.000'))], spots: [A1] }),
    expect: { rows: [undone(70001, 'sold', '5.000')] },
  },
  {
    name: 'F46 · goods moved here and put away since are taken from the shelves they lie on now',
    input: undo('transfer', SCREW, [wrote(70001, 'moved_in', '10.000', null)], { places: [HERE, SHOP], points: [screws('10.000')], levels: [on(A1, level(70002, screws('10.000'), LOOSE, '6.000')), on(A2, level(70003, screws('10.000'), LOOSE, '4.000'))], beside: [off(level(70001, screws('10.000'), LOOSE, '0.000')), on(A1, level(70002, screws('10.000'), LOOSE, '6.000')), on(A2, level(70003, screws('10.000'), LOOSE, '4.000'))], spots: [] }),
    expect: { rows: [undone(70003, 'moved_in', '-4.000'), undone(70002, 'moved_in', '-6.000')] },
  },
  {
    name: 'F47 · found on a shelf, and partly used since: no shelf goes below nothing',
    input: undo('count-item', SCREW, [wrote(70002, 'adjusted', '7.000', 801)], { points: [screws('3.000')], levels: [], beside: [off(level(70001, screws('3.000'), LOOSE, '0.000')), on(A1, level(70002, screws('3.000'), LOOSE, '3.000'))], spots: [A1] }),
    expect: { rows: [undone(70001, 'adjusted', '-4.000'), undone(70002, 'adjusted', '-3.000')] },
  },
  {
    name: 'F48 · found beside the list, and put there by somebody before the sheet is posted: not booked twice',
    input: ask('count-item', JAM, { place: PLACE.back, batch_code: 'E1', spot: 801, counted: 7, seen: 0, found: true, unnamed: '-' }, { batches: [EARLY], points: [jars('7.000')], levels: [on(A1, level(71001, jars('7.000'), EARLY, '7.000'))], spots: [A1] }),
    expect: { rows: [change('stock_points', 7100, { needs_count: true, last_counted_at: '2026-10-01T09:00:00.000Z' })], notes: [{ line: 'L1', note: 'to-check', item: JAM.name }] },
  },
  {
    name: 'F49 · a batch named on two shelves: what is set aside from it on the first is left there while the second has enough',
    input: ask('use-item', JAM, { quantity: 6, kind: 'used', batch: 711 }, { batches: [LOOSE_JAM], points: [jars('10.000', { reserved: '4.000', set_aside: '4.000', available: '6.000' })], levels: [on(A1, level(71001, jars('10.000'), EARLY, '4.000'), { set_aside: '4.000' }), on(A2, level(71002, jars('10.000'), EARLY, '6.000'))] }),
    expect: { rows: [movement('L1', 71002, 'used', '-6.000', '3.1000')] },
  },

  // ── numbers ─────────────────────────────────────────────────────────────────
  {
    name: 'F23 · a piece comes in by its number; an app names its paper only where it says so',
    input: number('number-in', { batch_code: 'B7' }, []),
    expect: { rows: [{ op: 'insert', table: 'serials', line: 'L1', values: { item_id: 70, number: 'SN1', batch_code: 'B7', state: 'here', came_at: AT, in_app: 'shop', in_table: null, in_row: null, trail: steps('+1') } }] as Rows },
  },
  { name: 'F24 · it is here already: refused', input: number('number-in', {}, [PIECE]), expect: refused('number-known', { item: 'SN1' }) },
  {
    name: 'F25 · it was gone and comes back: the same piece',
    input: number('number-in', { paper: true }, [{ ...PIECE, state: 'gone', trail: steps('-9', '+8') }]),
    expect: { rows: [change('serials', 900, { state: 'here', came_at: AT, in_app: 'shop', in_table: 'shop:things', in_row: '1', trail: steps('+1!', '-9', '+8') })] },
  },
  { name: 'F26 · it leaves', input: number('number-out', {}, [{ ...PIECE, trail: steps('+8') }]), expect: { rows: [change('serials', 900, { state: 'gone', ...LEFT, trail: steps('-1', '+8') })] } },
  {
    name: 'F27 · a number nobody booked in: work that is done stands, and is told',
    input: number('number-out', {}, []),
    expect: { rows: [{ op: 'insert', table: 'serials', line: 'L1', values: { item_id: 70, number: 'SN1', batch_code: null, state: 'never_in', ...LEFT, trail: steps('-1') } }] as Rows, notes: [{ line: 'L1', note: 'number-unknown', item: 'SN1' }] as never },
  },
  { name: 'F28 · on Inventory\'s own page it is refused', input: number('number-out', { strict: true }, []), expect: refused('number-unknown', { item: 'SN1' }) },
  {
    name: 'F50 · handed over in another spelling, it would be another piece: refused',
    input: number('number-out', { number: 'sn-1' }, []),
    expect: refused('not-allowed', { item: 'sn-1' }),
  },
  {
    name: 'F51 · its coming back undone: gone, as it was, and when it left stays said',
    input: number('number-in', {}, [{ ...PIECE, trail: steps('+1', '-9', '+8') }], { phase: 'reverse' }),
    expect: { rows: [change('serials', 900, { state: 'gone', came_at: AT, in_app: 'shop', in_table: null, in_row: null, trail: steps('-9', '+8') })] },
  },
  {
    name: 'F52 · gone already, and named again: told, the first leaving stands, and the second is kept',
    input: number('number-out', {}, [{ ...PIECE, state: 'gone', trail: steps('-9!', '+8') }]),
    expect: { rows: [change('serials', 900, { state: 'gone', left_at: AT, out_app: 'shop', out_table: 'shop:things', out_row: '9', trail: steps('-1', '-9!', '+8') })], notes: [{ line: 'L1', note: 'number-unknown', item: 'SN1' }] as never },
  },
  {
    name: 'F53 · and that second paper undone brings nothing back',
    input: number('number-out', { paper: true }, [{ ...PIECE, state: 'gone', trail: steps('-1!', '-9!', '+8') }], { phase: 'reverse' }),
    expect: { rows: [change('serials', 900, { state: 'gone', left_at: AT, out_app: 'shop', out_table: 'shop:things', out_row: '9', trail: steps('-9!', '+8') })] },
  },
  {
    name: 'F59 · a row that wrote no step takes none out',
    input: number('number-out', {}, [{ ...PIECE, state: 'gone', trail: steps('-9', '+8') }], { phase: 'reverse' }),
    expect: { rows: [] },
  },
  {
    name: 'F60 · the row it left by undone: it is here again',
    input: number('number-out', {}, [{ ...PIECE, state: 'gone', trail: steps('-1', '+8') }], { phase: 'reverse' }),
    expect: { rows: [change('serials', 900, { state: 'here', left_at: null, out_app: null, out_table: null, out_row: null, trail: steps('+8') })] },
  },
  {
    name: 'F61 · an old delivery undone after the piece left and came back with another: it stays here',
    input: number('number-in', {}, [{ ...PIECE, trail: steps('+8', '-9', '+1') }], { phase: 'reverse' }),
    expect: { rows: [change('serials', 900, { state: 'here', came_at: AT, in_app: 'shop', in_table: null, in_row: null, trail: steps('+8', '-9') })] },
  },

  // ── counts that come late ───────────────────────────────────────────────────
  {
    name: 'F62 · counted on a pallet that was carried to another place since: what there was more went along, and nothing is booked here',
    input: sheetPosted({ counted: '12.000', qty_when_counted: '10.000' }, '0.000', [], { ...PALLET, place_id: PLACE.shop }),
    expect: { rows: [change('stock_points', 7000, { needs_count: true, last_counted_at: AT })], notes: [{ line: 'L1', note: 'to-check' }] as never },
  },
  {
    name: 'F63 · two sheets open for one shelf: what the first books, the books would have said when the second was counted',
    input: sheetPosted({ counted: '12.000', qty_when_counted: '10.000' }, '10.000', [{ id: 702, count_id: 71, level_id: 70001, status: 'open', counted: '12.000', qty_when_counted: '10.000' }, { id: 703, count_id: 71, level_id: 70001, status: 'open', counted: null, qty_when_counted: null }], A1),
    expect: { rows: [movement('L1', 70001, 'adjusted', '2.000', '3.1000'), change('count_lines', 702, { qty_when_counted: '12.000' }), change('stock_points', 7000, { needs_count: false, last_counted_at: AT })] },
  },
  {
    name: 'F66 · a cancelled sheet is not told, nor in what order they were read: its lines take no change',
    input: sheetPosted({ counted: '12.000', qty_when_counted: '10.000' }, '10.000', [{ id: 705, count_id: 71, level_id: 70001, status: 'open', counted: '9.000', qty_when_counted: '10.000' }, { id: 704, count_id: 72, level_id: 70001, status: 'open', counted: '12.000', qty_when_counted: '10.000' }, { id: 702, count_id: 71, level_id: 70001, status: 'open', counted: '12.000', qty_when_counted: '10.000' }], A1),
    expect: { rows: [movement('L1', 70001, 'adjusted', '2.000', '3.1000'), change('count_lines', 702, { qty_when_counted: '12.000' }), change('count_lines', 705, { qty_when_counted: '12.000' }), change('stock_points', 7000, { needs_count: false, last_counted_at: AT })] },
  },
  {
    name: 'F67 · the shelf taken out of use since: booked in the place, not put away, and the second sheet is told as well',
    input: sheetPosted({ counted: '12.000', qty_when_counted: '10.000' }, '0.000', [{ id: 702, count_id: 71, level_id: 70001, status: 'open', counted: '12.000', qty_when_counted: '10.000' }], { ...A1, state: 'gone' }),
    expect: {
      rows: [
        { op: 'insert', table: 'levels', label: 'l:p7000:700', line: 'L1', values: { stock_point_id: 7000, batch_id: 700 } } as Rows[number],
        movement('L1', { '@row': 'l:p7000:700' }, 'adjusted', '2.000', '3.1000'),
        change('count_lines', 702, { qty_when_counted: '12.000' }),
        change('stock_points', 7000, { needs_count: true, last_counted_at: AT }),
      ],
      notes: [{ line: 'L1', note: 'to-check' }] as never,
    },
  },
  {
    name: 'F64 · the first undone: the second is told that too',
    input: { ...sheetPosted({ counted: '12.000', qty_when_counted: '10.000', status: 'reversed' }, '12.000', [{ id: 702, count_id: 71, level_id: 70001, status: 'open', counted: '12.000', qty_when_counted: '12.000' }], A1), phase: 'reverse', written: { movements: [wrote(70001, 'adjusted', '2.000', 801)] } },
    expect: { rows: [undone(70001, 'adjusted', '-2.000'), change('count_lines', 702, { qty_when_counted: '10.000' }), change('stock_points', 7000, { needs_count: true })] },
  },

  // ── goods of somebody else ──────────────────────────────────────────────────
  {
    name: 'F29 · set aside by an app that does not know whose they are: refused',
    input: ask('hold-item', CRATE, { quantity: 1, place: PLACE.back }, { points: [room(7200, CRATE, '4.000')], levels: [off(level(72001, room(7200, CRATE, '4.000'), batch(720, CRATE, '-', null, true), '4.000'))] }, { phase: 'reserve' }),
    expect: refused('not-ours', { left: '0', item: CRATE.name }),
  },
  {
    name: 'F30 · brought by their owner: on the shelf, and worth nothing here whatever a paper says',
    input: ask('receive', CRATE, { quantity: 3, cost: '9.0000', guessed: 1, place: PLACE.back, theirs: true, unnamed: '-', kind: 'delivery' }, { points: [room(7200, CRATE, '4.000')], batches: [batch(720, CRATE, '-', null, true)], levels: [off(level(72001, room(7200, CRATE, '4.000'), batch(720, CRATE, '-', null, true), '4.000'))] }),
    expect: { rows: [movement('L1', 72001, 'received', '3.000', '0.0000')] },
  },
  {
    name: 'F54 · bought once, somebody else\'s now: what was paid is forgotten with the first that comes in',
    input: ask('count-item', { ...CRATE, cost_avg: '3.0000' }, { place: PLACE.back, counted: 3, seen: 0, unnamed: '-' }, { points: [room(7200, CRATE, '0.000')], batches: [batch(720, CRATE, '-', null, true)], levels: [off(level(72001, room(7200, CRATE, '0.000'), batch(720, CRATE, '-', null, true), '0.000'))] }),
    expect: { rows: [movement('L1', 72001, 'adjusted', '3.000', '0.0000'), change('items', 72, { cost_avg: '0.0000' }), change('stock_points', 7200, { cost_avg: '0.0000' }), change('stock_points', 7200, { last_counted_at: '2026-10-01T09:00:00.000Z' })] },
  },
  {
    name: 'F65 · found in a place that never held it: worth nothing there from the start',
    input: ask('count-item', { ...CRATE, cost_avg: '3.0000' }, { place: PLACE.back, counted: 3, seen: 0, unnamed: '-' }, { points: [], batches: [batch(720, CRATE, '-', null, true)], levels: [] }),
    expect: {
      rows: [
        { op: 'insert', table: 'stock_points', label: 'p:72:3', line: 'L1', values: { item_id: 72, place_id: PLACE.back, cost_avg: '0.0000' } },
        { op: 'insert', table: 'levels', label: 'l:p:72:3:720', line: 'L1', values: { stock_point_id: { '@row': 'p:72:3' }, batch_id: 720 } },
        movement('L1', { '@row': 'l:p:72:3:720' }, 'adjusted', '3.000', '0.0000'),
        change('items', 72, { cost_avg: '0.0000' }),
      ] as Rows,
    },
  },
  {
    name: 'F55 · a shop that asks is told that there is none',
    input: ask('use-item', CRATE, { quantity: 1 }, { points: [room(7200, CRATE, '4.000')], levels: [off(level(72001, room(7200, CRATE, '4.000'), batch(720, CRATE, '-', null, true), '4.000'))] }, { mode: 'words', origin: 'public' }),
    expect: { words: [{ line: 'L1', state: 'out', left: '0', exact: '0', after: '0', cause: 'stock' }] },
  },
  {
    name: 'F56 · and a customer who takes it all the same is refused',
    input: ask('use-item', CRATE, { quantity: 1, kind: 'sold' }, { points: [room(7200, CRATE, '4.000')], levels: [off(level(72001, room(7200, CRATE, '4.000'), batch(720, CRATE, '-', null, true), '4.000'))] }, { origin: 'public' }),
    expect: refused('out-of-stock', { left: '0', item: CRATE.name }),
  },
  { name: 'F31 · never made here', input: ask('make', CRATE, { quantity: 3, cost: '9.0000', place: PLACE.back, unnamed: '-' }, { points: [], levels: [] }), expect: refused('not-ours', { item: CRATE.name }) },
  {
    name: 'F32 · an owner by the app\'s own row, once; a new name replaces the old one',
    input: floor('owner', { who: CLIENT, name: 'Holm & Sons' }, { owners: [{ id: 40, name: 'Holm', source_table: CLIENT.table, source_row: CLIENT.row }] }),
    expect: { rows: [change('owners', 40, { name: 'Holm & Sons' })] },
  },
  {
    name: 'F33 · an item made for a client\'s article: theirs, under their own number, asking for its pieces',
    input: call({ action: 'adopt', lines: [lineFor('L1', { what: { table: 'shop:articles', row: '3' }, name: 'Pump head', source: 'theirs', owner: CLIENT, owner_number: '100', asks_number: 'in_out', unit: 'KG' } as never)], reads: { links: [], unit: [{ id: 1, code: 'each' }], units: [{ id: 9, code: 'kg' }], owners: [{ id: 40, name: 'Holm', source_table: CLIENT.table, source_row: CLIENT.row }] } }),
    expect: {
      rows: [
        { op: 'insert', table: 'items', label: 'i:L1', line: 'L1', values: { name: 'Pump head', unit_id: 9, source: 'theirs', asks_number: 'in_out', owner_id: 40, owner_number: '100' } },
        { op: 'insert', table: 'links', line: 'L1', values: { source_table: 'shop:articles', source_row: '3', kind: 'item', item_id: { '@row': 'i:L1' }, qty: '1.000', per: 'unit', action: 'use' } },
      ] as Rows,
    },
  },
];

