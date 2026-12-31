/**
 * WHO REACHES WHAT. Two shapes, used for every table that hangs on a
 * membership:
 *
 *  - OWN: the rows of the memberships that are the reader's own account;
 *  - LED: the rows of the places where the reader's own membership leads.
 *
 * A reader's roles add up, rows with rows and columns with columns. So what
 * no member of staff may see of a colleague is never a column of a table
 * whose rows they reach: colleagues read each other in `people` and in the
 * published shifts, and nowhere else. And whatever somebody may never do to
 * their own hours stands on the column (`rules.changes`), not on a role.
 */
import type { Doc } from './words.ts';

const own = (via = 'member_id'): Doc => ({ reach: 'own', via, by: 'user_id' });
const LED: Doc = { reach: 'own', listedWhile: { table: 'members', column: 'lead', in: [true] } };
const LISTED: Doc = { reach: 'own' };
/** The rows that name the reader's own account. */
const MINE: Doc = { reach: 'own', by: 'user_id' };

type Action = 'create' | 'read' | 'update' | 'delete' | 'read_pii' | 'export' | 'history';
const may = (table: string, ...actions: Action[]): string[] => actions.map((action) => `table:@${table}:${action}`);
const page = (...refs: string[]): string[] => refs.map((ref) => `page:@staff-rota-${ref}:view`);
const all = (table: string): string[] => may(table, 'read', 'create', 'update', 'delete');

/** What a colleague sees of a person: never an account, never where else they are kept. */
const COLLEAGUE = ['short_name', 'colour', 'active'];
/** A shift as everybody at the place reads it: no account, and nothing that says it was another one before. */
const SHIFT_SEEN = ['week_id', 'place_id', 'week_state', 'member_id', 'person_id', 'job_id', 'job_name', 'day', 'starts_at', 'ends_at', 'break_minutes', 'planned_minutes', 'state', 'asked'];
/**
 * Never when it was written: a sickness said in the morning and prolonged day
 * by day would show in it, and why somebody is away is nobody's to read here.
 */
const AWAY_SEEN = ['id', 'member_id', 'first_day', 'last_day', 'first_part', 'last_part', 'from_time', 'to_time', 'state', 'by_hand'];
/** Only what stands. What was taken back, and written again with another end, would tell the same. */
const STANDS: Doc = { column: 'state', in: ['active'] };
/** What a planner sets on a membership; the clock's columns are the ledger's. */
const MEMBER_SET = ['staff_no', 'lead', 'active', 'sample'];

const planner: Doc = {
  key: 'planner',
  name: 'Rota planner',
  permissions: [
    ...may('settings', 'read', 'update'),
    ...all('places'),
    ...all('jobs'),
    ...all('shift_templates'),
    ...may('people', 'read', 'read_pii', 'create', 'update'),
    ...may('members', 'read', 'read_pii', 'create', 'update'),
    ...may('person_private', 'read', 'read_pii', 'create', 'update'),
    ...may('person_contact', 'read', 'read_pii', 'create', 'update'),
    ...may('member_private', 'read', 'read_pii', 'create', 'update'),
    ...may('member_pay', 'read', 'read_pii', 'create', 'update'),
    ...all('member_jobs'),
    ...all('availability'),
    ...may('away', 'read', 'read_pii', 'create', 'update'),
    ...all('weeks'),
    ...all('week_private'),
    ...all('shifts'),
    ...may('shifts', 'history'),
    ...may('offers', 'read', 'create'),
    ...may('missed', 'read'),
    ...all('shift_notes'),
    ...may('shift_answers', 'read'),
    ...may('busy_asks', 'read', 'create'),
    ...may('busy_lines', 'read', 'create'),
    ...may('requests', 'read', 'create', 'update'),
    ...may('taps', 'read'),
    ...may('stints', 'read'),
    ...may('stint_versions', 'read'),
    ...may('corrections', 'read', 'create', 'update'),
    ...may('sheets', 'read', 'update'),
    ...may('exports', 'read', 'create', 'update'),
    ...may('export_lines', 'read', 'create'),
    ...may('messages', 'read', 'delete'),
    ...may('hour_receipts', 'read'),
    ...page('week', 'requests', 'clear-up', 'hours', 'pay-file', 'people', 'tablets', 'settings', 'old-hours', 'places', 'jobs', 'shift-templates', 'messages'),
  ],
  limits: {
    members: { creatable: ['place_id', 'person_id', ...MEMBER_SET], writable: MEMBER_SET },
    away: {
      readable: [...AWAY_SEEN, 'person_table', 'person_row', 'who'],
      rows: { read: { reach: 'all', while: STANDS } },
      creatable: ['member_id', 'first_day', 'last_day', 'first_part', 'last_part', 'from_time', 'to_time', 'by_hand', 'person_table', 'person_row'],
      writable: ['member_id', 'state'],
    },
    requests: { writable: ['state', 'refused_why'], writableValues: { state: ['approved', 'refused', 'withdrawn'] } },
    corrections: { writable: ['state', 'refused_why'] },
    sheets: { writable: ['state'], writableValues: { state: ['approved'] } },
    exports: { writable: ['file', 'sample'] },
    // The address of whoever has left is cleared here too. What was sent, and when, stays as it was.
  },
};

