/**
 * THE HOURS. What was tapped is only ever added; how long somebody worked is
 * worked out from it by this add-on's own ledger, in the same save. A stay at
 * work holds the times that count now, and every version it ever had stands
 * beside it with its reason.
 *
 * WHO SEES A ROW hangs on the membership (`via: member_id`), and on a sheet
 * on that membership's account and place. None of these tables may ever be
 * read through a listing of its own: then "own" would mean everybody listed
 * at the place. A test holds the manifest to it.
 */
import { KINDS } from '../../messages/kinds.ts';
import { account, bool, date, empty, fk, follows, int, keptFrom, madeAt, moment, NAMED, ofSample, one, personal, pk, receiptOf, receipts, sameDay, stamped, taken, text, words, type Doc } from '../words.ts';

const HUNG = [{ via: 'member_id' }];
const person = fk('person_id', 'Person', 'people', { ...empty, rules: taken('member_id', 'person_id') });
/** A ledger's rows name the person themselves: the ledger writes them as it read them. */
const personRead = fk('person_id', 'Person', 'people');
/** Put away with its person. */
const sampleToo = ofSample(follows('person_id', 'sample'));
const breakMinutes = int('break_minutes', 'Break, minutes', { default: 0, rules: { validation: { min: 0, max: 1440 } } });

const taps: Doc = {
  ref: 'taps',
  // The shared tablet makes rows here and is shown none of them.
  ...NAMED,
  label: words('Tap'),
  labelPlural: words('Taps'),
  indexes: [['person_id', 'said_on']],
  belongs: HUNG,
  postings: [
    {
      id: 'worked-out',
      into: { addOn: 'staff-rota', ledger: 'hours', action: 'tap' },
      post: { on: { create: true } },
      map: { member: 'member_id', person: 'person_id', kind: 'kind', on: 'said_on', before: 'said_prev', after: 'said_next' },
    },
  ],
  columns: [
    pk,
    fk('member_id', 'Membership', 'members'),
    person,
    one('kind', 'What', { in: 'In', break: 'Break', back: 'Back', out: 'Out' }),
    // The moment on the clock of the tablet or the phone, and its day at the place with the day before.
    moment('said_at', 'Tapped at'),
    date('said_on', 'Day'),
    date('said_prev', 'Day before'),
    date('said_next', 'Day after', { ...empty, hidden: true, rules: { stamp: { set: { addDays: { date: 'said_on', days: 1 } }, on: 'create', strict: true } } }),
    bool('break_said', 'Said they had their break', false),
    moment('received_at', 'Received at', { ...empty, rules: { stamp: { set: 'now', on: 'create', strict: true } } }),
    bool('late', 'Sent later', false),
    one('doubt', 'The time does not fit', { 'before-seen': 'Before the tablet was last heard', ahead: 'Ahead of the time', clock: 'The clock of the tablet was changed' }, empty),
    // Always said, never assumed: a tap from a phone is the person's own, whatever other roles somebody has. A lead writes a correction, which says who and why.
    one('via', 'Came from', { tablet: 'Tablet', phone: 'Phone', lead: 'Lead' }, { rules: { changes: [{ to: ['phone'], by: 'member_id.user_id' }] } }),
    text('device', 'Tablet', 80, empty),
    int('code_round', 'Start code', empty),
    account('by_id', 'Sent by', { stamp: { set: 'user-id', on: 'create', strict: true } }),
    keptFrom(sameDay('said_on')),
    // A tap sent twice is one tap.
    text('client_key', 'Sent as', 64, { ...empty, unique: true, hidden: true, rules: { retryKey: true } }),
  ],
};

