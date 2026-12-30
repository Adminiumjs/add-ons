/**
 * A stop: one address, on one day, with what is handed over there.
 *
 * WHO WRITES WHAT. The office writes the stop. An app's order writes it
 * through the ledger. The driver writes three things of it (on the way, the
 * pin is wrong, and why) and nothing else: what became of a stop is a row of
 * its own, a hand-over or a try, and that row moves the stop.
 *
 * IN DOUBT. A driver who says that a hand-over of theirs was pressed by
 * mistake cannot undo it, and nobody may go on reading "delivered": the stop
 * is in doubt until a hand-over or a try answers it. Until then it is on its
 * way for whoever asks from outside.
 *
 * WHILE THE VAN IS OUT NO STOP IS TAKEN OFF IT. A phone with no signal cannot
 * hear it, and its "delivered" an hour later must still land. So putting a
 * stop on a round is one save while that round still stands in the yard, and
 * taking one off is two: back to waiting first, which waits for the round,
 * then the round out of the row (`src/shared/on-a-round.ts` makes them).
 *
 * A ROUND THAT IS OVER KEEPS NO STOP NOBODY ANSWERED FOR. They wait again, with
 * no day, and keep which round left them (`left_run_id`): on no van is where
 * they are, and customer, counter and order are to read so.
 */
import { all, amount, any, becomes, bool, choice, createdAt, day, empty, en, eq, fk, int, isLate, moment, money, oneOf, personal, pk, stamped, text, worked, yes, type Doc } from './build.ts';
import { HAS_GONE, STAGE } from '../shared/stages.ts';
import { dayNews, ENDS, NEWS, news, offNews, OTHER_END } from '../status/news.ts';

export const STOP_KEPT_DAYS = 400;
/** A stop nobody delivered and nobody took out is let go so long after its day. */
export const LYING_DAYS = 60;

export const STOP_STATES = { waiting: 'Not on a round yet', planned: 'On a round', on_way: 'On its way', in_doubt: 'Being checked', delivered: 'Delivered', failed: 'Not delivered', withdrawn: 'Called back', cancelled: 'Cancelled' };
export const RUN_STATES_COPIED = { planning: 'Being put together', ready: 'Ready', out: 'On the road', done: 'Finished', closed: 'Closed', dropped: 'Dropped' };

const office = ['planner'];
const ON_A_ROUND = ['planned', 'on_way', 'in_doubt', 'delivered', 'failed'];
const inTheYard = ['planning', 'ready'];
/** Made by the new hand-over or try itself, whoever may add one. By hand only the office makes it: an older hand-over is there to be counted too, and would let a driver answer their own doubt with no word. */
const delivered: Doc = { to: 'delivered', roles: office, requires: { children: { handovers: 1 } } };
const failed: Doc = { to: 'failed', roles: office, requires: { children: { tries: 1 } } };
const byLedger = (to: string): Doc => ({ to, planned: true });
const partly = all(eq('state', 'delivered'), { lt: ['things_in', 'things_all'] });
const where = (column: string, values: string[]): Doc => ({ requires: { where: [{ column, in: values }] } });
/** Asked of what the round is, not of its state: the save that takes the stop off empties that one with the link. */
const notOut: Doc = { requires: { where: [{ column: 'van_out', eq: 0 }] } };
/** Nothing, as a number. */
const none: Doc = { div: [0, 0] };
const lying = (column: string): Doc => ({ column, plus: { days: LYING_DAYS } });
const lyingDay = (column: string): Doc => ({ column, time: '23:59', plus: { days: LYING_DAYS } });

