/** THE SHARED TABLET: Adminium draws it, keeps the PINs and makes one row for each press; what stands on it is said here. */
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
