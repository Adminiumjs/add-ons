/** What is set up once: the numbers a warning is measured by, the places, the jobs and the shifts that come back every week. */
import { bool, clockTime, date, empty, fk, account, hours, int, madeAt, moment, ofSample, one, pk, text, words, type Doc } from '../words.ts';

/**
 * Every number is shown and may be changed. The values here are a starting
 * point (`de`); the first run asks somebody to look at them and keeps who did
 * and when. None of them is called a legal check.
 */
const settings: Doc = {
  ref: 'settings',
  label: words('Rota settings'),
  columns: [
    pk,
    // The same in every row there could be, and once: so there is one row, and a link can be matched to it.
    int('only', 'The only row', { default: 1, unique: true, hidden: true }),
    // Whether leave may be saved elsewhere while this add-on cannot answer: it always may, and arrives later. Never switched off by a person.
    bool('away_kept', 'Absences are always kept', true, { hidden: true }),
    ofSample(),
    text('business_name', 'Name of the business', 80, empty),
    one('preset', 'Numbers taken from', { de: 'Germany', uk: 'United Kingdom', own: 'Our own' }, empty),
    hours('day_hours', 'Hours a day', 8),
    hours('day_hours_most', 'Hours a day at most', 10),
    hours('week_hours', 'Hours a week', 48, 168),
    hours('rest_hours', 'Hours of rest between two shifts', 11),
    hours('break_1_after', 'First break after hours', 6),
    int('break_1_minutes', 'First break, minutes', { default: 30, rules: { validation: { min: 0, max: 240 } } }),
    hours('break_2_after', 'Longer break after hours', 9),
    int('break_2_minutes', 'Longer break, minutes', { default: 45, rules: { validation: { min: 0, max: 240 } } }),
    int('break_piece', 'Shortest piece that counts as a break, minutes', { default: 15, rules: { validation: { min: 0, max: 60 } } }),
    int('break_ask_after', 'Ask about a missing break only from this many minutes over', { default: 5, rules: { validation: { min: 0, max: 60 } } }),
    hours('longest_without_break', 'Longest time without a break, hours', 6),
    hours('y_day_hours', 'Under 18: hours a day', 8),
    hours('y_day_with_breaks', 'Under 18: hours a day with breaks', 10),
    hours('y_week_hours', 'Under 18: hours a week', 40, 168),
    int('y_week_days', 'Under 18: days a week', { default: 5, rules: { validation: { min: 1, max: 7 } } }),
    hours('y_rest_hours', 'Under 18: hours of rest between two shifts', 12),
    hours('y_break_1_after', 'Under 18: first break after hours', 4.5),
    int('y_break_1_minutes', 'Under 18: first break, minutes', { default: 30, rules: { validation: { min: 0, max: 240 } } }),
    hours('y_break_2_after', 'Under 18: longer break after hours', 6),
    int('y_break_2_minutes', 'Under 18: longer break, minutes', { default: 60, rules: { validation: { min: 0, max: 240 } } }),
    hours('y_longest_without_break', 'Under 18: longest time without a break, hours', 4.5),
    clockTime('y_from', 'Under 18: not before', { default: '06:00' }),
    clockTime('y_to', 'Under 18: not after', { default: '20:00' }),
    int('notice_days', 'Days of notice for a changed shift', { default: 4, rules: { validation: { min: 0, max: 60 } } }),
    date('numbers_checked_on', 'Numbers looked at on', empty),
    account('numbers_checked_by', 'Numbers looked at by', { stamp: { set: 'user-id', on: { columns: ['numbers_checked_on', 'numbers_checked'] }, strict: true } }),
    // The numbers as they were then: what has changed since is told from them, with the old number beside the new one.
    text('numbers_checked', 'Numbers as they were looked at', 1000, empty),
    hours('forgot_after_hours', 'Ask about a missing clock-out this many hours after the shift', 2),
    hours('forgot_most_hours', 'Ask about a missing clock-out this many hours after the start, without a shift', 12),
    hours('late_out_hours', 'A clock-out belongs to a start at most this many hours before', 16),
    bool('tablet', 'Clock in on a shared tablet', false),
    int('digits', 'Digits of a PIN', { default: 4, rules: { validation: { min: 4, max: 6 } } }),
    bool('tablet_names', 'The tablet shows the names', true),
    bool('who_is_in', 'The tablet shows who is in', true),
    int('keep_years', 'Keep hours for years', { default: 2, rules: { validation: { min: 2, max: 30 } } }),
    // The years somebody has said yes to: hours go only while this is the number above. Changed, or emptied, nothing goes until somebody says yes again.
    int('keep_agreed', 'Old hours may go after years', { ...empty, rules: { validation: { min: 2, max: 30 } } }),
    account('keep_agreed_by', 'Said by', { stamp: { set: 'user-id', on: { columns: ['keep_agreed'] }, strict: true } }),
    moment('keep_agreed_at', 'Said at', { ...empty, rules: { stamp: { set: 'now', on: { columns: ['keep_agreed'] }, strict: true } } }),
    bool('texts_on', 'Send text messages', false),
    // Where setting up stands, so that somebody can stop and go on: another day, on another computer. Empty: nobody has begun.
    one('set_up', 'Setting up is at', { place: 'The place', people: 'The people', numbers: 'The numbers', tablet: 'The tablet', done: 'Done' }, empty),
  ],
};