const stints: Doc = {
  ref: 'stints',
  ...NAMED,
  label: words('Stay at work'),
  labelPlural: words('Stays at work'),
  indexes: [['person_id', 'began_on'], ['member_id', 'day']],
  // The sheet is the same person's at the same place: whoever reads a sheet reaches every stay it counts.
  belongs: [...HUNG, { via: 'sheet_id' }],
  states: {
    column: 'state',
    initial: 'running',
    starts: ['done', 'asks', 'void'],
    moves: {
      running: [{ to: 'done', planned: true }, 'asks', { to: 'void', planned: true }],
      done: [{ to: 'running', planned: true }, { to: 'asks', planned: true }, { to: 'void', planned: true }],
      asks: [{ to: 'done', planned: true }, { to: 'running', planned: true }, { to: 'void', planned: true }],
      void: [{ to: 'running', planned: true }, { to: 'done', planned: true }, { to: 'asks', planned: true }],
    },
    // The forgotten clock-out. No end is made up: it is a question from now on.
    timed: [{ from: 'running', to: 'asks', at: { column: 'ask_at' }, set: { question: 'no-out' } }],
    noDelete: { when: ['running', 'done', 'asks', 'void'] },
  },
  columns: [
    pk,
    fk('member_id', 'Membership', 'members'),
    personRead,
    fk('sheet_id', 'Hours of the week', 'sheets'),
    // Payroll reads a stay once its week is approved, and not before.
    one('sheet_state', 'State of the week', { open: 'Not approved yet', approved: 'Approved', changed: 'Changed after approval' }, { ...empty, rules: follows('sheet_id', 'state') }),
    fk('shift_id', 'Shift', 'shifts', empty),
    // The tap it began with; empty when a correction said it.
    fk('tap_id', 'First tap', 'taps', empty),
    date('began_on', 'Began on'),
    // The day it counts to: the day its shift begins, else the day it began.
    date('day', 'Day'),
    moment('in_at', 'In', empty),
    moment('out_at', 'Out', empty),
    breakMinutes,
    moment('break_since', 'On a break since', empty),
    int('minutes', 'Minutes', { default: 0 }),
    bool('no_break_seen', 'No break recorded', false),
    one('state', 'State', { running: 'At work', done: 'Done', asks: 'Question', void: 'Not work' }, { default: 'running' }),
    one('question', 'Question', { 'no-out': 'No clock-out', 'no-in': 'No clock-in', 'time': 'The time does not fit' }, empty),
    moment('ask_at', 'Ask from', empty),
    int('version', 'Version', { default: 0 }),
    bool('corrected', 'Corrected', false),
    // A tap that came after somebody had answered: both are shown, and the answer stands.
    bool('tap_since', 'A tap came later', false),
    bool('unsure', 'The time does not fit', false),
    // Something about its times is open although it has an end: what the page asks beside a missing one.
    int('look', 'To look at', {
      ...empty,
      hidden: true,
      rules: { formula: { if: [{ and: [{ neq: ['state', 'asks'] }, { neq: ['state', 'void'] }, { or: [{ eq: ['tap_since', true] }, { and: [{ eq: ['state', 'done'] }, { eq: ['corrected', false] }, { or: [{ eq: ['no_break_seen', true] }, { eq: ['unsure', true] }] }] }] }] }, 1, 0] } },
    }),
    sampleToo,
    // The end of its week, and of the other week when a correction moves it there.
    keptFrom(follows('sheet_id', 'to_day')),
    receiptOf('hour_receipts'),
    madeAt,
  ],
};

/** Only ever added to: every set of times a stay had once it had an end, and why. */
const stintVersions: Doc = {
  ref: 'stint_versions',
  ...NAMED,
  label: words('Version'),
  labelPlural: words('Versions'),
  unique: [['stint_id', 'version']],
  belongs: HUNG,
  columns: [
    pk,
    fk('member_id', 'Membership', 'members'),
    fk('stint_id', 'Stay at work', 'stints'),
    // Whose it was, for whoever keeps one person's hours longer.
    fk('person_id', 'Person', 'people', { ...empty, rules: taken('stint_id', 'person_id') }),
    // As the stay had it then: one that moves to another week gets a new version there.
    keptFrom(taken('stint_id', 'kept_from')),
    int('version', 'Version'),
    one('state', 'State', { running: 'At work', done: 'Done', asks: 'Question', void: 'Not work' }),
    date('day', 'Day'),
    moment('in_at', 'In', empty),
    moment('out_at', 'Out', empty),
    breakMinutes,
    int('minutes', 'Minutes', { default: 0 }),
    one('source', 'Came from', { taps: 'Taps', correction: 'A correction' }),
    fk('correction_id', 'Correction', 'corrections', empty),
    receiptOf('hour_receipts'),
    madeAt,
  ],
};

