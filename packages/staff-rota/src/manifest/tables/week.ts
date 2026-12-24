/** The week as it is meant to be: shifts, notes on them, and what people ask of each other. Staff write no shift by any way. */
import { account, bool, date, empty, fk, follows, int, madeAt, moment, one, pk, stamped, taken, text, words, type Doc } from '../words.ts';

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
    int('version', 'Version', { default: 1 }),
    // The warnings somebody passed with "I know": the rule, the number, who and when.
    { ref: 'warnings_known', type: 'json', nullable: true, label: words('Warnings known') },
    madeAt,
  ],
};

const shifts: Doc = {
  ref: 'shifts',
  label: words('Shift'),
  labelPlural: words('Shifts'),
  keyField: 'day',
  indexes: [['member_id', 'day'], ['week_id', 'member_id'], ['place_id', 'starts_at']],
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
    bool('changed_since', 'Changed since published', false),
    moment('seen_at', 'Change seen at', { ...empty, rules: { rollup: { from: 'shift_notes', via: 'shift_id', latest: { of: 'created_at', by: 'created_at' }, where: { column: 'what', eq: 'seen' } } } }),
    madeAt,
  ],
};

/**
 * A note has one reader, so it is no column of the shift: what is for the
 * lead is never read by staff. A note does not move on with the
 * shift to its next person. "Seen" is a note too: staff may add one and
 * change no shift.
 */
const shiftNotes: Doc = {
  ref: 'shift_notes',
  label: words('Note'),
  labelPlural: words('Notes'),
  belongs: [{ via: 'member_id' }, { via: 'shift_id' }],
  columns: [
    pk,
    fk('shift_id', 'Shift', 'shifts'),
    // Whose note it is: the writer's own membership, or the person a lead writes to. Empty on a shift nobody has.
    fk('member_id', 'Membership', 'members', empty),
    fk('has_shift', 'Has the shift', 'members', { ...empty, hidden: true, rules: taken('shift_id', 'member_id') }),
    one('for_whom', 'For', { lead: 'The lead', person: 'The person' }, { default: 'lead' }),
    // Only the person of the shift can say they have seen it.
    one('what', 'What', { note: 'Note', seen: 'Seen' }, { default: 'note', rules: { changes: [{ to: ['seen'], by: 'has_shift.user_id' }] } }),
    text('text', 'Text', 500, empty),
    { ...madeAt, nullable: true },
  ],
};

const FITS = { column: 'fits', eq: 1 };
const requests: Doc = {
  ref: 'requests',
  label: words('Request'),
  labelPlural: words('Requests'),
  indexes: [['state', 'shift_id']],
  belongs: [{ via: 'from_member' }, { via: 'to_member' }],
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
    fk('from_member', 'From', 'members', { rules: { changes: [{ by: 'from_member.user_id' }] } }),
    // Whoever has the other shift: nobody names a colleague's membership, which they do not read.
    fk('to_member', 'To', 'members', { ...empty, rules: taken('other_shift_id', 'member_id') }),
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
    account('answered_by', 'Answered by', stamped('user-id', 'state', ['approved', 'refused'])),
    moment('answered_at', 'Answered at', { ...empty, rules: stamped('now', 'state', ['approved', 'refused']) }),
    text('refused_why', 'Why not', 300, empty),
    text('client_key', 'Sent as', 64, { ...empty, unique: true, hidden: true, rules: { retryKey: true } }),
    madeAt,
  ],
};

export const WEEK: readonly Doc[] = [weeks, shifts, shiftNotes, requests];
