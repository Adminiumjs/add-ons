/** The week as it is meant to be: shifts, notes on them, and what people ask of each other. Staff write no shift by any way. */
import { account, date, empty, fk, follows, int, madeAt, moment, one, pk, quietly, stamped, taken, text, words, type Doc } from '../words.ts';

const weeks: Doc = {
  ref: 'weeks',
  label: words('Week'),
  labelPlural: words('Weeks'),
  keyField: 'week_of',
  unique: [['place_id', 'week_of']],
  belongs: [{ via: 'place_id' }],
  states: {
    column: 'state',
    initial: 'draft',
    // Never back: a published week is changed shift by shift, and each change is told.
    moves: { draft: [{ to: 'published', roles: ['planner', 'lead'] }], published: [{ to: 'past', roles: ['planner'] }], past: [] },
    // Fourteen days after its last day.
    timed: [{ from: 'published', to: 'past', at: { column: 'week_of', time: '00:00', plus: { days: 21 } } }],
    noDelete: { when: ['published', 'past'] },
  },
  columns: [
    pk,
    fk('place_id', 'Place', 'places'),
    date('week_of', 'Week from'),
    one('state', 'State', { draft: 'Draft', published: 'Published', past: 'Past' }, { default: 'draft' }),
    moment('published_at', 'Published at', { ...empty, rules: stamped('now', 'state', ['published']) }),
    account('published_by', 'Published by', stamped('user-id', 'state', ['published'])),
    madeAt,
  ],
};

/**
 * What a planner keeps beside a week: whose warnings somebody passed, and the
 * week as it went out. A warning names an absence, or that somebody is under
 * 18, and everybody at the place reads the week: so this is a row of its own,
 * for the planner and the lead of the place, and never a column of the week.
 */
const weekPrivate: Doc = {
  ref: 'week_private',
  label: words('Kept beside a week'),
  labelPlural: words('Kept beside the weeks'),
  belongs: [{ via: 'week_id' }],
  columns: [
    pk,
    fk('week_id', 'Week', 'weeks', { unique: true }),
    // The warnings somebody passed with "I know": the rule, the number, who and when.
    { ref: 'known', type: 'json', nullable: true, label: words('Warnings known') },
    // The shifts as they were published: what a change is measured against.
    { ref: 'published_as', type: 'json', nullable: true, label: words('As published') },
    madeAt,
  ],
};

const inState = (state: string, then: unknown, other: unknown): Doc => ({ if: [{ eq: ['state', state] }, then, other] });
const seenBy = inState('open', 1, inState('assigned', 1, inState('cancelled', 2, 0)));
/** Who of the staff reads a shift: 1 everybody at the place, 2 its own person, 0 nobody. A limit looks at one column only, so the week and the shift are one number here. */
const shown = int('shown', 'Shown to', { ...empty, hidden: true, rules: { formula: { if: [{ eq: ['week_state', 'published'] }, seenBy, { if: [{ eq: ['week_state', 'past'] }, seenBy, 0] }] } } });

/**
 * Colleagues read a shift, so nothing stands here that says it was another
 * one before, or whether its person has seen that: those are notes
 * (`shift_notes`), each with one reader.
 */