const corrections: Doc = {
  ref: 'corrections',
  ...NAMED,
  label: words('Correction'),
  labelPlural: words('Corrections'),
  indexes: [['state', 'member_id']],
  belongs: HUNG,
  states: {
    column: 'state',
    initial: 'asked',
    moves: {
      asked: [{ to: 'applied', roles: ['planner', 'lead'] }, { to: 'refused', roles: ['planner', 'lead'] }, { to: 'withdrawn', roles: ['planner', 'lead'] }],
      applied: [],
      refused: [],
      withdrawn: [],
    },
    lock: { when: ['applied', 'refused', 'withdrawn'] },
    noDelete: { when: ['asked', 'applied', 'refused', 'withdrawn'] },
  },
  postings: [
    {
      id: 'applied',
      into: { addOn: 'staff-rota', ledger: 'hours', action: 'correct' },
      post: { on: { to: ['applied'] } },
      map: { member: 'member_id', person: 'person_id', stint: 'stint_id', what: 'what', day: 'day', came: 'in_at', left: 'out_at', pause: 'break_minutes', why: 'reason' },
    },
  ],
  columns: [
    pk,
    fk('member_id', 'Membership', 'members'),
    person,
    // Empty: "I forgot to clock in at all".
    fk('stint_id', 'Stay at work', 'stints', { ...empty, rules: { linkable: { same: [{ column: 'member_id', as: 'member_id' }] } } }),
    one('what', 'What', { times: 'Other times', 'no-break': 'There was no break', 'not-work': 'This was not work' }, { default: 'times' }),
    date('day', 'Day'),
    moment('in_at', 'In', { ...empty, rules: { requiredWhen: { column: 'what', in: ['times'] } } }),
    moment('out_at', 'Out', { ...empty, rules: { requiredWhen: { column: 'what', in: ['times'] }, notBefore: { column: 'in_at' } } }),
    breakMinutes,
    text('reason', 'Reason', 300, { rules: { normalize: 'trim', validation: { minLength: 3 } } }),
    one('state', 'State', { asked: 'Asked', applied: 'Applied', refused: 'Refused', withdrawn: 'Withdrawn' }, {
      default: 'asked',
      // Nobody says yes, or no, to their own: a rule of the column, so it holds whatever roles somebody has.
      // `account_then` too: taking an account off the person for a minute does not make the row somebody else's.
      rules: { changes: [{ to: ['applied', 'refused'], from: ['asked'], notBy: ['member_id.user_id', 'account_then'] }] },
    }),
    account('account_then', 'Account at the time', taken('member_id', 'user_id')),
    account('asked_by', 'Asked by', { stamp: { set: 'user-id', on: 'create', strict: true } }),
    account('decided_by', 'Decided by', stamped('user-id', 'state', ['applied', 'refused', 'withdrawn'])),
    moment('decided_at', 'Decided at', { ...empty, rules: stamped('now', 'state', ['applied', 'refused', 'withdrawn']) }),
    text('refused_why', 'Why not', 300, { ...empty, rules: { requiredWhen: { column: 'state', in: ['refused'] } } }),
    keptFrom(sameDay('day')),
    sampleToo,
    text('client_key', 'Sent as', 64, { ...empty, unique: true, hidden: true, rules: { retryKey: true } }),
    madeAt,
  ],
};

/** One for each person, place and week, cut at the end of a month. */
const sheets: Doc = {
  ref: 'sheets',
  ...NAMED,
  label: words('Hours of a week'),
  labelPlural: words('Hours of the weeks'),
  unique: [['member_id', 'from_day']],
  indexes: [['state', 'from_day']],
  // Said on the sheet itself, as on the membership (never a listing of its own): its stays are reached through it, and a way is two links long at most.
  belongs: [{ column: 'user_id', identity: true }, { via: 'place_id' }],
  states: {
    column: 'state',
    initial: 'open',
    moves: {
      open: [{ to: 'approved', roles: ['planner', 'lead'], requires: { where: [{ column: 'questions', eq: 0 }, { column: 'running', eq: 0 }] } }],
      approved: [{ to: 'changed', planned: true }],
      changed: [{ to: 'approved', roles: ['planner', 'lead'], requires: { where: [{ column: 'questions', eq: 0 }, { column: 'running', eq: 0 }] } }],
    },
    noDelete: { when: ['approved', 'changed'] },
  },
  columns: [
    pk,
    fk('member_id', 'Membership', 'members'),
    fk('place_id', 'Place', 'places', { ...empty, rules: follows('member_id', 'place_id') }),
    personRead,
    account('user_id', 'Account', follows('person_id', 'user_id')),
    date('from_day', 'From'),
    date('to_day', 'To'),
    int('minutes', 'Minutes', { ...empty, rules: { rollup: { from: 'stints', via: 'sheet_id', sum: 'minutes' } } }),
    int('questions', 'Questions', { ...empty, rules: { rollup: { from: 'stints', via: 'sheet_id', count: true, where: { column: 'state', eq: 'asks' } } } }),
    int('running', 'At work now', { ...empty, rules: { rollup: { from: 'stints', via: 'sheet_id', count: true, where: { column: 'state', eq: 'running' } } } }),
    one('state', 'State', { open: 'Not approved yet', approved: 'Approved', changed: 'Changed after approval' }, { default: 'open', rules: { changes: [{ to: ['approved'], from: ['open', 'changed'], notBy: ['member_id.user_id', 'account_then'] }] } }),
    account('account_then', 'Account at the time', taken('person_id', 'user_id')),
    account('approved_by', 'Approved by', stamped('user-id', 'state', ['approved'])),
    moment('approved_at', 'Approved at', { ...empty, rules: stamped('now', 'state', ['approved']) }),
    keptFrom(sameDay('to_day')),
    sampleToo,
    receiptOf('hour_receipts'),
    madeAt,
  ],
};

