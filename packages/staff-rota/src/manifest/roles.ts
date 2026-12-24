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

type Action = 'create' | 'read' | 'update' | 'delete' | 'read_pii' | 'export';
const may = (table: string, ...actions: Action[]): string[] => actions.map((action) => `table:@${table}:${action}`);
const page = (...refs: string[]): string[] => refs.map((ref) => `page:@staff-rota-${ref}:view`);
const all = (table: string): string[] => may(table, 'read', 'create', 'update', 'delete');

/** What a colleague sees of a person: never an account, never where else they are kept. */
const COLLEAGUE = ['short_name', 'colour', 'active'];
const AWAY_SEEN = ['member_id', 'first_day', 'last_day', 'first_part', 'last_part', 'state', 'by_hand', 'created_at'];
/** What a planner sets on a membership; the clock's columns are the ledger's. */
const MEMBER_SET = ['staff_no', 'lead', 'active'];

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
    ...may('member_private', 'read', 'read_pii', 'create', 'update'),
    ...all('member_jobs'),
    ...all('availability'),
    ...may('away', 'read', 'read_pii', 'create', 'update'),
    ...all('weeks'),
    ...all('shifts'),
    ...all('shift_notes'),
    ...may('requests', 'read', 'create', 'update'),
    ...may('taps', 'read'),
    ...may('stints', 'read'),
    ...may('stint_versions', 'read'),
    ...may('corrections', 'read', 'create', 'update'),
    ...may('sheets', 'read', 'update'),
    ...may('exports', 'read', 'create', 'update'),
    ...may('export_lines', 'read', 'create'),
    ...may('messages', 'read'),
    ...may('day_receipts', 'read'),
    ...may('hour_receipts', 'read'),
    ...page('week', 'requests', 'clear-up', 'hours', 'pay-file', 'people', 'tablets', 'settings', 'old-hours', 'places', 'jobs', 'shift-templates'),
  ],
  limits: {
    members: { creatable: ['place_id', 'person_id', ...MEMBER_SET], writable: MEMBER_SET },
    away: { creatable: ['member_id', 'first_day', 'last_day', 'first_part', 'last_part'], writable: ['member_id', 'state'] },
    requests: { writable: ['state', 'refused_why'], writableValues: { state: ['approved', 'refused', 'withdrawn'] } },
    corrections: { writable: ['state', 'refused_why'] },
    sheets: { writable: ['state'], writableValues: { state: ['approved'] } },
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
    ...may('member_jobs', 'read'),
    ...may('availability', 'read'),
    ...may('away', 'read'),
    ...may('weeks', 'read', 'create', 'update', 'delete'),
    ...may('shifts', 'read', 'create', 'update', 'delete'),
    ...all('shift_notes'),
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
    member_jobs: { rows: { read: LED } },
    availability: { rows: { read: LED } },
    away: { readable: AWAY_SEEN, rows: { read: LED } },
    weeks: { rows: { read: LED, update: LED, delete: LED } },
    shifts: { rows: { read: LED, update: LED, delete: LED } },
    shift_notes: { rows: { read: LED, update: LED, delete: LED } },
    requests: { rows: { read: LED, update: LED }, writable: ['state', 'refused_why'], writableValues: { state: ['approved', 'refused'] } },
    taps: { rows: { read: LED } },
    stints: { rows: { read: LED } },
    stint_versions: { rows: { read: LED } },
    corrections: { rows: { read: LED, update: { ...LED, notBy: 'member_id.user_id' } }, writable: ['state', 'refused_why'] },
    sheets: { rows: { read: LED, update: { ...LED, notBy: 'member_id.user_id' } }, writable: ['state'], writableValues: { state: ['approved'] } },
  },
};

const PUBLISHED = ['published', 'past'];

const staff: Doc = {
  key: 'staff',
  name: 'Member of staff',
  permissions: [
    ...may('places', 'read'),
    ...may('jobs', 'read'),
    ...may('people', 'read', 'read_pii'),
    ...may('members', 'read', 'read_pii'),
    ...may('person_private', 'read', 'read_pii'),
    ...may('member_private', 'read', 'read_pii'),
    ...may('member_jobs', 'read'),
    ...all('availability'),
    ...may('away', 'read'),
    ...may('weeks', 'read'),
    ...may('shifts', 'read'),
    ...may('shift_notes', 'read', 'create'),
    ...may('requests', 'read', 'create', 'update'),
    ...may('taps', 'read', 'create'),
    ...may('stints', 'read'),
    ...may('stint_versions', 'read'),
    ...may('corrections', 'read', 'create'),
    ...may('sheets', 'read'),
    ...page('me'),
  ],
  limits: {
    places: { rows: { read: LISTED } },
    people: { readable: COLLEAGUE, rows: { read: LISTED } },
    // Their own memberships and nobody else's: the clock of a colleague is not theirs to read.
    members: { rows: { read: MINE } },
    person_private: { rows: { read: MINE } },
    member_private: { rows: { read: own() } },
    member_jobs: { rows: { read: LISTED } },
    availability: { rows: { read: own(), update: own(), delete: own() } },
    away: { readable: AWAY_SEEN, rows: { read: own() } },
    weeks: { readable: ['place_id', 'week_of', 'state', 'published_at', 'version'], rows: { read: { reach: 'own', while: { column: 'state', in: PUBLISHED } } } },
    shifts: { rows: { read: { reach: 'own', while: { column: 'week_state', in: PUBLISHED } } } },
    shift_notes: { rows: { read: { ...own(), while: { column: 'for_whom', in: ['person'] } } }, creatable: ['shift_id', 'member_id', 'for_whom', 'what', 'text'], creatableValues: { for_whom: ['lead'] } },
    requests: {
      rows: { read: [own('from_member'), own('to_member')], update: [own('from_member'), own('to_member')] },
      creatable: ['kind', 'shift_id', 'other_shift_id', 'from_member', 'note', 'client_key'],
      writable: ['state', 'refused_why'],
      writableValues: { state: ['agreed', 'refused', 'withdrawn'] },
    },
    taps: { rows: { read: own() }, creatable: ['member_id', 'via', 'kind', 'said_at', 'said_on', 'said_prev', 'break_said', 'late', 'client_key'], creatableValues: { via: ['phone'] } },
    stints: { rows: { read: own() } },
    stint_versions: { rows: { read: own() } },
    corrections: { rows: { read: own() }, creatable: ['member_id', 'stint_id', 'what', 'day', 'in_at', 'out_at', 'break_minutes', 'reason'] },
    sheets: { rows: { read: MINE } },
  },
};

const SENT: Doc = { reach: 'all', while: { column: 'state', in: ['approved', 'changed'] } };

const payroll: Doc = {
  key: 'payroll',
  name: 'Payroll',
  permissions: [
    ...may('places', 'read'),
    ...may('people', 'read', 'read_pii'),
    ...may('members', 'read', 'read_pii'),
    ...may('person_private', 'read', 'read_pii'),
    ...may('member_private', 'read', 'read_pii'),
    ...may('stints', 'read'),
    ...may('stint_versions', 'read'),
    ...may('corrections', 'read'),
    ...may('sheets', 'read'),
    ...may('exports', 'read', 'create', 'update'),
    ...may('export_lines', 'read', 'create'),
    ...page('pay-file'),
  ],
  limits: {
    people: { readable: COLLEAGUE },
    members: { readable: ['place_id', 'person_id', 'short_name', 'active'] },
    sheets: { rows: { read: SENT } },
  },
};

export const ROLES: readonly Doc[] = [planner, lead, staff, payroll];