const shifts: Doc = {
  ref: 'shifts',
  label: words('Shift'),
  labelPlural: words('Shifts'),
  keyField: 'day',
  indexes: [['member_id', 'day'], ['person_id', 'day'], ['week_id', 'member_id'], ['place_id', 'starts_at']],
  belongs: [{ via: 'place_id' }],
  states: {
    column: 'state',
    initial: 'draft',
    starts: ['open', 'assigned'],
    moves: {
      draft: ['open', 'assigned'],
      open: ['assigned', 'cancelled'],
      assigned: ['open', 'cancelled'],
      cancelled: [],
    },
    noDelete: { when: ['open', 'assigned', 'cancelled'] },
  },
  columns: [
    pk,
    fk('week_id', 'Week', 'weeks'),
    fk('place_id', 'Place', 'places', { ...empty, rules: taken('week_id', 'place_id') }),
    one('week_state', 'State of the week', { draft: 'Draft', published: 'Published', past: 'Past' }, { ...empty, rules: follows('week_id', 'state') }),
    // Somebody who works at this place: never a membership of another one.
    fk('member_id', 'Membership', 'members', { ...empty, rules: { linkable: { same: [{ column: 'place_id', as: 'place_id' }] } } }),
    fk('person_id', 'Person', 'people', { ...empty, rules: follows('member_id', 'person_id') }),
    { ...account('user_id', 'Account', follows('person_id', 'user_id')), hidden: true },
    fk('job_id', 'Job', 'jobs', empty),
    text('job_name', 'Job name', 60, { ...empty, rules: follows('job_id', 'name') }),
    date('day', 'Day'),
    moment('starts_at', 'Starts'),
    moment('ends_at', 'Ends', { rules: { notBefore: { column: 'starts_at' } } }),
    int('break_minutes', 'Break, minutes', { default: 0, rules: { validation: { min: 0, max: 240 } } }),
    int('planned_minutes', 'Minutes', { ...empty, rules: { formula: { round: { sub: [{ mul: [{ hoursBetween: ['starts_at', 'ends_at'] }, 60] }, 'break_minutes'] } } } }),
    // A bound compares days, not times, so a shift that ends before it begins, or is all break, is refused here: the number it would give fits no column, and Adminium names the times.
    int('backwards', 'Ends before it begins', { ...empty, hidden: true, rules: { formula: { max: [0, { mul: [{ coalesce: ['planned_minutes', -1] }, -10000000000] }] } } }),
    one('state', 'State', { draft: 'Draft', open: 'Open', assigned: 'Given', cancelled: 'Cancelled' }, { default: 'draft' }),
    shown,
    // How many ask for it: a number, so that nobody learns who.
    int('asked', 'Asked for by', { ...empty, rules: { rollup: { from: 'requests', via: 'shift_id', count: true, where: { column: 'state', eq: 'asked' } } } }),
    // Who can be asked for it, as one word: the same one stands on whoever is trained for this job at this place (`member_jobs`).
    int('place_no', 'Place, as a number', { ...empty, hidden: true, rules: taken('place_id', 'id') }),
    int('job_no', 'Job, as a number', { ...empty, hidden: true, rules: follows('job_id', 'id') }),
    text('fits_whom', 'Who can take it', 40, { ...empty, hidden: true, rules: { formula: { join: ['place_no', '-', 'job_no'] } } }),
  ].map((column) => (column === pk ? column : quietly(column))),
};

/**
 * A note has one reader, so it is no column of the shift: what is for the
 * lead is never read by staff. A note does not move on with the shift to its
 * next person.
 *
 * `changed`: what became of somebody's shift after the week went out. It
 * holds what the shift was, in columns and not in words, so each reader gets
 * it in their own language; what it is now stands in the shift. What the
 * person says to it is a row of theirs (`shift_answers`).
 *
 * A note belongs to the place of its shift, not to the membership it names:
 * who leads one place would else read what the lead of another wrote about
 * them.
 */
const HOURS_AHEAD = 18;
const soonAt = (column: string): Doc => ({ and: [{ gte: [{ coalesce: [{ hoursBetween: ['created_at', column] }, -1] }, 0] }, { lte: [{ coalesce: [{ hoursBetween: ['created_at', column] }, 999] }, HOURS_AHEAD] }] });
const shiftNotes: Doc = {
  ref: 'shift_notes',
  label: words('Note'),
  labelPlural: words('Notes'),
  indexes: [['shift_id', 'member_id']],
  belongs: [{ via: 'shift_id' }],
  columns: [
    pk,
    fk('shift_id', 'Shift', 'shifts'),
    // Whom it is about. Empty on a note for leads, and on a shift nobody has.
    fk('member_id', 'Membership', 'members', empty),
    fk('person_id', 'Person', 'people', { ...empty, hidden: true, rules: follows('member_id', 'person_id') }),
    { ...account('user_id', 'Account', follows('person_id', 'user_id')), hidden: true },
    one('for_whom', 'For', { lead: 'The lead', person: 'The person' }, { default: 'lead' }),
    one('what', 'What', { note: 'Note', changed: 'Changed' }, { default: 'note' }),
    text('text', 'Text', 500, empty),
    // Given to them, other times or another job, given to somebody else, or called off.
    one('change', 'Change', { given: 'Given', changed: 'Other than before', taken: 'Not theirs any more', cancelled: 'Cancelled' }, { ...empty, rules: { requiredWhen: { column: 'what', in: ['changed'] } } }),
    date('was_day', 'Day before the change', empty),
    moment('was_starts', 'Start before the change', empty),
    moment('was_ends', 'End before the change', empty),
    text('was_job', 'Job before the change', 60, empty),
    int('was_break', 'Break before the change, minutes', empty),
    // Whether the change is about a shift of the next hours: such a one is told at night too, and at once.
    moment('begins_at', 'Shift begins', { ...empty, hidden: true, rules: taken('shift_id', 'starts_at') }),
    int('soon', 'Of the next hours', { ...empty, hidden: true, rules: { formula: { if: [{ or: [soonAt('was_starts'), soonAt('begins_at')] }, 1, 0] } } }),
    { ...madeAt, nullable: true },
  ],
};