const exportsTable: Doc = {
  ref: 'exports',
  ...NAMED,
  label: words('Pay file'),
  labelPlural: words('Pay files'),
  columns: [
    pk,
    date('from_day', 'From'),
    date('to_day', 'To', { rules: { notBefore: { column: 'from_day' } } }),
    fk('place_id', 'Place', 'places', empty),
    text('file', 'File', 200, { ...empty, rules: { file: { accept: ['csv'], maxBytes: 10 * 1024 * 1024 } } }),
    int('people', 'People', { default: 0 }),
    int('minutes', 'Minutes', { default: 0 }),
    int('left_out', 'Days left out', { default: 0 }),
    fk('replaces_id', 'Replaces', 'exports', empty),
    account('by_id', 'Made by', { stamp: { set: 'user-id', on: 'create', strict: true } }),
    ofSample(),
    madeAt,
  ],
};

/** What went out, line by line, as it was that day: whether an hour was sent, and in which version, is read from here. */
const exportLines: Doc = {
  ref: 'export_lines',
  ...NAMED,
  label: words('Line of a pay file'),
  labelPlural: words('Lines of a pay file'),
  // A stay stands in a file once, and only until its bytes are there: what went out stays as it went.
  unique: [['export_id', 'stint_id', 'version']],
  indexes: [['stint_id', 'version']],
  columns: [
    pk,
    fk('export_id', 'Pay file', 'exports', { rules: { linkable: { where: [{ column: 'file', isNull: true }] } } }),
    // From the stay: payroll reads no membership, which holds the clock.
    fk('member_id', 'Membership', 'members', { ...empty, rules: taken('stint_id', 'member_id') }),
    fk('stint_id', 'Stay at work', 'stints'),
    fk('person_id', 'Person', 'people', { ...empty, rules: taken('stint_id', 'person_id') }),
    keptFrom(taken('stint_id', 'kept_from')),
    sampleToo,
    int('version', 'Version'),
    date('day', 'Day'),
    moment('in_at', 'In'),
    moment('out_at', 'Out'),
    breakMinutes,
    int('minutes', 'Minutes', { default: 0 }),
  ],
};

/** The outbox: who was told what. A message names a day or a week, never an hour and never why somebody is away. */
const messages: Doc = {
  ref: 'messages',
  ...NAMED,
  label: words('Message'),
  labelPlural: words('Messages'),
  indexes: [['person_id']],
  columns: [
    pk,
    one('kind', 'What it says', KINDS),
    one('status', 'Status', { queued: 'Waiting', sent: 'Sent', failed: 'Failed', skipped: 'Not sent' }, { default: 'queued' }),
    text('to_address', 'Sent to', 254, { ...empty, rules: personal }),
    text('language', 'Language', 12, empty),
    moment('due', 'Due', empty),
    moment('sent_at', 'Sent at', empty),
    text('error', 'Error', 500, empty),
    text('skip_reason', 'Why not sent', 40, empty),
    text('repeat_key', 'Once for', 120, empty),
    // Whose address it goes to, and so who is told.
    fk('contact_id', 'Goes to', 'person_contact', { ...empty, hidden: true }),
    fk('person_id', 'Person', 'people', { ...empty, rules: taken('contact_id', 'person_id') }),
    fk('place_id', 'Place', 'places', empty),
    fk('week_id', 'Week', 'weeks', empty),
    fk('shift_id', 'Shift', 'shifts', empty),
    fk('offer_id', 'Offer of open shifts', 'offers', { ...empty, hidden: true }),
    fk('request_id', 'Request', 'requests', empty),
    fk('correction_id', 'Correction', 'corrections', empty),
    fk('stint_id', 'Stay at work', 'stints', empty),
    madeAt,
  ],
};

export const HOURS: readonly Doc[] = [taps, stints, stintVersions, corrections, sheets, exportsTable, exportLines, messages, receipts('day_receipts', 'Receipt of an absence', 'Receipts of absences'), receipts('hour_receipts', 'Receipt of hours', 'Receipts of hours')];
