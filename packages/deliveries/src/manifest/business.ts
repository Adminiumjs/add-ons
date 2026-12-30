/** The business itself: how it delivers, where from, with what, and who drives. */
import { bool, choice, createdAt, day, empty, en, fk, int, moment, personal, picture, pk, sentOnce, stamped, becomes, eq, text, worked, yes, all, type Doc } from './build.ts';

export const settings: Doc = {
  ref: 'settings',
  label: en('Delivery settings'),
  labelPlural: en('Delivery settings'),
  columns: [
    pk,
    text('business_name', 'Business name', 120, empty),
    // The shop's own, not a person's: it is printed for everybody who waits for a delivery.
    text('phone', 'Phone customers and drivers can call', 40, { nullable: true, rules: { personal: false } }),
    text('reply_to', 'Replies go to', 254, { nullable: true, rules: { personal: true, normalize: 'email' } }),
    choice('proof_door', 'Handed over at the door', { name: 'Ask for the name', signature: 'Ask for a signature', none: 'Ask for nothing' }, { default: 'name' }),
    choice('proof_left', 'Left somewhere', { photo: 'Ask for a photo', note: 'Ask for a note' }, { default: 'photo' }),
    int('window_minutes', 'Length of a delivery window in minutes', { default: 120, rules: { validation: { min: 15, max: 720 } } }),
    int('next_minutes', 'Minutes before arrival a customer is told', { default: 15, rules: { validation: { min: 5, max: 120 } } }),
    bool('tell_planned', 'Tell customers the day and the window', true),
    bool('tell_left', 'Tell customers the van has left', true),
    bool('tell_next', 'Tell customers the driver is on the way', true),
    bool('tell_done', 'Tell customers it was delivered', true),
    bool('tell_missed', 'Tell customers it could not be delivered', true),
    bool('texts_on', 'Send texts too', false),
    bool('show_ahead', 'Show customers how many stops come before theirs', true),
    bool('amount_shown', 'Show drivers the open amount', true),
    // Only for an app's order that asks for it. Off: it waits in the list, and the office puts it on.
    bool('next_round', 'Put an order that asks for it on the next round', true),
    // How much later than promised such a round may be there, its stop saying so; 0: never. And what each stop before it takes, the way included.
    int('next_grace', 'Minutes the next round may be there late', { default: 15, rules: { validation: { min: 0, max: 120 } } }),
    int('round_minutes', 'Minutes each stop of a round takes', { default: 8, rules: { validation: { min: 1, max: 60 } } }),
    // Only for an app's order that asks for it, too: see `automations.ts`.
    int('details_days', 'Days an order’s name and address stay after its delivery', { default: 30, rules: { validation: { min: 1, max: 365 } } }),
    bool('take_later', 'Let orders through when a delivery cannot be made at once', true),
    // Asked once when the add-on is set up: work on a private phone needs an agreement.
    { ref: 'own_phone_note', type: 'bool', nullable: true, label: en('Drivers use their own phones') },
    bool('setup_done', 'Set up', false),
    // For an Adminium that does not say which clock its mails are written by: the zone somebody looked and found right.
    text('clock_said', 'Time zone somebody found right', 64, empty),
    // Where somebody stopped, so that another day, or another person, goes on from there.
    int('setup_step', 'Step of the set-up', { nullable: true, rules: { validation: { min: 1, max: 9 } } }),
    // 1 for Monday to 7 for Sunday.
    text('open_days', 'Days with deliveries', 7, { default: '123456' }),
  ],
};

export const depots: Doc = {
  ref: 'depots',
  label: en('Depot'),
  labelPlural: en('Depots'),
  keyField: 'name',
  columns: [
    pk,
    // Empty until somebody gives it one: most shops have one depot, and call it that.
    text('name', 'Name', 120, empty),
    text('line1', 'Street and number', 200, empty),
    text('postcode', 'Postcode', 20, empty),
    text('town', 'Town', 120, empty),
    text('country', 'Country', 2, empty),
    { ref: 'place', type: 'json', nullable: true, label: en('Place on the map'), rules: { place: true } },
    bool('active', 'In use', true),
    createdAt,
  ],
};

export const vehicles: Doc = {
  ref: 'vehicles',
  label: en('Van'),
  labelPlural: en('Vans'),
  keyField: 'name',
  columns: [
    pk,
    text('name', 'Name', 80),
    text('plate', 'Number plate', 20, empty),
    bool('over_2_8t', 'Heavier than 2.8 t', false),
    int('max_stops', 'Most stops in a round', { nullable: true, rules: { validation: { min: 1, max: 500 } } }),
    day('inspection_due', 'Inspection due', empty),
    day('service_due', 'Service due', empty),
    fk('depot_id', 'Depot', 'depots', empty),
    bool('active', 'In use', true),
    // Above nought the van may not leave: a total takes one condition, so what bars it is added up, not counted.
    int('bars', 'Faults it must not drive with', { nullable: true, rules: { rollup: { from: 'vehicle_faults', via: 'vehicle_id', sum: 'bars' } } }),
    yes('has_bar', 'Must not drive', { gt: [{ coalesce: ['bars', 0] }, 0] }),
    createdAt,
  ],
};