/**
 * What the person of a shift says to the lead: a word, or that they have
 * read what was changed for them on it until then. Only ever their own, so
 * nobody writes in a colleague's name, or in nobody's.
 */
const shiftAnswers: Doc = {
  ref: 'shift_answers',
  label: words('Answer to a shift'),
  labelPlural: words('Answers to shifts'),
  indexes: [['shift_id', 'member_id']],
  belongs: [{ via: 'member_id' }],
  columns: [
    pk,
    fk('shift_id', 'Shift', 'shifts'),
    fk('member_id', 'Membership', 'members', { rules: { changes: [{ by: 'member_id.user_id' }] } }),
    one('what', 'What', { seen: 'Seen', note: 'Note' }),
    text('text', 'Text', 500, { ...empty, rules: { requiredWhen: { column: 'what', in: ['note'] } } }),
    madeAt,
  ],
};

const FITS = { column: 'fits', eq: 1 };
const requests: Doc = {
  ref: 'requests',
  label: words('Request'),
  labelPlural: words('Requests'),
  indexes: [['state', 'shift_id']],
  // Through the shift too: the number of those who ask stands on it, and whoever leads its place reads them all.
  belongs: [{ via: 'from_member' }, { via: 'to_member' }, { via: 'shift_id' }],
  states: {
    column: 'state',
    initial: 'asked',
    moves: {
      // A swap needs the other person first. Taking an open shift, or giving one away, goes straight to the lead.
      asked: [
        { to: 'agreed', requires: { where: [{ column: 'kind', eq: 'swap' }, FITS] } },
        { to: 'approved', roles: ['planner', 'lead'], requires: { where: [{ column: 'kind', in: ['take', 'drop'] }, FITS] } },
        'refused',
        'withdrawn',
        'over',
      ],
      agreed: [{ to: 'approved', roles: ['planner', 'lead'], requires: { where: [FITS] } }, 'refused', 'withdrawn', 'over'],
      approved: [],
      refused: [],
      withdrawn: [],
      over: [],
    },
    timed: [
      { from: 'asked', to: 'over', at: { column: 'begins_at' } },
      { from: 'agreed', to: 'over', at: { column: 'begins_at' } },
    ],
    lock: { when: ['approved', 'refused', 'withdrawn', 'over'] },
  },
  columns: [
    pk,
    one('kind', 'Kind', { take: 'Take an open shift', drop: 'Give a shift away', swap: 'Swap' }),
    fk('shift_id', 'Shift', 'shifts', { rules: { linkable: { where: [{ column: 'state', in: ['open', 'assigned'] }] } } }),
    fk('other_shift_id', 'Other shift', 'shifts', { ...empty, rules: { requiredWhen: { column: 'kind', in: ['swap'] }, linkable: { where: [{ column: 'state', eq: 'assigned' }] } } }),
    // Only the person themselves asks, whatever roles they hold.
    fk('from_member', 'From whom', 'members', { rules: { changes: [{ by: 'from_member.user_id' }] } }),
    // Whoever has the other shift: nobody names a colleague's membership, which they do not read.
    fk('to_member', 'To whom', 'members', { ...empty, rules: taken('other_shift_id', 'member_id') }),
    fk('gives_member', 'Has the shift', 'members', { ...empty, hidden: true, rules: taken('shift_id', 'member_id') }),
    // Yes for an open shift, or for one's own: nobody gives away a colleague's.
    int('fits', 'Theirs to ask', { ...empty, hidden: true, rules: { formula: { if: [{ eq: ['kind', 'take'] }, { if: [{ isNull: 'gives_member' }, 1, 0] }, { if: [{ same: ['gives_member', 'from_member'] }, 1, 0] }] } } }),
    one('state', 'State', { asked: 'Asked', agreed: 'Agreed', approved: 'Approved', refused: 'Refused', withdrawn: 'Withdrawn', over: 'Over' }, {
      default: 'asked',
      rules: {
        changes: [
          // The other person agrees, and nobody for them.
          { to: ['agreed'], by: 'to_member.user_id' },
          // The lead says the last word, and never about a request of their own.
          { to: ['approved'], notBy: ['from_member.user_id', 'to_member.user_id'] },
          { to: ['refused'], notBy: ['from_member.user_id'] },
          { to: ['withdrawn'], by: 'from_member.user_id' },
        ],
      },
    }),
    // The start of the shift, kept in step: a request nobody answered is over when the shift begins.
    moment('begins_at', 'Shift begins', { ...empty, rules: follows('shift_id', 'starts_at') }),
    text('note', 'Note', 300, empty),
    account('asked_by', 'Asked by', { stamp: { set: 'user-id', on: 'create', strict: true } }),
    account('agreed_by', 'Agreed by', stamped('user-id', 'state', ['agreed'])),
    moment('agreed_at', 'Agreed at', { ...empty, rules: stamped('now', 'state', ['agreed']) }),
    account('answered_by', 'Answered by', stamped('user-id', 'state', ['approved', 'refused'])),
    moment('answered_at', 'Answered at', { ...empty, rules: stamped('now', 'state', ['approved', 'refused']) }),
    text('refused_why', 'Why not', 300, empty),
    text('client_key', 'Sent as', 64, { ...empty, unique: true, hidden: true, rules: { retryKey: true } }),
    madeAt,
  ],
};

