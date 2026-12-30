/** Worked examples of what the ledger writes: said once, run against the source and against the built file. */
import type { PostingInput, PostingLine, PostingOutput, PostingScalar } from '@adminium/add-on-contracts';

import { HOLDS_PEOPLE } from '../shared/forget.ts';

type Row = Record<string, PostingScalar | null>;
export interface Case {
  name: string;
  input: PostingInput;
  expect: Pick<PostingOutput, 'notes'> & { rows: PostingOutput['rows'] };
}

export const NOW = '2027-03-04T09:20:00.000Z';
const base = (ledger: string, action: string, more: Partial<PostingInput>): PostingInput => ({
  contract: 'posting-rows@1', ledger, action, posting: action, phase: 'post', mode: 'save', origin: 'staff', now: NOW, today: '2027-03-04', zone: 'Europe/Berlin', currency: 'EUR',
  source: { table: 'counter:orders', row: '7' }, lines: [], reads: {}, settings: { id: 1, take_later: true }, written: {}, version: '1.0.57', ...more,
});
const line = (inputs: PostingLine['inputs'], more: Partial<PostingLine> = {}): PostingLine => ({ line: '', lineTable: '', inputs, multipliers: {}, round: 1, ...more });

const stop = (more: Row = {}): Row => ({
  id: 11, turn: 1, source_table: 'counter:orders', source_row: '7', reference: '1042', name: 'Anna Berger', phone: '1', email: 'anna@example.com', line1: 'Lindenweg 4', line2: null, postcode: '84453', town: 'Mühldorf', country: 'DE',
  note: null, amount_open: null, wanted_day: null, state: 'waiting', recalled: false, run_id: null, released_at: null, loaded_at: null, ...more,
});
const run = (state: string, more: Row = {}): Row => ({ id: 3, state, left_fresh: 1, ...more });
const item = (more: Row = {}): Row => ({ id: 21, stop_id: 11, name: 'Box', source_line: '71', gone: false, ...more });

const handOver = (inputs: PostingLine['inputs'], stops: Row[]): PostingInput => base('stops', 'stop', { lines: [line({ reference: '1042', ...inputs })], reads: { set: [{ id: 1 }], stops, runs: [] } });
const callBack = (one: Row, runs: Row[] = []): PostingInput => base('stops', 'stop', { phase: 'reverse', lines: [line({ reference: '1042' })], reads: { set: [{ id: 1 }], stops: [one], runs }, written: { stops: [one] } });
const where = (inputs: PostingLine['inputs'], stops: Row[], runs: Row[] = []): PostingInput => base('stops', 'address', { lines: [line(inputs)], reads: { set: [{ id: 1 }], stops, runs } });
const HERE = { name: 'Anna Berger', phone: '1', email: 'anna@example.com', line1: 'Lindenweg 4', line2: null, postcode: '84453', town: 'Mühldorf', country: 'de', note: null, amount_open: null, wanted_day: null };
const HERE_WRITTEN = { ...HERE, country: 'DE' };
const { wanted_day: _day, ...SAID } = HERE_WRITTEN;
const SET = { ...SAID, address_key: '84453LINDENWEG4', given_mark: 1 };
const MOVED = { line1: 'Am Anger 1', address_key: '84453AMANGER1' };
const things = (more: Partial<PostingInput>): PostingInput => base('stops', 'line', { reads: { set: [{ id: 1 }], stops: [stop()], items: [] }, ...more });
const milk = line({ name: 'Milk', quantity: '2', unit: 'l', note: null }, { line: '71', lineTable: 'counter:order_lines' });

const inserted = (more: Row): PostingOutput['rows'][number] => ({ op: 'insert', table: 'stops', line: '', values: { reference: '1042', language: null, currency: null, package_count: null, source_table: 'counter:orders', source_row: '7', turn: 1, state: 'waiting', needs_look: false, ...more } });
const changed = (set: Row, table = 'stops', id = 11, of = ''): PostingOutput['rows'][number] => ({ op: 'update', table, line: of, key: { id }, set });

