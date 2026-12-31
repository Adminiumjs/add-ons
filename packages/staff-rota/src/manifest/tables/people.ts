/**
 * WHO WORKS WHERE. A person is one row; a MEMBERSHIP is one person at one
 * place, and everything that is theirs hangs on that row: what they are at
 * one place says nothing about another.
 */
import { account, bool, clockTime, date, empty, fk, follows, int, madeAt, moment, NAMED, ofSample, one, personal, pk, receiptOf, taken, text, words, type Doc } from '../words.ts';

/** Seen by the colleagues of the person's places: a short name and a colour, nothing else. */
const people: Doc = {
  ref: 'people',
  label: words('Person'),
  labelPlural: words('People'),
  keyField: 'short_name',
  unique: [['source_table', 'source_row']],
  /*
   * Read through the memberships alone: the person's own, and those of the
   * places they share. `user_id` is not named here on purpose. When an account
   * is closed, Adminium offers to hand over the rows such a column makes
   * somebody's; a successor must never become the person, hours and all.
   */
  belongs: [{ through: { table: 'members', link: 'person_id', user: 'user_id' } }, { through: { table: 'members', link: 'person_id', via: 'place_id', while: { column: 'active', in: [true] } } }],
  columns: [
    pk,
    // Shown on a tablet at the counter: no link and no address fits in it.
    text('short_name', 'Short name', 60, { rules: { personal: true, plainText: { digits: 2, max: 60 } } }),
    text('colour', 'Colour', 24, empty),
    { ...account('user_id', 'Account'), unique: true },
    text('source_table', 'Kept in', 96, { ...empty, rules: { tableRef: true } }),
    text('source_row', 'Kept as', 64, empty),
    bool('active', 'Works here', true),
    // The planner's to read: a lead reads it of the people at their place, in `members`.
    date('left_on', 'Last day at work', empty),
    ofSample(),
    madeAt,
  ],
};

/**
 * What stands here beside the name is for the tablet at the door and for the
 * lead. Colleagues never read this table: they see each other's short names
 * in `people` and each other's shifts, and that is all.
 */
const members: Doc = {
  ref: 'members',
  label: words('Membership'),
  labelPlural: words('Memberships'),
  keyField: 'short_name',
  unique: [['place_id', 'person_id']],
  belongs: [{ column: 'user_id', identity: true }, { via: 'place_id' }],
  // The most an app's own roles may be given: who is in and since when, by a short name, which is personal and stands there in clear.
  appGrants: { actions: ['read', 'read_pii'], readable: ['id', 'person_id', 'short_name', 'active', 'clock_state', 'since'] },
  columns: [
    pk,
    fk('place_id', 'Place', 'places'),
    fk('person_id', 'Person', 'people'),
    text('short_name', 'Short name', 60, { ...empty, rules: { personal: true, ...follows('person_id', 'short_name') } }),
    text('colour', 'Colour', 24, { ...empty, rules: follows('person_id', 'colour') }),
    account('user_id', 'Account', follows('person_id', 'user_id')),
    text('time_zone', 'Time zone', 64, { ...empty, rules: follows('place_id', 'time_zone') }),
    text('week_starts', 'The week starts on', 3, { ...empty, rules: follows('place_id', 'week_starts') }),
    int('staff_no', 'Staff number', { ...empty, rules: { validation: { min: 1, max: 999999 } } }),
    bool('lead', 'Leads this place', false),
    bool('active', 'Works here', true),
    // Without it a lead gives shifts to somebody who has left by then.
    date('left_on', 'Last day at work', { ...empty, rules: follows('person_id', 'left_on') }),
    // A tap is kept even while its hours cannot be worked out: they are worked out later. Never switched off by a person.
    bool('taps_kept', 'Taps are always kept', true, { hidden: true }),
    // What the ledger writes for the door: the same at every place of the person, but for the hours of the week.
    one('clock_state', 'Clock', { out: 'Out', in: 'In', break: 'On a break' }, { default: 'out' }),
    moment('since', 'Since', empty),
    moment('ask_at', 'Ask from', empty),
    moment('break_due_at', 'Break due at', empty),
    date('week_of', 'Week counted', empty),
    int('week_minutes', 'Minutes this week', empty),
    date('changed_day', 'Day a lead changed', empty),
    int('changed_minutes', 'Minutes that day', empty),
    text('changed_why', 'Why it was changed', 200, empty),
    ofSample(),
    // Beside the person for the ledger, which reads the place in its stead: it takes a break and a day from it.
    date('young_until', 'Under 18 until', { ...empty, hidden: true, rules: { rollup: { from: 'member_private', via: 'member_id', latest: { of: 'under_18_until', by: 'id' } } } }),
    madeAt,
  ],
};

