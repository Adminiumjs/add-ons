/**
 * The ledgers: what an app's order may do here, and what a round and the door
 * write onto a stop. The code that answers is `src/ledger/server.ts`.
 *
 * FOUR LEDGERS, ONE PAPER TRAIL. `stops` is the apps' door: an order becomes a
 * stop, its lines the things to deliver. `rounds` is the add-on's own: a round
 * let out or left, a hand-over or a try, each written onto its stops one by
 * one, because only a row that is itself written is heard by the mails and by
 * the order it came from. `details` empties what says who somebody is: apart,
 * because one ledger may write twenty columns of a table and no more. `yard`
 * puts a new stop on a round that still stands in the yard, where its order asks
 * for that: apart, so that an app only names it where this version is there.
 */
import { choice, empty, en, int, moment, pk, text, type Doc } from '../manifest/build.ts';
import { HOLDS_PEOPLE } from '../shared/forget.ts';

export const stopReceipts: Doc = {
  ref: 'stop_receipts',
  label: en('Posting'),
  labelPlural: en('Postings'),
  columns: [
    pk,
    text('source_table', 'Table', 96, { rules: { tableRef: true } }),
    text('source_row', 'Row', 64),
    text('source_line', 'Line', 64),
    text('line_table', 'Line’s table', 96, { rules: { tableRef: true } }),
    text('ledger', 'Ledger', 40),
    text('action', 'Action', 40),
    text('posting', 'Rule', 40),
    choice('phase', 'Step', { reserve: 'Held', post: 'Handed over', reverse: 'Taken back' }),
    int('round', 'Time'),
    choice('state', 'State', { planned: 'Done', unplanned: 'Sent later' }),
    int('rows', 'Rows'),
    text('add_on_version', 'Version', 32),
    choice('origin', 'Where from', { staff: 'Staff', public: 'Customer', system: 'Adminium' }),
    text('by', 'By', 64),
    moment('at', 'When'),
    moment('held_until', 'Held until', empty),
  ],
};

/** The columns an app may hand over that a later change of the order writes again, at most twenty with the code's own. */
export const REWRITTEN = ['name', 'phone', 'email', 'line1', 'line2', 'postcode', 'town', 'country', 'note', 'amount_open', 'wanted_day', 'window_from', 'window_to'] as const;
const OWN = ['place', 'state', 'changed_at', 'recalled', 'needs_look', 'address_key', 'given_mark'] as const;

const settings = { as: 'set', table: 'settings', by: [{ column: 'id', from: 'setting.id' }] };
/** Every stop this order ever had here: the newest is the one that counts. */
const itsStops = { as: 'stops', table: 'stops', by: [{ column: 'source_table', from: 'source.table' }, { column: 'source_row', from: 'source.row' }], limit: 100 };
const theirRounds = { as: 'runs', table: 'runs', by: [{ column: 'id', from: 'stops.run_id' }] };
/** A new stop has no row of its own to hold, so stops are made one after another. */
const oneAtATime = [{ read: 'set', column: 'id', table: 'settings' }];
const later = { allow: { read: 'set', column: 'take_later' } };


/** What an order hears back of its stop: eight, the most a posting takes. */
export const TOLD = ['state', 'ended_at', 'outcome', 'stage', 'window_from', 'window_to', 'run_day', 'again_on'] as const;

