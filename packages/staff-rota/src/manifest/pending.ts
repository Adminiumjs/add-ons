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

/**
 * How old hours go: Adminium's nightly pass removes what is older than the
 * law asks for, and leaves whoever is on hold. One class, so that every row of
 * a week goes in the same night: `kept_from` is the end of the week on the
 * week, its stays, their versions and what a pay file says of them, and the
 * day itself on a tap and a correction, which wait for the stay they made. A
 * pay file and its bytes are not among them.
 */
export const HOURS_KEPT: Doc = {
  key: 'hours-worked',
  label: words('Hours worked'),
  what: words('Taps, stays at work with every version, corrections, the hours of each week and the lines of pay files. The pay files stay.'),
  tables: ['sheets', 'stints', 'stint_versions', 'export_lines', 'corrections', 'taps'],
  person: { sheets: 'person_id', stints: 'person_id', stint_versions: 'person_id', export_lines: 'person_id', corrections: 'person_id', taps: 'person_id' },
  keep: { n: 2, unit: 'years', from: ['kept_from'] },
  then: 'delete',
  law: 'working-time',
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
  { word: 'pinDoors', place: 'the manifest, beside `roles`; it asks for `minAdminiumVersion` 0.4.17', value: [CLOCK_DOOR], until: 'Nobody can clock in on a shared tablet: `settings.tablet` is off, and the screens say what it needs.' },
  { word: "access: 'named'", place: 'person_private, person_contact, member_private, member_pay, taps, stints, stint_versions, sheets, corrections, exports, export_lines, messages', value: 'named', until: 'A role of the business that was given every table reads these too.' },
  { word: 'timestamp?', place: 'ledger `hours`, action `correct`: the inputs `came` and `left`', value: 'timestamp?', until: 'They are handed over as text and read by `momentOf`.' },
  { word: 'moments handed over as instants', place: 'every read and input of the ledger `hours`, on SQLite. Then `momentsOf` in src/ledger/read.ts goes, and `tap.ts` and `correct.ts` read with `momentOf`', until: 'A moment comes on the server’s own clock with no zone; `momentsOf` finds the zone from the stamp of the save. A tap that waited cannot be read like that and makes no hours when it is caught up.' },
  { word: 'a moment kept to the instant', place: 'every moment, on SQLite and MySQL; until it is there, a sentence on the settings page (src/pages/setup/settings), shown only where the database is one of these two and the server’s own clock is not UTC', until: 'On a server whose own clock is not UTC, the hour that is there twice in autumn is kept once: a stay in it is an hour short. A server on UTC keeps it.' },
  {
    word: 'a tap kept when it was asked and not answered in time',
    place: 'ledger `hours`, action `tap`: `unavailable.allow` holds for a failed answer too (too slow, or wrong), with a receipt that waits, and Adminium asks again by itself. Then the `it.fails` in src/contract/door.contract.test.ts turns red, and `LATER` in src/pages/me/session.ts goes',
    value: { allow: { read: 'members', column: 'taps_kept' } },
    until: 'The tap is refused and nothing is saved: the phone keeps it and sends it again under the same key.',
  },
  // Whoever may answer a correction, and never `may: 'create'`: every member of staff may ask for a correction, and would work out other people's hours.
  { word: 'again', place: 'ledger `hours`, action `tap`; and on the clearing-up page (src/pages/hours/clear-up) a list of the taps without a stay, each with "Work out now"', value: { table: 'corrections', may: 'update' }, until: 'The person’s next tap makes the stays that are missing. A list of such taps can be shown, but has no button.' },
  { word: 'a posting on a leave request', place: 'ledger `days`, action `away`: the caller is another app', until: 'Absences are written by hand, or by an app that saves a request as a plain row.' },
  { word: 'recordClasses', place: 'the manifest, beside `roles`: today only an app may have it, and the nightly pass and the page "Record keeping" read apps alone. With it `REMOVES` in src/shared/keeping.ts goes to true', value: [HOURS_KEPT], until: 'Hours stay for ever. The page "Old hours" says so, and names the days they would go on.' },
  { word: 'a class that waits for a yes', place: 'the class `hours-worked`: its years are `settings.keep_years`, and nothing goes unless `settings.keep_agreed` is the same number', value: { table: 'settings', years: 'keep_years', agreed: 'keep_agreed', since: 'keep_agreed_at' }, until: 'As above. `recordClasses` alone must not be switched on without it: the first night after an update would count, and a week later remove, with nobody asked.' },
  { word: "keep: 'working-time'", place: 'who a person is for the tools that find, export and erase (`people`)', value: 'working-time', until: 'Hours are not offered for erasing there.' },
  { word: 'an invitation for somebody an add-on lists', place: '`people.user_id`', until: 'The planner picks an account that is there already; it is not in `belongs`, so it gives no rows by itself.' },
  { word: 'people read from another app', place: 'People, "Add people" (src/pages/setup/people): a third way beside typing and a list, "Take over from another app"', until: 'An add-on reads no table of an app it is not attached to. The planner types the people in or brings a list.' },
  // `shifts` never posts into a ledger with its `member_id` mapped: a row with an open receipt keeps what it posted, and every swap would be refused.
  { word: 'exchange and hand (effects of a state)', place: '`requests.states.effects`, at `approved`: `exchange` of `member_id` between `shift_id` and `other_shift_id` for a swap, `hand` for taking an open shift and for giving one away', until: 'An approved swap changes no shift by itself: the lead moves both.' },
  { word: 'presses the tablet kept (`/api/v1/pin-noted`)', place: 'the clearing-up page (src/pages/hours/clear-up): the lead’s list, those marked `fits` first, then the rest with "None of these count" (`POST /api/v1/pin-noted/close`, for one tablet and one span of arrival). What fits stays open and is counted in `left` unless `fitting: true` is sent; the list holds 5,000, and `more` says that there are others', until: 'Nothing is kept: there is no shared tablet yet.' },
  { word: 'a history that leaves a role out', place: '`shifts`: who reads its history (the planner and the lead of the place, never colleagues)', until: 'Its history holds no earlier values (`quietly`): those stand in the audit log alone.' },
  { word: 'a page that opens without a signal', place: 'the screen `staff-rota-me`', until: 'My shifts needs a connection to open.' },
  { word: 'text messages of an add-on', place: 'src/messages and `settings.texts_on`', until: 'News of the rota goes by e-mail and in Adminium.' },
];