const lead: Doc = {
  key: 'lead',
  name: 'Place lead',
  permissions: [
    ...may('settings', 'read'),
    ...may('places', 'read'),
    ...may('jobs', 'read'),
    ...all('shift_templates'),
    ...may('people', 'read', 'read_pii'),
    ...may('members', 'read', 'read_pii'),
    ...may('member_private', 'read', 'read_pii'),
    ...may('member_pay', 'read', 'read_pii'),
    ...may('member_jobs', 'read'),
    ...may('availability', 'read'),
    ...may('away', 'read'),
    ...may('weeks', 'read', 'create', 'update', 'delete'),
    ...all('week_private'),
    // Colleagues read a shift and never that it was another one before.
    ...may('shifts', 'read', 'create', 'update', 'delete', 'history'),
    ...may('offers', 'read', 'create'),
    ...may('missed', 'read'),
    ...all('shift_notes'),
    ...may('shift_answers', 'read'),
    ...may('busy_asks', 'read', 'create'),
    ...may('busy_lines', 'read', 'create'),
    ...may('requests', 'read', 'update'),
    ...may('taps', 'read'),
    ...may('stints', 'read'),
    ...may('stint_versions', 'read'),
    ...may('corrections', 'read', 'create', 'update'),
    ...may('sheets', 'read', 'update'),
    ...page('week', 'requests', 'clear-up', 'hours', 'tablets'),
  ],
  limits: {
    places: { rows: { read: LED } },
    shift_templates: { rows: { read: [LED, { reach: 'all', while: { column: 'active', in: [true] } }], update: LED, delete: LED } },
    people: { readable: COLLEAGUE, rows: { read: LISTED } },
    members: { rows: { read: LED } },
    member_private: { rows: { read: LED } },
    member_pay: { rows: { read: LED } },
    member_jobs: { rows: { read: LED } },
    availability: { rows: { read: LED } },
    away: { readable: AWAY_SEEN, rows: { read: { ...LED, while: STANDS } } },
    weeks: { rows: { read: LED, update: LED, delete: LED } },
    week_private: { rows: { read: LED, update: LED, delete: LED } },
    shifts: { readable: SHIFT_SEEN, rows: { read: LED, update: LED, delete: LED } },
    offers: { readable: ['place_id', 'job_id', 'state', 'given_up_by', 'created_at'], rows: { read: LED } },
    missed: { rows: { read: LED } },
    busy_asks: { rows: { read: LED } },
    busy_lines: { rows: { read: LED } },
    shift_notes: { rows: { read: LED, update: LED, delete: LED } },
    shift_answers: { rows: { read: LED } },
    requests: { rows: { read: LED, update: LED }, writable: ['state', 'refused_why'], writableValues: { state: ['approved', 'refused'] } },
    taps: { rows: { read: LED } },
    stints: { rows: { read: LED } },
    stint_versions: { rows: { read: LED } },
    // Asking for a correction of their own hours is theirs like anybody's. Saying yes or no to it never is, and that stands on the column `state`.
    corrections: { rows: { read: LED, update: LED }, writable: ['state', 'refused_why'] },
    sheets: { rows: { read: LED, update: { ...LED, notBy: 'member_id.user_id' } }, writable: ['state'], writableValues: { state: ['approved'] } },
  },
};

const PUBLISHED = ['published', 'past'];

