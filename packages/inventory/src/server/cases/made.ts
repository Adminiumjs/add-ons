/**
 * MADE HERE, TAKEN FOR A JOB, STOPPED — the worked examples.
 *
 * A mustard kept by batch: the kitchen makes it, a job takes a part of what it
 * set aside, and a batch is stopped and let go.
 */

import type { PostingOutput } from '@adminium/add-on-contracts';

import { batch, call, type Case, ITEMS, level, lineFor, movement, PLACE, point } from './world.ts';

type Row = ReturnType<typeof point>;
const MUSTARD = { ...ITEMS.tote, id: 60, name: 'Mustard, 200 ml', tracks_batches: true };
const A = { ...batch(601, MUSTARD, 'A', '2026-12-01'), state: 'clear', state_note: null };
const B = { ...batch(602, MUSTARD, 'B', '2026-12-24'), state: 'clear', state_note: null };
const STOPPED = { ...A, state: 'blocked', state_note: 'Glass in one jar' };
const jars = (onHand: string, more: Row = {}) => point(600, MUSTARD, PLACE.back, onHand, { item_name: MUSTARD.name, place_name: 'Back room', set_aside: '0.000', blocked: '0.000', reorder_level: null, reorder_paused: false, ...more });
const BACK = [{ id: PLACE.back, name: 'Back room' }];
const at = (id: number, of: Row, qty: string, more: Row = {}): Row => ({ ...level(id, jars('0.000'), of, qty), set_aside: '0.000', held_back: false, ...more });
const hold = (id: number, state: string, qty: string, more: Row = {}): Row => ({
  id, stock_point_id: 600, item_id: 60, qty, state, aside: true, waits: true, wanted: qty, got: state === 'held' ? qty : '0.000', taken: '0.000', for_label: `J-${String(id)}`, source_table: 'shop:things', source_row: String(id), level_id: null, part_of_id: null, for_receipt_id: null, po_line_id: null, expected_on: null, receipt_id: 9000 + id, ...more,
});
const change = (table: string, id: number, set: Record<string, unknown>, line = 'L1') => ({ op: 'update', table, line, key: { id }, set }) as PostingOutput['rows'][number];

// ── made ────────────────────────────────────────────────────────────────────
const made = (inputs: Record<string, string | number | null>, reads: Record<string, Row[]>, more = {}) =>
  call({ action: 'make', lines: [lineFor('L1', { item: 60, quantity: 12, batch_code: 'C', expires: '2027-01-31', cost: '3.1000', place: PLACE.back, unnamed: '-', ...inputs })], reads: { items: [MUSTARD], places: BACK, open: [], idle: [], ...reads }, ...more });
const newBatch = (values: Record<string, unknown> = {}, stopped = false) => [
  { op: 'insert', table: 'batches', label: 'b:60:C', line: 'L1', values: { item_id: 60, code: 'C', unassigned: false, expires_on: '2027-01-31', received_on: '2026-10-01', ...values } },
  { op: 'insert', table: 'levels', label: 'l:p600:b:60:C', line: 'L1', values: { stock_point_id: 600, batch_id: { '@row': 'b:60:C' }, ...(stopped ? { held_back: true } : {}) } },
] as PostingOutput['rows'];
const NEW_LEVEL = { '@row': 'l:p600:b:60:C' };

// ── taken ───────────────────────────────────────────────────────────────────
const taken = (inputs: Record<string, string | number | boolean | null>, reads: Record<string, Row[]>, more = {}) =>
  call({ action: 'take', lines: [lineFor('L1', { item: 60, quantity: 2, place: PLACE.back, batch: 601, held: { table: 'shop:things', row: '31' } as never, ...inputs })], reads: { items: [MUSTARD], batches: [], idle: [], reasons: [], places: BACK, hold: [], ...reads }, ...more });
const shelf = (more: Row = {}, first: Row = {}) => ({ points: [jars('15.000', more)], levels: [at(6001, A, '5.000', first), at(6002, B, '10.000')] });
const KEPT = { reserved: '3.000', available: '12.000', set_aside: '3.000' };

/** Half of it stopped; one job named goods of the stopped batch, another none. */
const HALF_STOPPED = { points: [jars('71.000', { reserved: '10.000', set_aside: '10.000', blocked: '39.000', blocked_aside: '4.000', available: '26.000' })], levels: [at(6001, A, '39.000', { held_back: true, set_aside: '4.000' }), at(6002, B, '32.000')] };