const round = (what: string, stops: Row[], more: Row = {}, state = 'out'): PostingInput => base('rounds', 'round', { source: { table: 'deliveries:runs', row: '3' }, lines: [line({ what })], reads: { run: [run(state, more)], stops, set: [{ id: 1, show_ahead: true }] } });
const ended = (inputs: PostingLine['inputs'], reads: PostingInput['reads']): PostingInput => base('rounds', 'end', { source: { table: 'deliveries:handovers', row: '5' }, lines: [line({ stop: 11, how: null, reason: null, ...inputs })], reads: { stop: [stop({ state: 'delivered' })], handover: [], attempt: [], reason: [], ...reads } });

const HAND: Row = { id: 5, by_id: 'ali', by_office: false, said_at: '2027-03-04T09:10:00.000Z', received_at: '2027-03-04T09:10:02.000Z' };
const doubted = (of: Row | null, act: Row = {}, handovers: Row[] = [HAND]): PostingInput => base('rounds', 'doubt', { source: { table: 'deliveries:late_acts', row: '9' }, lines: [line({ stop: 11 })], reads: { act: [{ id: 9, stop_ref: 11, why: 'mistake', by_id: 'ali', said_at: '2027-03-04T09:19:00.000Z', received_at: NOW, ...act }], stop: of === null ? [] : [of], handovers: of === null ? [] : handovers } });
/** An order that asks for the next round: ready at 10:20 in Berlin, promised for 11:00, a quarter of an hour away. */
const ASKS = { day: '2027-03-04', by: '2027-03-04T10:00:00.000Z', minutes: 15 };
const yard = (more: Row = {}): Row => run('planning', { day: '2027-03-04', starts_at: '2027-03-04T09:30:00.000Z', ends_at: '2027-03-04T12:00:00.000Z', vehicle_id: 5, ...more });
const its = (more: Row = {}): Row => stop({ id: 30, turn: 1, ...more });
const other = (id: number, more: Row = {}): Row => stop({ id, source_row: String(id), state: 'planned', run_id: 3, position: id - 40, ...more });
const VAN: Row = { id: 5, active: true, has_bar: 0, max_stops: null };
const asks = (runs: Row[], riding: Row[] = [], more: { inputs?: PostingLine['inputs']; stops?: Row[]; vans?: Row[]; set?: Row } = {}): PostingInput =>
  base('yard', 'next', { lines: [line({ ...ASKS, ...more.inputs })], reads: { set: [{ id: 1, next_round: true, ...more.set }], stops: more.stops ?? [its()], runs, vans: more.vans ?? [VAN], riding } });
const put = (more: Row = {}): Case['expect'] => ({ rows: [changed({ run_id: 3, position: 1, state: 'planned', window_from: '2027-03-04T09:30:00.000Z', window_to: ASKS.by, comes_at: '2027-03-04T09:45:00.000Z', ...more }, 'stops', 30)] });
const WAITS: Case['expect'] = { rows: [] };
const LINKED = changed({ stop_id: 11 }, 'late_acts', 9);
const IN_DOUBT = changed({ state: 'in_doubt', ended_at: null, outcome: null, ended_how: null, left_note: null });