const personPrivate: Doc = {
  ref: 'person_private',
  ...NAMED,
  label: words('Personal details'),
  labelPlural: words('Personal details'),
  keyField: 'full_name',
  belongs: [{ column: 'user_id', identity: true }],
  columns: [
    pk,
    fk('person_id', 'Person', 'people', { unique: true }),
    account('user_id', 'Account', follows('person_id', 'user_id')),
    text('full_name', 'Full name', 120, { rules: { personal: true } }),
  ],
};

/**
 * How to reach somebody, and what a planner notes of them. A table of its
 * own, because columns add up over roles: whoever does the payroll reads
 * every full name, and works here too, so that their two roles together
 * would read every address that stood beside it. The number for payroll has
 * its own table for the same reason: nobody reads a phone number with it.
 */
const personContact: Doc = {
  ref: 'person_contact',
  ...NAMED,
  label: words('How to reach somebody'),
  labelPlural: words('How to reach somebody'),
  belongs: [{ column: 'user_id', identity: true }],
  columns: [
    pk,
    fk('person_id', 'Person', 'people', { unique: true }),
    account('user_id', 'Account', follows('person_id', 'user_id')),
    text('email', 'Email', 254, { ...empty, rules: { ...personal, normalize: 'email', validation: { format: 'email' } } }),
    // Empty: the language of this Adminium.
    text('language', 'Language of the mails', 12, empty),
    // What a shop has to be able to show it said goes out whatever stands here.
    bool('mails', 'Mails about open shifts and swaps', true),
    // The same said as a number, 1 or nothing: what a link can be matched by.
    int('no_offers', 'Wants no offers, as a number', { ...empty, hidden: true }),
    date('started_on', 'Started on', empty),
    text('note', 'Note', 500, { ...empty, rules: personal }),
    // Whoever has left is told nothing any more.
    bool('here', 'Works here', true, { nullable: true, hidden: true, rules: follows('person_id', 'active') }),
    /*
     * An offer that waits for the morning looks once more whether somebody
     * still wants it. Adminium leaves a person out where a link of theirs and
     * a link of the offer name the same row: the one row of the settings,
     * which an offer always names, and a person only while they want no offers.
     * `self_id` is written with it, and can name nobody else.
     */
    fk('self_id', 'Themselves', 'person_contact', { ...empty, hidden: true, rules: { linkable: { same: [{ column: 'person_id', as: 'person_id' }] } } }),
    fk('no_offers_id', 'Wants no offers', 'settings', { ...empty, hidden: true, rules: { linkBy: { table: 'settings', on: [{ column: 'only', equals: 'no_offers' }] } } }),
  ],
};

const memberPay: Doc = {
  ref: 'member_pay',
  ...NAMED,
  label: words('Payroll number'),
  labelPlural: words('Payroll numbers'),
  belongs: [{ via: 'member_id' }],
  columns: [pk, fk('member_id', 'Membership', 'members', { unique: true }), text('personnel_no', 'Payroll number', 40, { ...empty, rules: personal })],
};