export const stops: Doc = {
  ref: 'stops',
  label: en('Stop'),
  labelPlural: en('Stops'),
  keyField: 'reference',
  // An order called back and handed over again is a second stop, not the first one woken: `turn` counts them.
  unique: [['source_table', 'source_row', 'turn']],
  indexes: [['run_id', 'position'], ['state', 'wanted_day'], ['address_key']],
  belongs: [{ via: 'run_id' }],
  expire: { after: 'closes_at', days: STOP_KEPT_DAYS },
  // Another version of the app may ask for more; it is given no more than this, and never who or where.
  appGrants: { actions: ['read'], readable: ['id', 'reference', 'state', 'window_from', 'window_to', 'ended_at'] },
  states: {
    column: 'state',
    initial: 'waiting',
    moves: {
      waiting: [
        // The ledger's own as well: an order that asks for the next round (`src/ledger/next.ts`), and only while that round stands in the yard.
        { to: 'planned', roles: office, requires: { where: [{ column: 'run_id', isNull: false }, { column: 'run_state', in: [...inTheYard, 'out'] }] } },
        byLedger('withdrawn'),
        { to: 'cancelled', roles: office },
        delivered,
        failed,
      ],
      planned: [
        { to: 'waiting', roles: office, ...notOut },
        { to: 'on_way', ...where('run_state', ['out']) },
        delivered,
        failed,
        byLedger('withdrawn'),
        { to: 'cancelled', roles: office, ...notOut },
      ],
      on_way: [
        delivered,
        failed,
        { to: 'waiting', roles: office, ...notOut },
        byLedger('withdrawn'),
        { to: 'cancelled', roles: office, ...notOut },
      ],
      failed: [delivered, { to: 'waiting', roles: office }, byLedger('withdrawn'), { to: 'cancelled', roles: office }],
      // The wrong stop was tapped: the office says so with a try of its own, a driver beside the stop.
      delivered: [failed, byLedger('in_doubt')],
      in_doubt: [delivered, failed, byLedger('withdrawn'), { to: 'cancelled', roles: office }],
      withdrawn: [delivered],
      cancelled: [delivered],
    },
    timed: [
      { from: 'waiting', to: 'cancelled', at: { ...lyingDay('wanted_day'), or: [lying('created_at')] } },
      { from: 'planned', to: 'cancelled', at: { ...lyingDay('run_day'), or: [lying('created_at')] } },
      { from: 'on_way', to: 'cancelled', at: { ...lyingDay('run_day'), or: [lying('created_at')] } },
      { from: 'failed', to: 'cancelled', at: { ...lyingDay('run_day'), or: [lying('created_at')] } },
      { from: 'in_doubt', to: 'cancelled', at: { ...lyingDay('run_day'), or: [lying('created_at')] } },
    ],
    children: {
      handovers: { via: 'stop_id', createIn: Object.keys(STOP_STATES), moveOnCreate: 'delivered' },
      tries: { via: 'stop_id', createIn: ['waiting', 'planned', 'on_way', 'failed', 'delivered', 'in_doubt'], moveOnCreate: 'failed' },
    },
  },
  columns: [
    pk,
    // Who.
    text('name', 'Name', 120, personal()),
    text('phone', 'Phone', 40, personal()),
    text('email', 'Email', 254, personal({ normalize: 'email' })),
    text('language', 'Language', 12, empty),
    // Where.
    text('line1', 'Street and number', 200, personal()),
    text('line2', 'Address line 2', 200, personal()),
    text('postcode', 'Postcode', 20, personal()),
    text('town', 'Town', 120, empty),
    text('country', 'Country', 2, empty),
    { ref: 'place', type: 'json', label: en('Place on the map'), ...personal({ place: true }) },
    // Written by whoever writes the address (`shortOf`), not worked out: a column Adminium works out is one nobody can empty, and it would go on saying where somebody lives.
    text('address_key', 'Address in short', 160, personal({ normalize: 'code' })),
    // An order's address is the order's: the shop is asked, not the office. The mark moves each time the order gives it, and a save that changes the address without it is refused.
    int('given_mark', 'How often its order gave the address', empty),
    moment('given_at', 'Its order gave the address', stamped('now', { columns: ['given_mark'] })),
    // The mark is among them: MySQL keeps whole seconds and rounds them up, and an address said twice in one breath would seem written after its order gave it.
    moment('address_at', 'Address written', stamped('now', { columns: ['line1', 'line2', 'postcode', 'town', 'country', 'given_mark'] })),
    worked('address_ok', 'Address as in its order', { if: [any({ isNull: 'address_at' }, all({ isNull: 'given_mark' }, { isNull: 'address_given' }), { gte: [{ hoursBetween: ['address_at', 'given_at'] }, 0] }), 1, 0] }, { rules: { personal: true, validation: { min: 1 } } }),
    // Both written up to 1.0.58 and by nobody since. They stand here so that what is in them goes with the person, and the second so that such a stop's address is still its order's.
    text('address_said', 'Whole address', 600, personal()),
    text('address_given', 'Whole address, as the order gave it', 600, personal()),
    bool('emptied', 'A person’s details were removed', false),
    // Its app lets an address go early, and asked for the same here (`automations.ts`). The ledger's to say.
    bool('details_early', 'Its details go early', false),
    // What.
    text('reference', 'Reference', 80),
    text('note', 'Note for the driver', 500, personal()),
    money('amount_open', 'Open amount', empty),
    text('currency', 'Currency', 3, empty),
    int('package_count', 'Packages', empty),
    // When.
    day('wanted_day', 'Wanted on', empty),
    moment('window_from', 'Window from', empty),
    moment('window_to', 'Window to', empty),
    // A stop that came off its round has no window until it has a new day, on its customer's page and in the shop. What it had stands here, for the office to go on from.
    moment('kept_from', 'Window it had, from', empty),
    moment('kept_to', 'Window it had, to', empty),
    // Where from: empty for a stop typed or brought in by hand.
    text('source_table', 'Comes from', 96, { nullable: true, rules: { tableRef: true } }),
    text('source_row', 'Row it comes from', 64, empty),
    fk('receipt_id', 'Posting', 'stop_receipts', empty),
    int('turn', 'How often the shop has handed it over', { default: 1 }),
    // A line of a list brought in, by its number, door and day: two people who bring the same list make each stop once.
    text('import_key', 'Line of a list', 255, { ...personal(), unique: true }),
    moment('changed_at', 'Changed while the van was out', empty),
    bool('recalled', 'Do not deliver, bring it back', false),
    bool('needs_look', 'Could not be worked out', false),
    // On a round.
    fk('run_id', 'Round', 'runs', { nullable: true, rules: { requiredWhen: { column: 'state', in: ['planned', 'on_way'] }, changes: [{ while: { column: 'held', in: [0] } }] } }),
    int('position', 'Place in the round', empty),
    // When the van should be there, as worked out while an order put itself on the next round; the office reads from it how late that is. Gone with the round.
    moment('comes_at', 'Expected there', empty),
    // Its round went on or ended without it: one that was missed there and has another day since, or one nobody answered for. Counted there still.
    fk('left_run_id', 'Round that brought it back', 'runs', empty),
    // Said afterwards to have been handed over there, it is no miss of that round.
    yes('left_done', 'Delivered after all, as was said later', all(eq('state', 'delivered'), { isNull: 'run_id' })),
    worked('left_missed', 'Missed by the round before', { if: [eq('left_done', 1), 0, 1] }),
    // Written by the ledger as the van leaves and at each door, never above eleven: how many of its round come first.
    int('before', 'Stops before this one', empty),
    choice('run_state', 'State of the round', RUN_STATES_COPIED, { nullable: true, rules: { copy: { via: 'run_id', from: 'state', mode: 'always', follow: true, clearsWithLink: true } } }),
    day('run_day', 'Day of the round', { nullable: true, rules: { copy: { via: 'run_id', from: 'day', mode: 'always', follow: true, clearsWithLink: true } } }),
    text('placed_name', 'Put on its round by', 120, stamped('user-name', becomes('state', 'planned'))),
    moment('placed_at', 'Put on its round', stamped('now', becomes('state', 'planned'))),
    // Written for each stop when its round is let out and when it leaves: what the customer's messages wait for.
    moment('released_at', 'Its round was released', empty),
    moment('loaded_at', 'Left with the van', empty),
    // The same moment, written only while it is still news: a start heard an hour late is no message to anybody.
    moment('left_news_at', 'Customer to hear that it left', empty),
    // The office asked for the mail with the day and the link once more.
    moment('asked_at', 'Link asked for again', empty),
    /**
     * What the customer was told last: written as the mail with the day has gone, so that a round planned back and
     * forth writes to nobody twice, and one dropped before it went is no reason to stay silent. The day it was let out while the mail is due, `HAS_GONE` once it went.
     */
    day('day_mail', 'Mail with the day', stamped({ addDays: { date: 'released_at', days: 0 } }, { columns: ['released_at'] })),
    moment('told_at', 'Told the day', stamped('now', becomes('day_mail', HAS_GONE))),
    day('told_day', 'Day it was told', stamped({ copy: 'run_day' }, becomes('day_mail', HAS_GONE))),
    moment('told_from', 'Window it was told, from', stamped({ copy: 'window_from' }, becomes('day_mail', HAS_GONE))),
    moment('told_to', 'Window it was told, to', stamped({ copy: 'window_to' }, becomes('day_mail', HAS_GONE))),
    /**
     * What its customer was told holds no longer. `said`: they were told that nobody comes. `open`: the round went by
     * without an answer, so the day they were told is over and nobody has told them anything. Emptied by the next mail with a day.
     */
    choice('told_off', 'What was told holds no longer', { said: 'Told that nobody comes', open: 'Its day went by' }, empty),
    worked('day_news', 'Day not told yet', dayNews),
    worked('off_news', 'Not told yet that nobody comes', offNews),
    // Told the day within the half hour before the van left, or since: that mail has said it.
    worked('left_told', 'The day was told just now', { if: [any({ lt: [{ hoursBetween: ['told_at', 'left_news_at'] }, 0.5] }, { gte: [{ hoursBetween: ['left_news_at', 'told_at'] }, 0] }), 1, 0] }),
    moment('on_way_said_at', 'On its way, as the phone says', empty),
    moment('on_way_at', 'On its way since', stamped('now', becomes('state', 'on_way'))),
    worked('on_way_fresh', 'Heard within the hour', isLate('on_way_said_at', 'on_way_at', 60, 0, 1)),
    bool('pin_wrong', 'The place on the map is wrong', false),
    text('pin_note', 'What the driver says about the place', 300, personal()),
    // Set as the mail "delivered" has gone, taken out as another one put it right.
    bool('told_delivered', 'Customer was told it is delivered', false),
    // What became of it.
    choice('state', 'State', STOP_STATES, { default: 'waiting' }),
    moment('ended_at', 'Ended', empty),
    text('outcome', 'How it ended', 120, empty),
    // The same as the customer is told it: a mail says a choice in the reader's language, and a text as it stands.
    choice('ended_how', 'How it ended, as its customer reads it', { ...ENDS, ...OTHER_END }, empty),
    // Beside the place that was pressed, what the driver typed of it: only where it was left without anybody.
    text('left_note', 'Where it was left', 200, personal()),
    moment('ended_heard_at', 'Heard that it ended', stamped('now', becomes('state', 'delivered', 'failed'))),
    worked('ended_old', 'Heard half a day late', isLate('ended_at', 'ended_heard_at', 720, 1, 0)),
    day('again_on', 'Comes again on', empty),
    // The same for its customer's page, and only until it is on a round again: from then on the day of the round says it.
    day('again_said', 'New day its customer reads', stamped({ addDays: { date: 'again_on', days: 0 } }, { columns: ['again_on'] })),
    // What was handed over of it: whole things are counted by the piece, half a kilo or 2.5 metres as one thing that is there or not.
    int('things_all', 'Things to hand over', { nullable: true, rules: { rollup: { from: 'stop_items', via: 'stop_id', sum: 'pieces' } } }),
    int('things_in', 'Things handed over', { nullable: true, rules: { rollup: { from: 'stop_items', via: 'stop_id', sum: 'pieces_in' } } }),
    worked('part_in', 'Of it handed over', { if: [partly, 'things_in', none] }),
    worked('part_all', 'Of so many', { if: [partly, 'things_all', none] }),
    text('part_said', 'Handed over', 24, { nullable: true, rules: { formula: { join: ['part_in', ' / ', 'part_all'] } } }),
    bool('rest_settled', 'What lacked is settled', false),
    yes('rest_open', 'What lacked is not settled', all(partly, eq('rest_settled', false))),
    int('tries_count', 'Tries', { nullable: true, rules: { rollup: { from: 'tries', via: 'stop_id', count: true } } }),
    moment('closes_at', 'Kept from', stamped('now', becomes('state', 'delivered', 'withdrawn', 'cancelled'))),
    // Worked out.
    yes('on_round', 'Counts for its round', oneOf('state', ...ON_A_ROUND)),
    // One called back is not waited for: the driver brings it along and may end the round.
    yes('is_open', 'Still open', all(oneOf('state', 'planned', 'on_way'), eq('recalled', false))),
    yes('on_phone', 'On the driver’s phone', all(oneOf('run_state', 'ready', 'out', 'done'), oneOf('state', ...ON_A_ROUND))),
    yes('held', 'Stays on its round', any(oneOf('state', 'in_doubt', 'delivered', 'failed'), all(oneOf('state', 'planned', 'on_way'), eq('run_state', 'out')))),
    yes('van_out', 'Its van is out', eq('run_state', 'out')),
    worked('stage', 'How far it is', {
      if: [
        any(oneOf('state', 'withdrawn', 'cancelled'), all(eq('recalled', true), { neq: ['state', 'delivered'] })),
        STAGE.stopped,
        { if: [eq('state', 'delivered'), STAGE.delivered, { if: [eq('state', 'failed'), STAGE.failed, { if: [oneOf('state', 'on_way', 'in_doubt'), STAGE.onWay, { if: [eq('state', 'planned'), { if: [{ isNull: 'loaded_at' }, STAGE.planned, STAGE.onVan] }, STAGE.planned] }] }] }] },
      ],
    }),
    /**
     * The number under the page, the one that stands in the mails: the shop's own, asked once in the set-up. It follows
     * while the stop is open; a stop handed over lets go of the settings (the ledger does it), so that another number
     * is not written into years of them.
     */
    fk('settings_id', 'Delivery settings', 'settings', { nullable: true, rules: { default: { from: { table: 'settings', column: 'id' } } } }),
    text('call_us', 'Phone its customer reads', 40, { nullable: true, rules: { copy: { via: 'settings_id', from: 'phone', mode: 'always', follow: true } } }),
    // The one line of the customer's page that says more than its steps.
    text('news', 'What its customer reads', 24, { nullable: true, rules: { formula: news, options: { values: Object.entries(NEWS).map(([value, label]) => ({ value, label: en(label) })) } } }),
    // What a driver may know of the customer's mail address: whether there is one.
    worked('has_mail', 'Hears by mail', { if: [{ isNull: 'email' }, 0, 1] }, { rules: { personal: true } }),
    createdAt,
  ],
};