const OFF_ITS_ROUND = { state: 'waiting', run_id: null, position: null, left_run_id: 3, released_at: null, loaded_at: null, left_news_at: null, on_way_said_at: null, before: null, again_on: null } as const;
export const CASES: readonly Case[] = [
  { name: 'an order packed is a stop nobody has yet', input: handOver({ language: 'de-DE', currency: 'eur', package_count: 2 }, []), expect: { rows: [inserted({ language: 'de-DE', currency: 'EUR', package_count: 2 })] } },
  { name: 'handed over again is a second stop', input: handOver({}, [stop({ state: 'withdrawn' })]), expect: { rows: [inserted({ turn: 2 })] } },
  { name: 'a reference longer than its column is cut', input: handOver({ reference: `${'9'.repeat(79)}€€` }, []), expect: { rows: [inserted({ reference: `${'9'.repeat(79)}€` })] } },
  { name: 'called back before anybody took it', input: callBack(stop()), expect: { rows: [changed({ state: 'withdrawn' })] } },
  { name: 'called back while its round stands in the yard', input: callBack(stop({ state: 'planned', run_id: 3 }), [run('ready')]), expect: { rows: [changed({ state: 'withdrawn' })] } },
  { name: 'called back while the van is out: marked, not taken', input: callBack(stop({ state: 'planned', run_id: 3 }), [run('out')]), expect: { rows: [changed({ recalled: true, changed_at: NOW })] } },
  { name: 'called back when the driver is on the way there', input: callBack(stop({ state: 'on_way', run_id: 3 }), [run('out')]), expect: { rows: [changed({ recalled: true, changed_at: NOW })] } },
  { name: 'called back after a try, the van still out', input: callBack(stop({ state: 'failed', run_id: 3 }), [run('out')]), expect: { rows: [changed({ recalled: true, changed_at: NOW })] } },
  { name: 'called back after it was delivered: what happened stands', input: callBack(stop({ state: 'delivered', run_id: 3 }), [run('out')]), expect: { rows: [] } },
  { name: 'called back twice says nothing new', input: callBack(stop({ state: 'planned', recalled: 1, run_id: 3 }), [run('out')]), expect: { rows: [] } },
  { name: 'called back after the office cancelled it', input: callBack(stop({ state: 'cancelled' })), expect: { rows: [] } },

  { name: 'who and where, the first time', input: where(HERE, [stop({ name: null, line1: null, postcode: null, town: null, country: null, phone: null, email: null })]), expect: { rows: [changed(SET)] } },
  { name: 'another street takes the pin with it', input: where({ ...HERE, line1: 'Am Anger 1' }, [stop({ state: 'planned', run_id: 3 })], [run('planning')]), expect: { rows: [changed({ ...SET, ...MOVED, place: null })] } },
  { name: 'another street while the van is out: the driver is told when', input: where({ ...HERE, line1: 'Am Anger 1' }, [stop({ state: 'planned', run_id: 3 })], [run('out')]), expect: { rows: [changed({ ...SET, ...MOVED, place: null, changed_at: NOW })] } },
  { name: 'only the mail address: nothing for the driver to know', input: where({ ...HERE, email: 'a@example.com' }, [stop({ state: 'on_way', run_id: 3 })], [run('out')]), expect: { rows: [changed({ ...SET, email: 'a@example.com' })] } },
  { name: 'corrected after it was delivered: the stop keeps where it was', input: where({ ...HERE, line1: 'Am Anger 1' }, [stop({ state: 'delivered' })]), expect: { rows: [] } },
  { name: 'the second stop of an order is the one that is changed', input: where({ ...HERE, amount_open: '38.40', wanted_day: '2027-03-06' }, [stop({ state: 'withdrawn' }), stop({ id: 12, turn: 2 })]), expect: { rows: [changed({ ...SET, amount_open: '38.40', wanted_day: '2027-03-06' }, 'stops', 12)] } },
  { name: 'what an app says that no column takes is left out, and nothing is refused', input: where({ ...HERE, name: `  ${'n'.repeat(300)} `, country: 'Germany', amount_open: '-3', wanted_day: 'soon', note: '   ' }, [stop()]), expect: { rows: [changed({ ...SET, name: 'n'.repeat(120), country: null, place: null })] } },
  { name: 'a person whose details were removed here is not written again', input: where(HERE, [stop({ emptied: true, name: null, line1: null, postcode: null })]), expect: { rows: [] } },
  { name: 'an address with no stop writes nothing', input: where(HERE, []), expect: { rows: [] } },
  { name: 'the first half of said again writes nothing', input: { ...where(HERE, [stop()]), phase: 'reverse' }, expect: { rows: [] } },

  { name: 'a line is a thing to deliver', input: things({ lines: [milk] }), expect: { rows: [{ op: 'insert', table: 'stop_items', line: '71', values: { stop_id: 11, name: 'Milk', quantity: '2', unit: 'l', item_note: null, source_table: 'counter:order_lines', source_line: '71' } }] } },
  { name: 'a line with no name and no number is still a thing', input: things({ lines: [line({ name: null, quantity: '0', unit: null, note: null }, { line: '72', lineTable: 'counter:order_lines' })] }), expect: { rows: [{ op: 'insert', table: 'stop_items', line: '72', values: { stop_id: 11, name: '?', quantity: '1', unit: null, item_note: null, source_table: 'counter:order_lines', source_line: '72' } }] } },
  { name: 'the line of an order that has no stop writes nothing', input: things({ lines: [milk], reads: { set: [{ id: 1 }], stops: [], items: [] } }), expect: { rows: [] } },
  { name: 'one line taken back is marked', input: things({ phase: 'reverse', lines: [milk], written: { stop_items: [item(), item({ id: 22, source_line: '72' })] } }), expect: { rows: [changed({ gone: true }, 'stop_items', 21, '71')] } },
  { name: 'the lines of an order called back stay: they say what comes back', input: things({ phase: 'reverse', lines: [milk], reads: { set: [{ id: 1 }], stops: [stop({ state: 'planned', recalled: true })], items: [item()] }, written: { stop_items: [item()] } }), expect: { rows: [] } },

  { name: 'let out: each stop is told once', input: round('released', [stop({ state: 'planned' }), stop({ id: 12, state: 'planned', released_at: '2027-03-03T10:00:00.000Z' }), stop({ id: 13, state: 'withdrawn' })], {}, 'ready'), expect: { rows: [changed({ released_at: NOW })] } },
  { name: 'taken back into the yard: who was told stays told', input: { ...round('released', [stop({ state: 'planned', released_at: NOW })], {}, 'planning'), phase: 'reverse' }, expect: { rows: [] } },
  { name: 'left: each stop is on the van and its customer hears it', input: round('left', [stop({ state: 'planned' }), stop({ id: 12, state: 'planned', recalled: true })]), expect: { rows: [changed({ loaded_at: NOW, left_news_at: NOW, before: 0 })] } },
  {
    name: 'left: each customer reads how many come first, and nobody a number above eleven',
    input: round('left', [stop({ id: 40, state: 'planned', position: 2 }), stop({ id: 41, state: 'planned', position: 1 }), stop({ id: 42, state: 'planned', position: 3, recalled: true }), ...Array.from({ length: 12 }, (_, at) => stop({ id: 50 + at, state: 'planned', position: 4 + at }))]),
    expect: { rows: [[40, 1], [41, 0], ...Array.from({ length: 12 }, (_, at) => [50 + at, Math.min(2 + at, 11)])].map(([id, before]) => changed({ loaded_at: NOW, left_news_at: NOW, before: before! }, 'stops', id)) },
  },
  { name: 'left more than an hour ago, says a phone that had no line: on the van, and no message', input: round('left', [stop({ state: 'planned' })], { left_fresh: 0 }), expect: { rows: [changed({ loaded_at: NOW, before: 0 })] } },
  { name: 'let out again before the day went out, or with another window: told then', input: round('released', [stop({ state: 'planned', released_at: '2027-03-03T10:00:00.000Z', day_news: 1 }), stop({ id: 12, state: 'planned', released_at: '2027-03-03T10:00:00.000Z', day_news: 0 })], {}, 'ready'), expect: { rows: [changed({ released_at: NOW })] } },
  {
    name: 'handed over: only those whose number moves are written, and none that stands before',
    input: ended({ how: 'door' }, {
      stop: [stop({ state: 'delivered', run_id: 3, run_state: 'out', position: 2 })],
      handover: [{ id: 5, said_at: '2027-03-04T09:19:00.000Z' }],
      set: [{ id: 1, show_ahead: 1 }],
      stops: [stop({ state: 'delivered', position: 2, before: 1 }), stop({ id: 12, state: 'planned', position: 1, before: 0 }), stop({ id: 13, state: 'on_way', position: 3, before: 2 }), ...Array.from({ length: 11 }, (_, at) => stop({ id: 20 + at, state: 'planned', position: 4 + at, before: Math.min(3 + at, 11) }))],
    }),
    expect: { rows: [changed({ ended_at: '2027-03-04T09:19:00.000Z', outcome: 'door', ended_how: 'door' }), changed({ before: 1 }, 'stops', 13), ...Array.from({ length: 8 }, (_, at) => changed({ before: 2 + at }, 'stops', 20 + at)), changed({ before: 10 }, 'stops', 28)] },
  },
  {
    name: 'a shop that does not show how many come first keeps no number',
    input: ended({ how: 'door' }, { stop: [stop({ state: 'delivered', run_state: 'out', position: 1 })], handover: [], set: [{ id: 1, show_ahead: false }], stops: [stop({ id: 12, state: 'planned', position: 2, before: 1 }), stop({ id: 13, state: 'planned', position: 3, before: null })] }),
    expect: { rows: [changed({ ended_at: NOW, outcome: 'door', ended_how: 'door' }), changed({ before: null }, 'stops', 12)] },
  },
  {
    name: 'over with stops nobody answered for: they wait again, and the round still counts them',
    input: round('over', [stop({ state: 'planned', position: 2, told_off: null, window_from: '2027-03-04T09:00:00.000Z', window_to: '2027-03-04T11:00:00.000Z' }), stop({ id: 12, state: 'on_way', told_off: 'said' }), stop({ id: 13, state: 'delivered' }), stop({ id: 14, state: 'failed' })], {}, 'done'),
    expect: { rows: [changed({ ...OFF_ITS_ROUND, told_off: 'open', window_from: null, window_to: null, kept_from: '2027-03-04T09:00:00.000Z', kept_to: '2027-03-04T11:00:00.000Z' }), changed({ ...OFF_ITS_ROUND, told_off: 'said' }, 'stops', 12)] },
  },
  { name: 'back: what was called back is with the shop again', input: round('over', [stop({ state: 'planned', recalled: true }), stop({ id: 12, state: 'failed', recalled: true }), stop({ id: 13, state: 'delivered', recalled: true }), stop({ id: 14, state: 'failed' })], {}, 'done'), expect: { rows: [changed({ state: 'withdrawn' }), changed({ state: 'withdrawn' }, 'stops', 12)] } },

  {
    name: 'details removed: from the stop and all that was said of it, with a mark and not a word of what',
    input: base('details', 'forget', {
      source: { table: 'deliveries:removals', row: '1' },
      lines: [line({ stop: 11 })],
      reads: {
        stops: [stop({ state: 'delivered', address_given: 'Lindenweg 4' })],
        stop_items: [item({ item_note: 'Said the box was open' }), item({ id: 22 })],
        handovers: [{ id: 5, kind: 'neighbour', to_name: 'K. Kolbe', left_where: null, note: null }, { id: 6, kind: 'door', to_name: null, left_where: null, note: null }],
        tries: [{ id: 7, note: 'Dog in the yard' }],
        late_acts: [{ id: 8, words: 'K. Kolbe took it', to_name: null, left_where: null }],
      },
    }),
    expect: {
      rows: [
        changed({ ...Object.fromEntries(Object.entries({ ...stop(), address_given: 'x' }).filter(([column, value]) => (HOLDS_PEOPLE.stops as readonly string[]).includes(column) && value !== null).map(([column]) => [column, null])), emptied: true }),
        changed({ item_note: null }, 'stop_items', 21),
        changed({ to_name: null, emptied: true }, 'handovers', 5),
        changed({ note: null, emptied: true }, 'tries', 7),
        changed({ words: null }, 'late_acts', 8),
      ],
    },
  },
  { name: 'left somewhere: the place that was pressed, and what was typed beside it', input: ended({ how: 'left' }, { handover: [{ id: 5, left_at: 'terrace', left_where: 'Behind the bench', ahead: 1 }] }), expect: { rows: [changed({ ended_at: NOW, outcome: 'left', ended_how: 'left_terrace', left_note: 'Behind the bench' })] } },
  { name: 'left somewhere with typed words alone', input: ended({ how: 'left' }, { handover: [{ id: 5, left_at: null, left_where: 'Under the stairs', ahead: 1 }] }), expect: { rows: [changed({ ended_at: NOW, outcome: 'left', ended_how: 'left', left_note: 'Under the stairs' })] } },
  { name: 'corrected to the door: the place goes', input: ended({ how: 'door' }, { stop: [stop({ state: 'delivered', left_note: 'Under the stairs' })], handover: [{ id: 5, left_at: 'shed', left_where: 'Under the stairs', ahead: 1 }] }), expect: { rows: [changed({ ended_at: NOW, outcome: 'door', ended_how: 'door', left_note: null })] } },
  { name: 'pressed by mistake: in doubt, and no end any more', input: doubted(stop({ state: 'delivered' })), expect: { rows: [LINKED, IN_DOUBT] } },
  { name: 'only the last hand-over is taken back', input: doubted(stop({ state: 'delivered' }), {}, [HAND, { ...HAND, id: 6, by_id: 'mia', said_at: '2027-03-04T09:11:00.000Z', received_at: '2027-03-04T09:11:30.000Z' }]), expect: { rows: [LINKED] } },
  { name: 'a hand-over of somebody else is not theirs to take back', input: doubted(stop({ state: 'delivered' }), { by_id: 'mia' }), expect: { rows: [LINKED] } },
  { name: 'nor one the office put in', input: doubted(stop({ state: 'delivered' }), {}, [{ ...HAND, by_office: 1 }]), expect: { rows: [LINKED] } },
  { name: 'nor one nobody is named on', input: doubted(stop({ state: 'delivered' }), { by_id: null }, [{ ...HAND, by_id: null }]), expect: { rows: [LINKED] } },
  { name: 'said before the hand-over that counts, and heard in the same second', input: doubted(stop({ state: 'delivered' }), { said_at: '2027-03-04T09:12:00.000Z', received_at: '2027-03-04 09:20:00' }, [HAND, { ...HAND, id: 6, said_at: '2027-03-04T09:13:00.000Z', received_at: '2027-03-04 09:20:00' }]), expect: { rows: [LINKED] } },
  { name: 'days after it, it is for the office to read', input: doubted(stop({ state: 'delivered' }), {}, [{ ...HAND, received_at: '2027-03-01T09:00:00.000Z' }]), expect: { rows: [LINKED] } },
  { name: 'the office had answered already', input: doubted(stop({ state: 'failed' })), expect: { rows: [LINKED] } },
  { name: 'a number that is no stop', input: doubted(null), expect: { rows: [] } },
  { name: 'any other message beside a stop is linked to it, and changes nothing', input: doubted(stop({ state: 'delivered' }), { why: 'already' }), expect: { rows: [LINKED] } },

  { name: 'handed over: when the phone says, and how', input: ended({ how: 'neighbour' }, { handover: [{ id: 5, said_at: '2027-03-04T09:12:00.000Z', ahead: 0 }] }), expect: { rows: [changed({ ended_at: '2027-03-04T09:12:00.000Z', outcome: 'neighbour', ended_how: 'neighbour' })] } },
  { name: 'a phone ahead of its time is not believed', input: ended({ how: 'door' }, { handover: [{ id: 5, said_at: '2031-01-01T00:00:00.000Z', ahead: 1 }] }), expect: { rows: [changed({ ended_at: NOW, outcome: 'door', ended_how: 'door' })] } },
  { name: 'nor one that says it before the round was let out', input: ended({ how: 'door' }, { stop: [stop({ state: 'delivered', released_at: '2027-03-04T06:00:00.000Z' })], handover: [{ id: 5, said_at: '2027-03-04T05:12:00.000Z', ahead: 0 }] }), expect: { rows: [changed({ ended_at: NOW, outcome: 'door', ended_how: 'door' })] } },
  { name: 'some of it handed over: the order hears how much', input: ended({ how: 'door' }, { stop: [stop({ state: 'delivered', things_in: 3, things_all: 6 })], handover: [{ id: 5, said_at: '2027-03-04T09:12:00.000Z', ahead: 0 }] }), expect: { rows: [changed({ ended_at: '2027-03-04T09:12:00.000Z', outcome: '3/6', ended_how: 'door' })] } },
  {
    name: 'handed over, it no longer follows the shop’s number',
    input: ended({ how: 'door' }, { stop: [stop({ state: 'delivered', settings_id: 1 })], handover: [{ id: 5, said_at: '2027-03-04T09:12:00.000Z', ahead: 0 }], set: [{ id: 1, show_ahead: true }] }),
    expect: { rows: [changed({ ended_at: '2027-03-04T09:12:00.000Z', outcome: 'door', ended_how: 'door', settings_id: null })] },
  },
  {
    name: 'not delivered after all, it follows it again',
    input: ended({ reason: 2 }, { stop: [stop({ state: 'failed', settings_id: null })], attempt: [{ id: 5, said_at: '2027-03-04T09:12:00.000Z', ahead: 0 }], reason: [{ id: 2, code: 'no_access', name: 'Could not get in' }], set: [{ id: 1, show_ahead: true }] }),
    expect: { rows: [changed({ ended_at: '2027-03-04T09:12:00.000Z', outcome: 'no_access', ended_how: 'no_access', settings_id: 1 })] },
  },
  { name: 'not delivered: the reason, by its short name', input: ended({ reason: 2 }, { attempt: [{ id: 5, said_at: '2027-03-04T09:12:00.000Z', ahead: 0 }], handover: [{ id: 5, said_at: '2027-01-01T00:00:00.000Z', ahead: 0 }], reason: [{ id: 2, code: 'no_access', name: 'Could not get in' }] }), expect: { rows: [changed({ ended_at: '2027-03-04T09:12:00.000Z', outcome: 'no_access', ended_how: 'no_access' })] } },
  { name: 'not delivered: a reason the shop wrote itself', input: ended({ reason: 9 }, { attempt: [{ id: 5, said_at: '2027-03-04T09:12:00.000Z', ahead: 0 }], reason: [{ id: 9, code: null, name: 'Dog in the yard' }] }), expect: { rows: [changed({ ended_at: '2027-03-04T09:12:00.000Z', outcome: 'Dog in the yard', ended_how: 'other' })] } },

  { name: 'an order that asks for the next round goes on it, with the time it was promised', input: asks([yard()]), expect: put() },
  { name: 'on a round let out already its customer hears it at once', input: asks([yard({ state: 'ready' })]), expect: put({ released_at: NOW }) },
  { name: 'a round that should have left goes now', input: asks([yard({ starts_at: '2027-03-04T09:00:00.000Z' })]), expect: put({ window_from: NOW, comes_at: '2027-03-04T09:35:00.000Z' }) },
  { name: 'it is the last on the round: nobody else is reached later', input: asks([yard()], [other(41), other(44)], { inputs: { minutes: 10 } }), expect: put({ position: 5, comes_at: '2027-03-04T09:56:00.000Z' }) },
  { name: 'the round that leaves first is the next one', input: asks([yard({ id: 4, starts_at: '2027-03-04T09:40:00.000Z' }), yard()]), expect: put() },
  { name: 'a round that would come too late is not taken: it waits in the list', input: asks([yard({ starts_at: '2027-03-04T10:01:00.000Z' })]), expect: WAITS },
  { name: 'as late as the shop lets pass: on it, and the stop says when it is there', input: asks([yard({ starts_at: '2027-03-04T10:00:00.000Z' })]), expect: put({ window_from: '2027-03-04T10:00:00.000Z', comes_at: '2027-03-04T10:15:00.000Z' }) },
  { name: 'a shop that lets nothing be late: one minute after what was promised waits', input: asks([yard({ starts_at: '2027-03-04T09:46:00.000Z' })], [], { set: { next_grace: 0 } }), expect: WAITS },
  { name: 'each stop before it takes its time as well', input: asks([yard()], [other(41), other(42), other(43), other(44)]), expect: WAITS },
  { name: 'as many minutes as the shop says it takes', input: asks([yard()], [other(41), other(42)], { set: { round_minutes: 5 } }), expect: put({ position: 3, comes_at: '2027-03-04T09:55:00.000Z' }) },
  { name: 'with no time promised only the round itself has to be back', input: asks([yard({ starts_at: '2027-03-04T11:00:00.000Z' })], [], { inputs: { by: null } }), expect: { rows: [changed({ run_id: 3, position: 1, state: 'planned', comes_at: '2027-03-04T11:15:00.000Z' }, 'stops', 30)] } },
  { name: 'a full van takes no more', input: asks([yard()], [other(41)], { vans: [{ ...VAN, max_stops: 1 }] }), expect: WAITS },
  { name: 'a full van, and another round in time: that one', input: asks([yard({ id: 2, vehicle_id: 6 }), yard({ starts_at: '2027-03-04T09:35:00.000Z' })], [other(41, { run_id: 2 })], { vans: [VAN, { ...VAN, id: 6, max_stops: 1 }] }), expect: put({ window_from: '2027-03-04T09:35:00.000Z', comes_at: '2027-03-04T09:50:00.000Z' }) },
  { name: 'a stop called back gave its place back', input: asks([yard()], [other(41, { state: 'withdrawn' })], { vans: [{ ...VAN, max_stops: 1 }] }), expect: put({ position: 2 }) },
  { name: 'a van that must not drive, one out of use, a round with none: not taken', input: asks([yard(), yard({ id: 4, vehicle_id: 6 }), yard({ id: 6, vehicle_id: null })], [], { vans: [{ ...VAN, has_bar: 1 }, { ...VAN, id: 6, active: 0 }] }), expect: WAITS },
  { name: 'a round that left a moment ago takes no more', input: asks([yard({ state: 'out' })]), expect: WAITS },
  { name: 'a round of another day is not the next one', input: asks([yard({ day: '2027-03-05' })]), expect: WAITS },
  { name: 'an order for another day waits for the office', input: asks([yard({ day: '2027-03-05' })], [], { inputs: { day: '2027-03-05' } }), expect: WAITS },
  { name: 'the shop plans by hand: every stop waits', input: asks([yard()], [], { set: { next_round: false } }), expect: WAITS },
  { name: 'a stop that is on a round is left where it is', input: asks([yard()], [], { stops: [its({ state: 'planned', run_id: 9 })] }), expect: WAITS },
  { name: 'made a second time, only the second stop goes', input: asks([yard()], [], { stops: [its({ id: 29, state: 'withdrawn' }), its({ turn: 2 })] }), expect: put() },
  { name: 'a stop nobody could work out, or with no address: the office first', input: asks([yard()], [], { stops: [its({ needs_look: true })] }), expect: WAITS },
  { name: 'no stop, nothing to put anywhere', input: asks([yard()], [], { stops: [] }), expect: WAITS },
  { name: 'an order whose app lets an address go early: said of its stop, on a round', input: asks([yard()], [], { inputs: { forget: true } }), expect: put({ details_early: true }) },
  { name: 'and of one that waits in the list, also where the shop plans by hand', input: asks([yard()], [], { inputs: { forget: true }, set: { next_round: false } }), expect: { rows: [changed({ details_early: true }, 'stops', 30)] } },
  { name: 'called back: the round itself is not touched', input: { ...asks([yard()]), phase: 'reverse' }, expect: WAITS },
];