const staff: Doc = {
  key: 'staff',
  name: 'Member of staff',
  permissions: [
    ...may('settings', 'read'),
    ...may('places', 'read'),
    ...may('jobs', 'read'),
    ...may('people', 'read', 'read_pii'),
    ...may('members', 'read', 'read_pii'),
    ...may('person_private', 'read', 'read_pii'),
    ...may('person_contact', 'read', 'read_pii', 'update'),
    ...may('member_private', 'read', 'read_pii'),
    ...may('member_pay', 'read', 'read_pii'),
    ...may('member_jobs', 'read'),
    ...all('availability'),
    ...may('away', 'read'),
    ...may('weeks', 'read'),
    ...may('shifts', 'read'),
    ...may('shift_notes', 'read'),
    ...may('shift_answers', 'read', 'create'),
    ...may('requests', 'read', 'create', 'update'),
    ...may('taps', 'read', 'create'),
    ...may('stints', 'read'),
    ...may('stint_versions', 'read'),
    ...may('corrections', 'read', 'create'),
    ...may('sheets', 'read'),
    ...page('me'),
  ],
  limits: {
    // How long their hours are kept, and nothing else of how it is set up.
    settings: { readable: ['keep_years'] },
    places: { rows: { read: LISTED } },
    people: { readable: COLLEAGUE, rows: { read: LISTED } },
    // Their own memberships and nobody else's: the clock of a colleague is not theirs to read.
    members: { rows: { read: MINE } },
    person_private: { rows: { read: MINE } },
    // Which mails they want, and in which language. The address is the planner's to change.
    person_contact: { rows: { read: MINE, update: MINE }, writable: ['mails', 'no_offers', 'self_id', 'language'] },
    member_private: { rows: { read: own() } },
    member_pay: { rows: { read: own() } },
    member_jobs: { rows: { read: LISTED } },
    availability: { rows: { read: own(), update: own(), delete: own() } },
    away: { readable: AWAY_SEEN, rows: { read: own() } },
    weeks: { readable: ['place_id', 'week_of', 'state', 'published_at'], rows: { read: { reach: 'own', while: { column: 'state', in: PUBLISHED } } } },
    // Open and given ones of the weeks that are out, and their own that were called off.
    shifts: { readable: SHIFT_SEEN, rows: { read: [{ reach: 'own', while: { column: 'shown', in: [1] } }, { ...MINE, while: { column: 'shown', in: [2] } }] } },
    // What was written to them; never what is for leads.
    shift_notes: { rows: { read: { ...MINE, while: { column: 'for_whom', in: ['person'] } } } },
    shift_answers: { rows: { read: own() }, creatable: ['shift_id', 'member_id', 'what', 'text'] },
    requests: {
      rows: { read: [own('from_member'), own('to_member')], update: [own('from_member'), own('to_member')] },
      creatable: ['kind', 'shift_id', 'other_shift_id', 'from_member', 'note', 'client_key'],
      writable: ['state', 'refused_why'],
      writableValues: { state: ['agreed', 'refused', 'withdrawn'] },
    },
    taps: { rows: { read: own() }, creatable: ['member_id', 'via', 'kind', 'said_at', 'said_on', 'said_prev', 'break_said', 'late', 'client_key'], creatableValues: { via: ['phone'] } },
    stints: { rows: { read: own() } },
    stint_versions: { rows: { read: own() } },
    corrections: { rows: { read: own() }, creatable: ['member_id', 'stint_id', 'what', 'day', 'in_at', 'out_at', 'break_minutes', 'reason', 'client_key'] },
    sheets: { rows: { read: MINE } },
  },
};

const SENT: Doc = { reach: 'all', while: { column: 'state', in: ['approved', 'changed'] } };

/**
 * The hours of approved weeks, and of no other. No membership: the clock
 * stands there, and somebody who does the payroll and works here too would
 * read everybody's, since columns add up. Who and where is on the sheet.
 */
const payroll: Doc = {
  key: 'payroll',
  name: 'Payroll',
  permissions: [
    ...may('places', 'read'),
    ...may('people', 'read', 'read_pii'),
    ...may('person_private', 'read', 'read_pii'),
    ...may('member_pay', 'read', 'read_pii'),
    ...may('stints', 'read'),
    ...may('sheets', 'read'),
    ...may('exports', 'read', 'create', 'update'),
    ...may('export_lines', 'read', 'create'),
    ...page('pay-file'),
  ],
  limits: {
    people: { readable: COLLEAGUE },
    exports: { writable: ['file'] },
    sheets: { rows: { read: SENT } },
    stints: { rows: { read: { reach: 'all', while: { column: 'sheet_state', in: ['approved', 'changed'] } } } },
  },
};

export const ROLES: readonly Doc[] = [planner, lead, staff, payroll];