const lacks: Doc = { add: [{ coalesce: ['short', 0] }, { coalesce: ['damaged', 0] }] };
/** What is handed over at a stop. Written with the stop; the driver changes nothing of it but what is short or damaged. */
export const stopItems: Doc = {
  ref: 'stop_items',
  label: en('Thing to deliver'),
  labelPlural: en('Things to deliver'),
  keyField: 'name',
  indexes: [['stop_id']],
  belongs: [{ via: 'stop_id' }],
  // A row another row points at is never let go, so the lines go a day before their stop. Kept while the stop is still open, however old.
  expire: { after: 'created_at', days: STOP_KEPT_DAYS - 1, unless: { column: 'stop_lives', equals: 1 } },
  columns: [
    pk,
    fk('stop_id', 'Stop', 'stops'),
    text('name', 'Name', 200),
    amount('quantity', 'Quantity', { default: 1 }),
    text('unit', 'Unit', 40, empty),
    text('source_table', 'Comes from', 96, { nullable: true, rules: { tableRef: true } }),
    text('source_line', 'Line it comes from', 64, empty),
    // The stop and the place in its line of a list brought in: made once, whoever brings it.
    text('import_key', 'Line of a list', 40, { nullable: true, unique: true }),
    fk('receipt_id', 'Posting', 'stop_receipts', empty),
    bool('gone', 'Taken out of the order', false),
    amount('short', 'Missing', { nullable: true, rules: { validation: { min: 0 } } }),
    amount('damaged', 'Damaged', { nullable: true, rules: { validation: { min: 0 } } }),
    bool('not_wanted', 'Not taken by the customer', false),
    text('item_note', 'Note', 300, empty),
    choice('stop_state', 'State of the stop', STOP_STATES, { nullable: true, rules: { copy: { via: 'stop_id', from: 'state', mode: 'always', follow: true } } }),
    // Said beside its name on the customer's page: a line taken back is not coming. Nothing divided by nothing is empty.
    // Whole things count by the piece. What is measured counts as one thing, and lacks as a whole where any of it does.
    yes('is_whole', 'Counted by the piece', all({ lte: ['quantity', { floor: 'quantity' }] }, { lte: [lacks, { floor: lacks }] })),
    worked('pieces', 'Counts as', { if: [eq('gone', true), 0, { if: [eq('is_whole', 1), { round: 'quantity' }, 1] }] }),
    worked('pieces_in', 'Of it handed over', { if: [eq('gone', true), 0, { if: [eq('is_whole', 1), { max: [{ round: { sub: ['quantity', lacks] } }, 0] }, { if: [{ gt: [lacks, 0] }, 0, 1] }] }] }),
    // On its customer's page, beside how much was ordered, and only where the two differ.
    amount('came', 'Handed over', { nullable: true, rules: { formula: { if: [all(eq('stop_state', 'delivered'), eq('gone', false), { gt: [lacks, 0] }), { max: [{ sub: ['quantity', lacks] }, 0] }, none] } } }),
    worked('gone_mark', 'Is not coming', { if: [eq('gone', true), 1, { div: [0, 0] }] }),
    text('page_note', 'What its customer reads', 8, { nullable: true, rules: { formula: { join: ['gone_mark', '-gone'] }, options: { values: [{ value: '1-gone', label: en('Not coming') }] } } }),
    yes('stop_lives', 'Its stop is still open', oneOf('stop_state', 'waiting', 'planned', 'on_way', 'in_doubt', 'failed')),
    createdAt,
  ],
};