const places: Doc = {
  ref: 'places',
  label: words('Place'),
  labelPlural: words('Places'),
  keyField: 'name',
  // Whoever works there, while they do. Everything of a place hangs on this one listing.
  belongs: [{ through: { table: 'members', link: 'place_id', user: 'user_id', while: { column: 'active', in: [true] } } }],
  columns: [
    pk,
    text('name', 'Name', 80),
    text('time_zone', 'Time zone', 64, { default: 'Europe/Berlin' }),
    one('week_starts', 'The week starts on', { mon: 'Monday', sun: 'Sunday', sat: 'Saturday' }, { default: 'mon' }),
    text('phone', 'Phone', 40, { ...empty, rules: { personal: false } }),
    bool('active', 'In use', true),
    // The lead staff see by name on their phone: of several, the planner picks one. Empty, or gone from here, it says "your lead".
    fk('contact_id', 'Whom staff ask', 'people', { ...empty, rules: { linkable: { where: [{ column: 'active', eq: true }] } } }),
    ofSample(),
    // Written by the ledger, the second once a week: where nobody clocks, or clocks any more, nobody is asked about a shift without hours.
    date('clocks_since', 'Clocked here since', { ...empty, hidden: true }),
    moment('clocked_on', 'Last clocked here', { ...empty, hidden: true }),
    madeAt,
  ],
};

const jobs: Doc = {
  ref: 'jobs',
  label: words('Job'),
  labelPlural: words('Jobs'),
  keyField: 'name',
  columns: [pk, text('name', 'Name', 60), text('colour', 'Colour', 24, empty), int('position', 'Order', { default: 0 }), bool('active', 'In use', true), ofSample()],
};

const shiftTemplates: Doc = {
  ref: 'shift_templates',
  label: words('Shift template'),
  labelPlural: words('Shift templates'),
  keyField: 'name',
  // A template of one place is that place's; one without a place is everybody's.
  belongs: [{ via: 'place_id' }],
  columns: [
    pk,
    fk('place_id', 'Place', 'places', empty),
    fk('job_id', 'Job', 'jobs', empty),
    text('name', 'Name', 60),
    clockTime('starts', 'Starts', {}),
    clockTime('ends', 'Ends', {}),
    int('break_minutes', 'Break, minutes', { default: 0, rules: { validation: { min: 0, max: 240 } } }),
    bool('active', 'In use', true),
  ],
};

export const SETUP: readonly Doc[] = [settings, places, jobs, shiftTemplates];