export const FAULT_KEPT_DAYS = 400;
export const vehicleFaults: Doc = {
  ref: 'vehicle_faults',
  label: en('Fault'),
  labelPlural: en('Faults'),
  keyField: 'text',
  indexes: [['vehicle_id', 'state']],
  // A picture of a van and who reported it: gone as long after it was fixed as a stop after its round. One that is open stays, however old.
  expire: { after: 'fixed_at', days: FAULT_KEPT_DAYS, unless: { column: 'state', equals: 'open' } },
  states: { column: 'state', initial: 'open', moves: { open: [{ to: 'fixed', roles: ['planner'] }], fixed: [{ to: 'open', roles: ['planner'] }] } },
  columns: [
    pk,
    fk('vehicle_id', 'Van', 'vehicles'),
    text('text', 'What is wrong', 500),
    text('photo', 'Photo', 64, { nullable: true, rules: picture(10) }),
    bool('stops_use', 'The van must not drive', false),
    worked('bars', 'Keeps the van here', { if: [all(eq('state', 'open'), eq('stops_use', true)), 1, 0] }),
    choice('state', 'State', { open: 'Open', fixed: 'Fixed' }, { default: 'open' }),
    text('raised_by', 'Reported by', 36, { nullable: true, rules: { staff: true, stamp: { set: 'user-id', on: 'create' } } }),
    text('raised_name', 'Reported by', 120, stamped('user-name', 'create')),
    moment('fixed_at', 'Fixed on', stamped('now', becomes('state', 'fixed'))),
    text('fixed_name', 'Answered by', 120, stamped('user-name', becomes('state', 'fixed'))),
    // The office's answer: the driver who reported it reads it, and the name of who gave it.
    text('fixed_note', 'Answer from the office', 500, empty),
    sentOnce,
    createdAt,
  ],
};

export const drivers: Doc = {
  ref: 'drivers',
  label: en('Driver'),
  labelPlural: en('Drivers'),
  keyField: 'name',
  // Why somebody is away is nobody's to write down here, and from when to when is nobody's to read once it is over.
  states: {
    column: 'presence',
    initial: 'here',
    moves: { here: [{ to: 'away', roles: ['planner'] }], away: [{ to: 'here' }] },
    timed: [{ from: 'away', to: 'here', at: { column: 'away_to', time: '23:59' }, set: { away_from: null, away_to: null } }],
  },
  columns: [
    pk,
    text('user_id', 'Signs in as', 36, { nullable: true, unique: true, rules: { staff: true } }),
    text('name', 'Name', 120),
    text('phone', 'Phone', 40, personal()),
    bool('active', 'Drives now', true),
    // 1 for Monday to 7 for Sunday; empty for any day.
    text('days', 'Usually drives on', 7, empty),
    choice('presence', 'Here or away', { here: 'Here', away: 'Away for a time' }, { default: 'here' }),
    day('away_from', 'Away from', empty),
    day('away_to', 'Away until', empty),
    createdAt,
  ],
};

/** Fixed windows a customer is told. A shop with none has one laid around the time the van is expected. */
export const windows: Doc = {
  ref: 'windows',
  label: en('Time window'),
  labelPlural: en('Time windows'),
  keyField: 'starts',
  columns: [pk, text('starts', 'From', 5), text('ends', 'Until', 5)],
};

export const closedDays: Doc = {
  ref: 'closed_days',
  label: en('Closed day'),
  labelPlural: en('Closed days'),
  keyField: 'day',
  columns: [pk, day('day', 'Day', { unique: true }), text('name', 'Why', 120, empty)],
};

/** Where a shop drives, by postcode: "37170, 3718*, 37190-37199". A shop with none drives everywhere. */
export const areas: Doc = {
  ref: 'areas',
  label: en('Area'),
  labelPlural: en('Areas'),
  keyField: 'name',
  columns: [pk, text('name', 'Name', 80), text('postcodes', 'Postcodes', 500), text('days', 'Driven to on', 7, empty), bool('active', 'In use', true)],
};

export const failReasons: Doc = {
  ref: 'fail_reasons',
  label: en('Reason'),
  labelPlural: en('Reasons'),
  keyField: 'name',
  columns: [
    pk,
    // The seven that come with the add-on have a code, so a screen and a mail say them in the reader's language; one the shop adds has none.
    text('code', 'Short name', 40, { nullable: true, unique: true }),
    text('name', 'Reason', 120),
    { ref: 'names', type: 'json', nullable: true, label: en('Reason in other languages') },
    bool('again', 'Worth another try', true),
    bool('needs_photo', 'Ask for a photo', false),
    int('position', 'Order in lists', { default: 100 }),
    bool('active', 'In use', true),
  ],
};
