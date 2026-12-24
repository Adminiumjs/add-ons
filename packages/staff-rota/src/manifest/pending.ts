/**
 * WHAT WAITS FOR A NEWER ADMINIUM, and nowhere else: each word that is not in
 * the oldest one this add-on runs on yet (`FLOOR`), the place it goes to, and
 * what stands there until then. Nothing in this file is in `manifest.json`.
 *
 * When the word is there: move its entry to its place, raise `FLOOR` in
 * `index.ts`, and take it out of `PENDING`.
 */
import { words, type Doc } from './words.ts';

/** The shared tablet: the people of a place and their PIN, four buttons, and one tap for each press. */
export const CLOCK_DOOR: Doc = {
  id: 'clock',
  title: words('Clock in and out'),
  people: {
    table: 'members',
    who: 'person_id',
    name: 'short_name',
    place: 'place_id',
    where: [{ column: 'active', eq: true }],
    number: 'staff_no',
    here: { column: 'clock_state', in: ['in', 'break'] },
    user: 'user_id',
  },
  places: { table: 'places', name: 'name', timeZone: 'time_zone' },
  keepers: { table: 'members', place: 'place_id', user: 'user_id', while: 'lead' },
  acts: [
    { id: 'in', icon: 'in', label: words('In'), done: words('In at {time}.'), first: { column: 'clock_state', in: ['out'] }, create: { table: 'taps', set: { kind: 'in' } } },
    { id: 'break', icon: 'break', label: words('Break'), done: words('Break since {time}.'), first: { column: 'clock_state', in: ['in'] }, create: { table: 'taps', set: { kind: 'break' } } },
    { id: 'back', icon: 'back', label: words('Back'), done: words('Back at {time}.'), first: { column: 'clock_state', in: ['break'] }, create: { table: 'taps', set: { kind: 'back' } } },
    { id: 'out', icon: 'out', label: words('Out'), done: words('Out at {time}.'), first: { column: 'clock_state', in: ['in', 'break'] }, create: { table: 'taps', set: { kind: 'out' } } },
    // Only once a break is due that nobody recorded: it is asked, never assumed.
    { id: 'out-rested', icon: 'out', label: words('Out'), hint: words('I had my break'), done: words('Out at {time}.'), only: { column: 'break_due_at', past: true }, create: { table: 'taps', set: { kind: 'out', break_said: true } } },
  ],
  sortedUntil: 'ask_at',
  writes: { row: 'member_id', saidAt: 'said_at', saidOn: 'said_on', dayBefore: 'said_prev', device: 'device', codeRound: 'code_round', doubt: 'doubt', late: 'late', channel: { column: 'via', is: 'tablet' }, key: 'client_key' },
  next: { table: 'shifts', row: 'member_id', starts: 'starts_at', ends: 'ends_at', while: { column: 'week_state', in: ['published', 'past'] }, says: 'job_name', label: words('Your shift {value}'), none: words('No shift planned') },
  shows: [
    { column: 'since', label: words('Since {value}') },
    { column: 'week_minutes', label: words('This week {value}'), as: 'minutes' },
    { column: 'changed_day', label: words('Your lead changed {value}'), more: [{ column: 'changed_minutes', label: words('That day {value}'), as: 'minutes' }, { column: 'changed_why', label: words('“{value}”') }] },
  ],
  settings: { on: 'tablet', digits: 'digits', names: 'tablet_names', here: 'who_is_in' },
};

export interface Pending {
  /** The word, as the manifest will write it. */
  word: string;
  /** The part of this add-on it goes to. */
  place: string;
  /** What it says, where that is decided. */
  value?: unknown;
  /** What stands there until then. */
  until: string;
}

export const PENDING: readonly Pending[] = [
  { word: 'pinDoors', place: 'the manifest, beside `roles`', value: [CLOCK_DOOR], until: 'Nobody can clock in on a shared tablet: `settings.tablet` is off, and the screens say what it needs.' },
  { word: "access: 'named'", place: 'person_private, member_private, taps, stints, stint_versions, sheets, corrections, exports, export_lines, messages', value: 'named', until: 'A role of the business that was given every table reads these too.' },
  { word: 'timestamp?', place: 'ledger `hours`, action `correct`: the inputs `came` and `left`', value: 'timestamp?', until: 'They are handed over as text and read by `momentOf`.' },
  { word: 'moments handed over as instants', place: 'every read and input of the ledger `hours`, on SQLite', until: 'A moment comes on the server’s own clock with no zone; `momentsOf` finds the zone from the stamp of the save. A tap that waited cannot be read like that and makes no hours when it is caught up.' },
  { word: 'a moment kept to the instant', place: 'every moment, on SQLite and MySQL', until: 'On a server whose own clock is not UTC, the hour that is there twice in autumn is kept once: a stay in it is an hour short. A server on UTC keeps it.' },
  { word: 'work out again', place: 'the ledger `hours`: a planned receipt that wrote nothing', until: 'The person’s next tap makes the stays that are missing. A list of such taps can be shown, but has no button.' },
  { word: 'a posting on a leave request', place: 'ledger `days`, action `away`: the caller is another app', until: 'Absences are written by hand, or by an app that saves a request as a plain row.' },
  { word: "keep: 'working-time'", place: 'who a person is for the tools that find, export and erase (`people`)', value: 'working-time', until: 'Hours are not offered for erasing there.' },
  { word: 'an invitation for somebody an add-on lists', place: '`people.user_id`', until: 'The planner picks an account that is there already; it is not in `belongs`, so it gives no rows by itself.' },
  { word: 'exchange and hand (effects of a state)', place: '`requests`, the move to `approved`', until: 'An approved swap changes no shift by itself: the lead moves both.' },
  { word: 'a page that opens without a signal', place: 'the screen `staff-rota-me`', until: 'My shifts needs a connection to open.' },
  { word: 'text messages of an add-on', place: 'src/messages and `settings.texts_on`', until: 'News of the rota goes by e-mail and in Adminium.' },
];
