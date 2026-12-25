/** The business itself: how it delivers, where from, with what, and who drives. */
import { bool, choice, createdAt, day, empty, en, fk, int, moment, personal, picture, pk, sentOnce, stamped, becomes, eq, text, worked, yes, all, type Doc } from './build.ts';

export const settings: Doc = {
  ref: 'settings',
  label: en('Delivery settings'),
  labelPlural: en('Delivery settings'),
  columns: [
    pk,
    text('business_name', 'Business name', 120, empty),
    text('phone', 'Phone customers and drivers can call', 40, empty),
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
    bool('take_later', 'Let orders through when a delivery cannot be made at once', true),
    // Asked once when the add-on is set up: work on a private phone needs an agreement.
    { ref: 'own_phone_note', type: 'bool', nullable: true, label: en('Drivers use their own phones') },
    bool('setup_done', 'Set up', false),
  ],
};

export const depots: Doc = {
  ref: 'depots',
  label: en('Depot'),
  labelPlural: en('Depots'),
  keyField: 'name',
  columns: [
    pk,
    text('name', 'Name', 120),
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
  label: en('Vehicle'),
  labelPlural: en('Vehicles'),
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

export const vehicleFaults: Doc = {
  ref: 'vehicle_faults',
  label: en('Fault'),
  labelPlural: en('Faults'),
  keyField: 'text',
  indexes: [['vehicle_id', 'state']],
  states: { column: 'state', initial: 'open', moves: { open: [{ to: 'fixed', roles: ['planner'] }], fixed: [{ to: 'open', roles: ['planner'] }] } },
  columns: [
    pk,
    fk('vehicle_id', 'Vehicle', 'vehicles'),
    text('text', 'What is wrong', 500),
    text('photo', 'Photo', 64, { nullable: true, rules: picture(10) }),
    bool('stops_use', 'The van must not drive', false),
    worked('bars', 'Keeps the van here', { if: [all(eq('state', 'open'), eq('stops_use', true)), 1, 0] }),
    choice('state', 'State', { open: 'Open', fixed: 'Fixed' }, { default: 'open' }),
    text('raised_by', 'Reported by', 36, { nullable: true, rules: { staff: true, stamp: { set: 'user-id', on: 'create' } } }),
    text('raised_name', 'Reported by', 120, stamped('user-name', 'create')),
    moment('fixed_at', 'Fixed', stamped('now', becomes('state', 'fixed'))),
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
  columns: [
    pk,
    text('user_id', 'Signs in as', 36, { nullable: true, unique: true, rules: { staff: true } }),
    text('name', 'Name', 120),
    text('phone', 'Phone', 40, personal()),
    bool('active', 'Drives now', true),
    createdAt,
  ],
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
