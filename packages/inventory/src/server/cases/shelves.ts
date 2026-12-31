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
const PIECE: Row = { id: 900, item_id: 70, number: 'SN1', batch_code: null, state: 'here' };
const number = (action: string, inputs: Record<string, unknown>, known: Row[], more = {}) => floor(action, { item: 70, number: 'SN1', ...inputs }, { items: [SCREW], known }, more);
const LEFT = { left_at: '2026-10-01T09:00:00.000Z', out_app: 'shop', out_table: null, out_row: null };
const CLIENT = { table: 'shop:clients', row: '5' };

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
    name: 'F10 · a pallet carried to another place takes its goods along, though the books still see it in the old one',
    input: ask('transfer', JAM, { quantity: 10, batch: 711, from: PLACE.back, to: PLACE.shop, from_spot: 810, to_spot: 810, strict: true }, { places: [HERE, SHOP], batches: [LOOSE_JAM], points: [jars('10.000'), point(7101, JAM, PLACE.shop, '0.000')], levels: [on(PALLET, level(71001, jars('10.000'), EARLY, '10.000'))], spots: [PALLET] }),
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

  // ── numbers ─────────────────────────────────────────────────────────────────
  {
    name: 'F23 · a piece comes in by its number; an app names its paper only where it says so',
    input: number('number-in', { batch_code: 'B7' }, []),
    expect: { rows: [{ op: 'insert', table: 'serials', line: 'L1', values: { item_id: 70, number: 'SN1', batch_code: 'B7', state: 'here', came_at: '2026-10-01T09:00:00.000Z', in_app: 'shop', in_table: null, in_row: null } }] as Rows },
  },
  { name: 'F24 · it is here already: refused', input: number('number-in', {}, [PIECE]), expect: refused('number-known', { item: 'SN1' }) },
  {
    name: 'F25 · it was gone and comes back: the same piece',
    input: number('number-in', { paper: true }, [{ ...PIECE, state: 'gone' }]),
    expect: { rows: [change('serials', 900, { state: 'here', came_at: '2026-10-01T09:00:00.000Z', in_app: 'shop', in_table: 'shop:things', in_row: '1', left_at: null, out_app: null, out_table: null, out_row: null })] },
  },
  { name: 'F26 · it leaves', input: number('number-out', {}, [PIECE]), expect: { rows: [change('serials', 900, { state: 'gone', ...LEFT })] } },
  {
    name: 'F27 · a number nobody booked in: work that is done stands, and is told',
    input: number('number-out', {}, []),
    expect: { rows: [{ op: 'insert', table: 'serials', line: 'L1', values: { item_id: 70, number: 'SN1', batch_code: null, state: 'never_in', ...LEFT } }] as Rows, notes: [{ line: 'L1', note: 'number-unknown', item: 'SN1' }] as never },
  },
  { name: 'F28 · on Inventory\'s own page it is refused', input: number('number-out', { strict: true }, []), expect: refused('number-unknown', { item: 'SN1' }) },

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