const memberPrivate: Doc = {
  ref: 'member_private',
  ...NAMED,
  label: words('Details at a place'),
  labelPlural: words('Details at a place'),
  belongs: [{ via: 'member_id' }],
  columns: [
    pk,
    fk('member_id', 'Membership', 'members', { unique: true }),
    text('phone', 'Phone', 40, { ...empty, rules: personal }),
    { ref: 'hours_week', type: 'decimal', scale: 2, nullable: true, label: words('Agreed hours a week'), rules: { validation: { min: 0, max: 168 } } },
    // The day somebody turns 18, and no birth date: it is all a warning needs.
    date('under_18_until', 'Under 18 until', { ...empty, rules: personal }),
  ],
};

/** Who can do what, at a place: the colleagues of the place see it, because a shift shows its job anyway. */
const memberJobs: Doc = {
  ref: 'member_jobs',
  label: words('Trained for'),
  labelPlural: words('Trained for'),
  unique: [['member_id', 'job_id']],
  belongs: [{ via: 'member_id' }],
  columns: [pk, fk('member_id', 'Membership', 'members'), fk('job_id', 'Job', 'jobs'),
    // The place and the job as one word, which an offer of open shifts has too: whoever can be asked (`offers.fits_whom`).
    fk('place_id', 'Place', 'places', { ...empty, hidden: true, rules: taken('member_id', 'place_id') }),
    int('place_no', 'Place, as a number', { ...empty, hidden: true, rules: taken('place_id', 'id') }),
    int('job_no', 'Job, as a number', { ...empty, hidden: true, rules: taken('job_id', 'id') }),
    text('fits_whom', 'Can take', 40, { ...empty, hidden: true, rules: { formula: { join: ['place_no', '-', 'job_no'] } } }),
  ],
};

const availability: Doc = {
  ref: 'availability',
  ...NAMED,
  label: words('Availability'),
  labelPlural: words('Availability'),
  belongs: [{ via: 'member_id' }],
  columns: [
    pk,
    fk('member_id', 'Membership', 'members'),
    one('kind', 'Can or cannot', { can: 'Can work', cannot: 'Cannot work' }),
    one('weekday', 'Every', { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' }, empty),
    date('day', 'On the day', empty),
    clockTime('from_time', 'From', empty),
    clockTime('to_time', 'To', empty),
    date('until', 'Until', empty),
    text('client_key', 'Sent as', 64, { ...empty, unique: true, hidden: true, rules: { retryKey: true } }),
    madeAt,
  ],
};

/**
 * ONLY THAT SOMEBODY IS AWAY, AND WHEN. Why is not kept here, not asked for
 * and not told: no kind, no reason, no state of the request. A row without a
 * membership is an absence of somebody nobody here is linked to yet; it is
 * listed until somebody says who it is.
 */
const away: Doc = {
  ref: 'away',
  ...NAMED,
  label: words('Away'),
  labelPlural: words('Away'),
  indexes: [['member_id', 'last_day']],
  belongs: [{ via: 'member_id' }],
  states: { column: 'state', initial: 'active', moves: { active: ['withdrawn'], withdrawn: [] } },
  columns: [
    pk,
    fk('member_id', 'Membership', 'members', empty),
    date('first_day', 'First day'),
    date('last_day', 'Last day', { rules: { notBefore: { column: 'first_day' } } }),
    one('first_part', 'First day is', { full: 'The whole day', am: 'The morning', pm: 'The afternoon' }, { default: 'full' }),
    one('last_part', 'Last day is', { full: 'The whole day', am: 'The morning', pm: 'The afternoon' }, { default: 'full' }),
    // Where it is not from the first minute of the first day to the last of the last one.
    clockTime('from_time', 'Away from', empty),
    clockTime('to_time', 'Away until', empty),
    one('state', 'State', { active: 'Away', withdrawn: 'Taken back' }, { default: 'active' }),
    bool('by_hand', 'Entered here', true),
    text('person_table', 'Kept in', 96, { ...empty, rules: { tableRef: true } }),
    text('person_row', 'Kept as', 64, empty),
    text('who', 'Name given', 120, { ...empty, rules: personal }),
    receiptOf('day_receipts'),
    madeAt,
  ],
};

export const PEOPLE: readonly Doc[] = [people, members, personPrivate, personContact, memberPrivate, memberPay, memberJobs, availability, away];