// ── stopped ─────────────────────────────────────────────────────────────────
const state = (to: string, reads: Record<string, Row[]>, inputs = {}) =>
  call({ action: 'batch-state', lines: [lineFor('L1', { batch: 601, state: to, ...inputs })], reads: { batch: [A], items: [MUSTARD], idle: [], open: [], ...reads } });

export const MADE_CASES: Case[] = [
  {
    name: 'M1 · made: a batch of its own, the average moved, and who waited has it',
    input: made({ cost: '6.2000' }, { points: [jars('12.000')], batches: [], levels: [at(6001, A, '12.000')], open: [hold(31, 'waiting', '14.000')] }),
    expect: {
      rows: [
        ...newBatch(),
        movement('L1', NEW_LEVEL, 'made', '12.000', '6.2000'),
        change('items', 60, { cost_avg: '4.6500' }),
        change('stock_points', 600, { cost_avg: '4.6500' }),
        change('reservations', 31, { state: 'held', got: '14.000' }),
      ],
    },
  },
  {
    name: 'M2 · made and waiting for a check: on hand, and nobody has it yet',
    input: made({ state: 'waiting' }, { points: [jars('0.000')], batches: [], levels: [], open: [hold(31, 'waiting', '2.000')] }),
    expect: { rows: [...newBatch({ state: 'waiting' }, true), movement('L1', NEW_LEVEL, 'made', '12.000', '3.1000')] },
  },
  {
    name: 'M3 · a second output with the same code joins its batch, stopped as that is, whatever is asked; nothing is a price',
    input: made({ batch_code: 'A', state: 'clear', cost: 0 }, { points: [jars('12.000', { blocked: '12.000', available: '0.000' })], batches: [STOPPED], levels: [at(6001, STOPPED, '12.000', { held_back: true })], open: [hold(31, 'waiting', '2.000')] }),
    expect: { rows: [movement('L1', 6001, 'made', '12.000', '0.0000'), change('items', 60, { cost_avg: '1.5500' }), change('stock_points', 600, { cost_avg: '1.5500' })] },
  },
  {
    name: 'M3 · waiting for a check, with the code of a batch that is good: refused, or it would be sold with it',
    input: made({ batch_code: 'A', state: 'waiting' }, { points: [jars('12.000')], batches: [A], levels: [at(6001, A, '12.000')], open: [hold(31, 'waiting', '2.000')] }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'needs-batch', item: MUSTARD.name }] },
  },
  {
    name: 'M3 · nor when nothing of that batch is left, here or anywhere',
    input: made({ batch_code: 'A', state: 'waiting' }, { points: [jars('0.000')], batches: [A], levels: [], open: [hold(31, 'waiting', '2.000')] }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'needs-batch', item: MUSTARD.name }] },
  },
  {
    name: 'M3 · of a batch stopped in this place only, it joins what is stopped there',
    input: made({ batch_code: 'A', state: 'waiting' }, { points: [jars('12.000', { blocked: '12.000', available: '0.000' })], batches: [A], levels: [at(6001, A, '12.000', { held_back: true })], open: [hold(31, 'waiting', '2.000')] }),
    expect: { rows: [movement('L1', 6001, 'made', '12.000', '3.1000')] },
  },
  {
    name: 'M4 · an item kept by batch needs its code',
    input: made({ batch_code: null }, { points: [jars('0.000')], batches: [], levels: [] }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'needs-batch', item: MUSTARD.name }] },
  },
  {
    name: 'M5 · undone: out of its batch, the average back, and the youngest it had served waits again',
    input: made({ batch_code: 'A', cost: '3.1000' }, { points: [jars('12.000', { reserved: '3.000', available: '9.000', set_aside: '3.000' })], batches: [A], levels: [at(6001, A, '12.000')], open: [hold(31, 'held', '3.000')] }, { phase: 'reverse', written: { movements: [{ id: 1, level_id: 6001, stock_point_id: 600, kind: 'made', qty: '12.000', unit_cost: '3.1000', receipt_id: 8000 }] } }),
    expect: { rows: [movement('L1', 6001, 'made', '-12.000', '3.1000', { reverses_id: 1 }), change('reservations', 31, { state: 'waiting', got: '0.000' })] },
  },
  {
    name: 'M5 · undone, and all of it was set aside by name: whoever keeps other goods keeps them',
    input: made({ batch_code: 'A', cost: '3.1000' }, { points: [jars('15.000', { reserved: '13.000', available: '2.000', set_aside: '13.000' })], batches: [A], levels: [at(6001, A, '12.000', { set_aside: '10.000' }), at(6002, B, '3.000')], open: [hold(31, 'held', '3.000')] }, { phase: 'reverse', written: { movements: [{ id: 1, level_id: 6001, stock_point_id: 600, kind: 'made', qty: '12.000', unit_cost: '3.1000', receipt_id: 8000 }] } }),
    expect: { rows: [movement('L1', 6001, 'made', '-12.000', '3.1000', { reverses_id: 1 })] },
  },
  {
    name: 'T1 · two of the three a job set aside: the third stays set aside',
    input: taken({}, { ...shelf(KEPT), hold: [hold(31, 'held', '3.000')] }),
    expect: { rows: [movement('L1', 6001, 'consumed', '-2.000', '3.1000'), change('reservations', 31, { qty: '1.000', aside_qty: '1.000', taken: '2.000' })] },
  },
  {
    name: 'T2 · one more than it set aside, out of what nobody has: nobody is asked',
    input: taken({ quantity: 4 }, { ...shelf(KEPT), hold: [hold(31, 'held', '3.000')] }),
    expect: { rows: [movement('L1', 6001, 'consumed', '-4.000', '3.1000'), change('reservations', 31, { qty: '0.000', aside_qty: '0.000', taken: '4.000' })] },
  },
  {
    name: 'T3 · more than is left beside what somebody else set aside: done all the same, and a person is told',
    input: taken({ quantity: 5, held: null }, shelf({ reserved: '12.000', available: '3.000', set_aside: '12.000' })),
    expect: { rows: [movement('L1', 6001, 'consumed', '-5.000', '3.1000')], notes: [{ line: 'L1', note: 'to-check', item: MUSTARD.name }] },
  },
  {
    name: 'T4 · an item kept by batch: which batch has to be said',
    input: taken({ batch: null }, shelf()),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'needs-batch', item: MUSTARD.name }] },
  },
  {
    name: 'T5 · a stopped batch, work done: it is done, and a person is told',
    input: taken({ held: null }, shelf({ blocked: '5.000', available: '10.000' }, { held_back: true })),
    expect: { rows: [movement('L1', 6001, 'consumed', '-2.000', '3.1000')], notes: [{ line: 'L1', note: 'blocked' as never, item: MUSTARD.name }] },
  },
  {
    name: 'T5 · a stopped batch, named by a customer: refused, whatever the item or the settings allow',
    input: taken({ held: null }, shelf({ blocked: '5.000', available: '10.000' }, { held_back: true }), { origin: 'public' }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'blocked' as never, item: MUSTARD.name }] },
  },
  {
    name: 'T6 · a stopped batch on one of our own pages: refused; thrown away it goes',
    input: taken({ held: null, strict: true }, shelf({ blocked: '5.000', available: '10.000' }, { held_back: true })),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'blocked' as never, item: MUSTARD.name }] },
  },
  {
    name: 'T7 · thrown away from a stopped batch',
    input: taken({ held: null, strict: true, kind: 'written_off' }, shelf({ blocked: '5.000', available: '10.000' }, { held_back: true })),
    expect: { rows: [movement('L1', 6001, 'written_off', '-2.000', '3.1000')] },
  },
  {
    name: 'T8 · undone: back on its level and back in the hold of the job',
    input: taken({}, { ...shelf(KEPT), hold: [hold(31, 'held', '1.000', { taken: '2.000', wanted: '3.000', got: '3.000' })] }, { phase: 'reverse', written: { movements: [{ id: 1, level_id: 6001, stock_point_id: 600, kind: 'consumed', qty: '-2.000', unit_cost: '3.1000', receipt_id: 8000 }] } }),
    expect: { rows: [movement('L1', 6001, 'consumed', '2.000', '3.1000', { reverses_id: 1 }), change('reservations', 31, { qty: '3.000', aside_qty: '3.000', taken: '0.000' })] },
  },
  {
    name: 'T8 · undone, more than it had set aside: the job has its own back, and the rest is anybody\'s',
    input: taken({ quantity: 4 }, { ...shelf(), hold: [hold(31, 'held', '0.000', { taken: '6.000', wanted: '5.000', got: '5.000' })] }, { phase: 'reverse', written: { movements: [{ id: 1, level_id: 6001, stock_point_id: 600, kind: 'consumed', qty: '-4.000', unit_cost: '3.1000', receipt_id: 8000 }] } }),
    expect: { rows: [movement('L1', 6001, 'consumed', '4.000', '3.1000', { reverses_id: 1 }), change('reservations', 31, { qty: '3.000', aside_qty: '3.000', taken: '2.000' })] },
  },
  {
    name: 'T9 · the job is done: only what it had not taken yet is taken now',
    input: call({ action: 'hold-item', phase: 'post', lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'consumed' })], reads: { items: [MUSTARD], batches: [], places: BACK, open: [hold(31, 'held', '1.000', { taken: '2.000', wanted: '3.000', got: '3.000' })], ...shelf({ reserved: '1.000', available: '14.000', set_aside: '1.000' }) }, written: { reservations: [hold(31, 'held', '1.000', { taken: '2.000', wanted: '3.000', got: '3.000' })] } }),
    expect: { rows: [change('reservations', 31, { state: 'fulfilled' }), movement('L1', 6001, 'consumed', '-1.000', '3.1000')] },
  },
  {
    name: 'B1 · stopped: every level of it, the empty one too, and the youngest who is no longer covered waits again',
    input: state('blocked', { points: [jars('8.000', { reserved: '6.000', available: '2.000', set_aside: '6.000' }), { ...jars('0.000'), id: 700, place_id: PLACE.shop }], levels: [at(6001, A, '5.000'), at(6002, B, '3.000')], idle: [{ ...at(7001, A, '0.000'), stock_point_id: 700, place_id: PLACE.shop }], open: [hold(31, 'held', '3.000'), hold(32, 'held', '3.000')] }, { note: 'Glass in one jar' }),
    expect: {
      rows: [
        change('batches', 601, { state: 'blocked', state_note: 'Glass in one jar', state_at: '2026-10-01T09:00:00.000Z' }),
        change('levels', 6001, { held_back: true }),
        change('levels', 7001, { held_back: true }),
        change('reservations', 32, { state: 'waiting', got: '0.000' }),
      ],
    },
  },
  {
    name: 'B2 · what was set aside from this very batch stays with it, and nobody else gives theirs up for it',
    input: state('blocked', { points: [jars('8.000', { reserved: '5.000', available: '3.000', set_aside: '5.000' })], levels: [at(6001, A, '5.000', { set_aside: '2.000' }), at(6002, B, '3.000')], open: [hold(31, 'held', '3.000')] }),
    expect: { rows: [change('batches', 601, { state: 'blocked', state_note: null, state_at: '2026-10-01T09:00:00.000Z' }), change('levels', 6001, { held_back: true })] },
  },
  {
    name: 'B2 · what is left goes to the oldest to the last piece, though some of the stopped goods were set aside by name',
    input: state('blocked', { points: [jars('8.000', { reserved: '8.000', available: '0.000', set_aside: '8.000' })], levels: [at(6001, A, '5.000', { set_aside: '2.000' }), at(6002, B, '3.000')], open: [hold(30, 'held', '2.000', { level_id: 6001 }), hold(31, 'held', '4.000'), hold(32, 'held', '2.000')] }),
    expect: {
      rows: [
        change('batches', 601, { state: 'blocked', state_note: null, state_at: '2026-10-01T09:00:00.000Z' }),
        change('levels', 6001, { held_back: true }),
        { op: 'insert', table: 'reservations', line: 'L1', values: { stock_point_id: 600, item_id: 60, item_name: MUSTARD.name, place_id: PLACE.back, place_name: 'Back room', qty: '3.000', aside_qty: '3.000', state: 'held', aside: true, wanted: '3.000', got: '3.000', source_table: 'shop:things', source_row: '31', for_label: 'J-31', waits: true, part_of_id: 31, for_receipt_id: 9031 } },
        change('reservations', 31, { state: 'waiting', qty: '1.000', aside_qty: '1.000', got: '3.000' }),
        change('reservations', 32, { state: 'waiting', got: '0.000' }),
      ],
    },
  },
  {
    name: 'B3 · let go: whoever waits has it, oldest first',
    input: state('clear', { batch: [STOPPED], points: [jars('5.000', { blocked: '5.000', available: '0.000' })], levels: [at(6001, STOPPED, '5.000', { held_back: true })], open: [hold(31, 'waiting', '4.000'), hold(32, 'waiting', '4.000')] }),
    expect: {
      rows: [
        change('batches', 601, { state: 'clear', state_note: null, state_at: '2026-10-01T09:00:00.000Z' }),
        change('levels', 6001, { held_back: false }),
        { op: 'insert', table: 'reservations', line: 'L1', values: { stock_point_id: 600, item_id: 60, item_name: MUSTARD.name, place_id: PLACE.back, place_name: 'Back room', qty: '1.000', aside_qty: '1.000', state: 'held', aside: true, wanted: '1.000', got: '1.000', source_table: 'shop:things', source_row: '32', for_label: 'J-32', waits: true, part_of_id: 32, for_receipt_id: 9032 } },
        change('reservations', 31, { state: 'held', got: '4.000' }),
        change('reservations', 32, { qty: '3.000', aside_qty: '3.000', got: '1.000' }),
      ],
    },
  },
  {
    name: 'B4 · stopped in one place only: the batch itself stays good to use',
    input: state('blocked', { points: [jars('5.000'), { ...jars('4.000'), id: 700, place_id: PLACE.shop }], levels: [at(6001, A, '5.000'), { ...at(7001, A, '4.000'), stock_point_id: 700, place_id: PLACE.shop }] }, { place: PLACE.shop }),
    expect: { rows: [change('levels', 7001, { held_back: true })] },
  },
  {
    name: 'B5 · a sale takes the next batch, not the stopped one',
    input: call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'sold' })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...shelf({ blocked: '5.000', available: '10.000' }, { held_back: true }) } }),
    expect: { rows: [movement('L1', 6002, 'sold', '-3.000', '3.1000')] },
  },
  {
    name: 'P1 · used by hand on Inventory\'s own page: the movement names that use',
    input: { ...call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'used' })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...shelf({ blocked: '5.000', available: '10.000' }, { held_back: true }) } }), source: { table: 'inventory:uses', row: '4' } },
    expect: { rows: [movement('L1', 6002, 'used', '-3.000', '3.1000')] },
  },
  {
    name: 'P2 · used by an app that says nothing of its paper: the movement says what was used, never for whom',
    input: { ...call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'used' })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...shelf({ blocked: '5.000', available: '10.000' }, { held_back: true }) } }) },
    expect: { rows: [movement('L1', 6002, 'used', '-3.000', '3.1000')] },
  },
  {
    name: 'P3 · an app that says so has its paper named',
    input: { ...call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'sold', paper: true })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...shelf({ blocked: '5.000', available: '10.000' }, { held_back: true }) } }) },
    expect: { rows: [movement('L1', 6002, 'sold', '-3.000', '3.1000', { source_table: 'shop:things', source_row: '1' })] },
  },
  {
    name: 'P4 · a name of blanks names nothing',
    input: { ...call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'sold', for: ' \n ' })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...shelf({ blocked: '5.000', available: '10.000' }, { held_back: true }) } }) },
    expect: { rows: [movement('L1', 6002, 'sold', '-3.000', '3.1000')] },
  },
  {
    name: 'P5 · two lines undone at once, one named, one not and one from before papers were noted: each stays as it was written, whatever the lines say now',
    input: call({
      action: 'use-item',
      phase: 'reverse',
      lines: [lineFor('L1', { item: 60, quantity: 3, place: PLACE.back, kind: 'sold', paper: true }), lineFor('L2', { item: 60, quantity: 2, place: PLACE.back, kind: 'used' })],
      reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...shelf({ blocked: '5.000', available: '4.000' }, { held_back: true }) },
      written: {
        movements: [
          { id: 1, level_id: 6002, kind: 'sold', qty: '-3.000', unit_cost: '3.1000', by_app: 'shop', source_table: 'shop:things', source_row: '1' },
          { id: 2, level_id: 6002, kind: 'used', qty: '-2.000', unit_cost: '3.1000', by_app: 'shop', source_table: null, source_row: null },
          { id: 3, level_id: 6002, kind: 'used', qty: '-1.000', unit_cost: '3.1000' },
        ],
      },
    }),
    expect: {
      rows: [
        movement('L1', 6002, 'sold', '3.000', '3.1000', { reverses_id: 1, source_table: 'shop:things', source_row: '1' }),
        movement('L1', 6002, 'used', '2.000', '3.1000', { reverses_id: 2 }),
        movement('L1', 6002, 'used', '1.000', '3.1000', { reverses_id: 3 }),
      ],
    },
  },
  {
    name: 'B5 · 71 on hand, 39 of them stopped, 4 of those kept for one job and 6 of the rest for another: 26 are sold',
    input: call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 26, place: PLACE.back, strict: true, kind: 'sold' })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...HALF_STOPPED } }),
    expect: { rows: [movement('L1', 6002, 'sold', '-26.000', '3.1000')] },
  },
  {
    name: 'B5 · and not 27',
    input: call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 27, place: PLACE.back, strict: true, kind: 'sold' })], reads: { items: [MUSTARD], idle: [], reasons: [], places: BACK, ...HALF_STOPPED } }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'out-of-stock', left: '26', item: MUSTARD.name }] },
  },
  {
    name: 'B5 · the job whose own is stopped takes of the other batch: what the next job keeps is not there for it',
    input: taken({ batch: 602, quantity: 27, strict: true }, { ...HALF_STOPPED, hold: [hold(31, 'held', '4.000', { level_id: 6001 })] }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'out-of-stock', left: '26', item: MUSTARD.name }] },
  },
  {
    name: 'B5 · sold by hand with only stopped goods on the shelf: it goes through, and a person is told of them',
    input: call({ action: 'use-item', lines: [lineFor('L1', { item: 60, quantity: 2, place: PLACE.back, kind: 'sold' })], reads: { items: [MUSTARD], idle: [], reasons: [], batches: [], places: BACK, points: [jars('5.000', { blocked: '5.000', available: '0.000' })], levels: [at(6001, A, '5.000', { held_back: true }), at(6000, batch(600, MUSTARD, '-', null, true), '0.000')] } }),
    expect: { rows: [movement('L1', 6000, 'sold', '-2.000', '3.1000'), change('stock_points', 600, { needs_count: true })], notes: ['short', 'batch-unknown', 'blocked'].map((note) => ({ line: 'L1', note: note as never, item: MUSTARD.name })) },
  },
  {
    name: 'B5 · what one job kept of the stopped batch is let go: nobody gets goods that are not there',
    input: call({ action: 'hold-item', phase: 'reverse', lines: [lineFor('L1', { item: 60, quantity: 5, place: PLACE.back })], reads: { items: [MUSTARD], batches: [], places: BACK, points: [jars('10.000', { reserved: '10.000', set_aside: '10.000', blocked: '5.000', blocked_aside: '5.000', available: '0.000' })], levels: [at(6001, A, '10.000'), at(6002, B, '5.000', { held_back: true, set_aside: '5.000' }), at(6000, batch(600, MUSTARD, '-', null, true), '-5.000')], open: [hold(30, 'held', '5.000', { level_id: 6002 }), hold(31, 'held', '5.000'), hold(32, 'waiting', '5.000')] }, written: { reservations: [hold(30, 'held', '5.000', { level_id: 6002 })] } }),
    expect: { rows: [change('reservations', 30, { state: 'released' })] },
  },
  {
    name: 'B6 · carried to another place, stopped goods stay stopped',
    input: call({ action: 'transfer', lines: [lineFor('L1', { item: 60, quantity: 5, from: PLACE.back, to: PLACE.shop, batch: 601 })], reads: { items: [MUSTARD], idle: [], batches: [], places: [...BACK, { id: PLACE.shop, name: 'Shop floor' }], points: [jars('15.000', { blocked: '5.000', available: '10.000' }), { ...jars('0.000'), id: 700, place_id: PLACE.shop }], levels: [at(6001, A, '5.000', { held_back: true }), at(6002, B, '10.000')] } }),
    expect: {
      rows: [
        { op: 'insert', table: 'levels', label: 'l:p700:601', line: 'L1', values: { stock_point_id: 700, batch_id: 601, held_back: true } },
        movement('L1', 6001, 'moved_out', '-5.000', '3.1000', {}, 'o1:L1'),
        movement('L1', { '@row': 'l:p700:601' }, 'moved_in', '5.000', '3.1000', { pair_id: { '@row': 'o1:L1' } }),
      ],
    },
  },
  {
    name: 'B7 · moved with no batch named, more than may be picked: whoever means the stopped ones has to say so',
    input: call({ action: 'transfer', lines: [lineFor('L1', { item: 60, quantity: 11, from: PLACE.back, to: PLACE.shop })], reads: { items: [MUSTARD], idle: [], batches: [], places: [...BACK, { id: PLACE.shop, name: 'Shop floor' }], points: [jars('15.000', { blocked: '5.000', available: '10.000' }), { ...jars('0.000'), id: 700, place_id: PLACE.shop }], levels: [at(6001, A, '5.000', { held_back: true }), at(6002, B, '10.000')] } }),
    expect: { rows: [], refusals: [{ line: 'L1', reason: 'blocked' as never, left: '10', item: MUSTARD.name }] },
  },
];