export const ledgers: Doc[] = [
  {
    id: 'stops',
    receipts: 'stop_receipts',
    refusal: 'value',
    writes: {
      stops: { insert: ['reference', 'language', 'currency', 'package_count', 'source_table', 'source_row', 'turn', 'state', 'needs_look'], update: { by: ['id'], set: [...REWRITTEN, ...OWN] } },
      stop_items: { insert: ['stop_id', 'name', 'quantity', 'unit', 'item_note', 'source_table', 'source_line'], update: { by: ['id'], set: ['name', 'quantity', 'unit', 'item_note', 'gone'] } },
    },
    actions: {
      /**
       * The order has a stop, or has it no longer. Posted once, never again on
       * a change: the stop answers the order only as long as the order holds
       * the posting that made it, and a second posting would be another one.
       *
       * It is the one that says whom its rows hold: they are found by the
       * posting that added the stop. `address` only writes on it, so an app
       * that removes a person names the posting that says `stop`.
       */
      stop: {
        inputs: { reference: 'text', language: 'text?', currency: 'text?', package_count: 'number?' },
        phases: ['post', 'reverse'],
        reads: [settings, itsStops, theirRounds],
        locks: oneAtATime,
        writes: ['stops'],
        unavailable: later,
        tells: { table: 'stops', columns: [...TOLD] },
        holdsPeople: HOLDS_PEOPLE,
      },
      /** Who and where. Posted again when the order's address changes; its rule's name sorts after the stop's, so the stop is there. */
      address: {
        inputs: {
          name: 'text?', line1: 'text?', line2: 'text?', postcode: 'text?', town: 'text?', country: 'text?', phone: 'text?', email: 'text?',
          note: 'text?', amount_open: 'decimal?', wanted_day: 'date?',
        },
        phases: ['post', 'reverse'],
        reads: [settings, itsStops, theirRounds],
        locks: oneAtATime,
        writes: ['stops'],
        unavailable: later,
      },
      line: {
        inputs: { name: 'text', quantity: 'decimal?', unit: 'text?', note: 'text?' },
        phases: ['post', 'reverse'],
        reads: [settings, itsStops, { as: 'items', table: 'stop_items', by: [{ column: 'stop_id', from: 'stops.id' }], limit: 1000 }],
        locks: oneAtATime,
        writes: ['stop_items'],
        unavailable: later,
      },
    },
  },
  {
    id: 'rounds',
    receipts: 'stop_receipts',
    refusal: 'value',
    writes: {
      stops: { update: { by: ['id'], set: ['released_at', 'loaded_at', 'left_news_at', 'ended_at', 'outcome', 'ended_how', 'state', 'left_note', 'before', 'settings_id', 'run_id', 'position', 'left_run_id', 'on_way_said_at', 'window_from', 'window_to', 'kept_from', 'kept_to', 'again_on', 'told_off'] } },
      late_acts: { update: { by: ['id'], set: ['stop_id'] } },
    },
    actions: {
      round: {
        inputs: { what: 'text' },
        phases: ['post', 'reverse'],
        reads: [{ as: 'run', table: 'runs', by: [{ column: 'id', from: 'source.row' }] }, { as: 'stops', table: 'stops', by: [{ column: 'run_id', from: 'run.id' }], limit: 500 }, settings],
        locks: [{ read: 'run', column: 'id', table: 'runs' }],
        writes: ['stops'],
      },
      end: {
        inputs: { stop: 'link', how: 'text?', reason: 'link?' },
        phases: ['post'],
        reads: [
          { as: 'stop', table: 'stops', by: [{ column: 'id', from: 'input.stop' }] },
          // The row just added, whichever of the two it is: the other read finds another stop's row or none, and the code takes neither.
          { as: 'handover', table: 'handovers', by: [{ column: 'id', from: 'source.row' }] },
          { as: 'attempt', table: 'tries', by: [{ column: 'id', from: 'source.row' }] },
          { as: 'reason', table: 'fail_reasons', by: [{ column: 'id', from: 'input.reason' }] },
          // The rest of its round: each of them has one stop fewer before it.
          { as: 'stops', table: 'stops', by: [{ column: 'run_id', from: 'stop.run_id' }], limit: 500 },
          settings,
        ],
        // The round first: two doors of one round wait for each other there, not on each other's stops.
        locks: [{ read: 'stop', column: 'run_id', table: 'runs' }, { read: 'stop', column: 'id', table: 'stops' }],
        writes: ['stops'],
      },
      /** A message beside the stop is linked to it. One that takes the driver's own hand-over back does more: until the office answers, the stop is not delivered, and not failed either. */
      doubt: {
        inputs: { stop: 'number?' },
        phases: ['post'],
        reads: [
          { as: 'act', table: 'late_acts', by: [{ column: 'id', from: 'source.row' }] },
          { as: 'stop', table: 'stops', by: [{ column: 'id', from: 'input.stop' }] },
          { as: 'handovers', table: 'handovers', by: [{ column: 'stop_id', from: 'stop.id' }], limit: 100 },
        ],
        locks: [{ read: 'stop', column: 'id', table: 'stops' }],
        writes: ['stops', 'late_acts'],
      },
    },
  },
  {
    id: 'yard',
    receipts: 'stop_receipts',
    refusal: 'value',
    writes: { stops: { update: { by: ['id'], set: ['run_id', 'position', 'state', 'released_at', 'window_from', 'window_to', 'comes_at', 'details_early'] } } },
    actions: {
      /**
       * The order's new stop goes on the next round of today that has room and is there in time (`next.ts`). Said in the
       * save that says `stop`, by a rule that fires on a column of its own: a rule fired beside a version without this
       * action would refuse the order's save. Given back where the stop is, never at the column's "no": a new order says
       * that too. One save runs its ledgers by name, so this one's comes after `stops`:
       * before it there is no stop yet. Nothing is refused: where no round fits, the stop waits in the list. Never said
       * again: a stop the office has moved is the office's. `forget`: the app lets an address go early, so the stop does
       * too, whether it goes on a round or not.
       */
      next: {
        inputs: { day: 'date?', by: 'timestamp?', minutes: 'number?', forget: 'bool?' },
        phases: ['post', 'reverse'],
        reads: [
          settings,
          itsStops,
          // By the day the order says, not the stop's: what is locked must be known before this very save has made the stop.
          { as: 'runs', table: 'runs', by: [{ column: 'day', from: 'input.day' }], where: [{ column: 'state', in: ['planning', 'ready'] }], limit: 200 },
          { as: 'vans', table: 'vehicles', by: [{ column: 'id', from: 'runs.vehicle_id' }] },
          { as: 'riding', table: 'stops', by: [{ column: 'run_id', from: 'runs.id' }], limit: 1000 },
        ],
        // One order after another; and each round itself, so that one that is just leaving takes nothing more.
        locks: [...oneAtATime, { read: 'runs', column: 'id', table: 'runs' }],
        writes: ['stops'],
        unavailable: later,
      },
    },
  },
  {
    id: 'details',
    receipts: 'stop_receipts',
    refusal: 'value',
    writes: {
      stops: { update: { by: ['id'], set: [...HOLDS_PEOPLE.stops, 'emptied', 'reference'] } },
      stop_items: { update: { by: ['id'], set: [...HOLDS_PEOPLE.stop_items] } },
      handovers: { update: { by: ['id'], set: [...HOLDS_PEOPLE.handovers, 'emptied'] } },
      tries: { update: { by: ['id'], set: [...HOLDS_PEOPLE.tries, 'emptied'] } },
      late_acts: { update: { by: ['id'], set: [...HOLDS_PEOPLE.late_acts] } },
    },
    actions: {
      /** A person's details go, from the stop and from every row that was written about it. */
      forget: {
        inputs: { stop: 'link' },
        phases: ['post'],
        reads: [
          { as: 'stops', table: 'stops', by: [{ column: 'id', from: 'input.stop' }] },
          { as: 'stop_items', table: 'stop_items', by: [{ column: 'stop_id', from: 'stops.id' }], limit: 1000 },
          { as: 'handovers', table: 'handovers', by: [{ column: 'stop_id', from: 'stops.id' }], limit: 200 },
          { as: 'tries', table: 'tries', by: [{ column: 'stop_id', from: 'stops.id' }], limit: 200 },
          { as: 'late_acts', table: 'late_acts', by: [{ column: 'stop_ref', from: 'stops.id' }], limit: 200 },
        ],
        locks: [{ read: 'stops', column: 'id', table: 'stops' }],
      },
    },
  },
];