/**
 * "IS SOMEBODY ALREADY BUSY THEN?" A lead reads no other place, but has to
 * know before they give somebody two shifts at once. They ask with these two
 * tables, always as a try (`dry-run`): the ledger answers for each line
 * whether the person has a shift at another place at that time, and nothing
 * else. A save is refused, so neither table ever holds a row.
 */
const busyAsks: Doc = {
  ref: 'busy_asks',
  label: words('Already busy?'),
  labelPlural: words('Already busy?'),
  belongs: [{ via: 'place_id' }],
  columns: [pk, fk('place_id', 'Place', 'places'), one('about', 'About', { shifts: 'Shifts elsewhere' }, { default: 'shifts' }), madeAt],
};
const SAME_PLACE: Doc = { same: [{ column: 'place_id', as: 'place_id' }] };
const busyLines: Doc = {
  ref: 'busy_lines',
  label: words('Busy at that time?'),
  labelPlural: words('Busy at that time?'),
  belongs: [{ via: 'ask_id' }],
  postings: [
    {
      id: 'asked',
      into: { addOn: 'staff-rota', ledger: 'days', action: 'busy' },
      via: 'ask_id',
      post: { on: { column: 'about', in: ['shifts'] } },
      map: { ask: 'ask_id', person: 'person_id', before: 'day_before', on: 'day', after: 'day_after' },
    },
  ],
  columns: [
    pk,
    fk('ask_id', 'Asked in', 'busy_asks'),
    fk('place_id', 'Place', 'places', { ...empty, rules: taken('ask_id', 'place_id') }),
    // Somebody of the lead's own place: nobody else can be asked about.
    fk('member_id', 'Membership', 'members', { rules: { linkable: SAME_PLACE } }),
    fk('person_id', 'Person', 'people', { ...empty, rules: taken('member_id', 'person_id') }),
    date('day', 'Day'),
    date('day_before', 'Day before'),
    date('day_after', 'Day after'),
    moment('starts_at', 'Starts'),
    moment('ends_at', 'Ends'),
  ],
};

export const WEEK: readonly Doc[] = [weeks, weekPrivate, shifts, shiftNotes, shiftAnswers, requests, busyAsks, busyLines];
