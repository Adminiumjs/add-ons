/**
 * THE MANIFEST, HELD TO WHAT THIS ADD-ON PROMISES. The hours of people at
 * work are read by the wrong person because of one word in a file like this:
 * so each promise has a test here, and `src/contract` asks a real Adminium.
 */
import { readFileSync } from 'node:fs';

import { recordClassIssues, validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

// @ts-expect-error a plain script, read as the build runs it
import { manifestFiles } from '../scripts/manifest.mjs';
import manifest from '../manifest.json' with { type: 'json' };
import { OUTPUT } from '../vite.config.ts';
import { TABLES } from './manifest/index.ts';
import { CLOCK_DOOR } from './manifest/door.ts';
import { HOURS_KEPT } from './manifest/pending.ts';
import { SCREENS } from './manifest/pages.ts';
import { ROLES } from './manifest/roles.ts';
import type { Doc } from './manifest/words.ts';
import { REMOVES } from './shared/keeping.ts';

const table = (ref: string): Doc => TABLES.find((one) => one['ref'] === ref)!;
const columns = (ref: string): Doc[] => table(ref)['columns'] as Doc[];
const column = (ref: string, name: string): Doc => columns(ref).find((one) => one['ref'] === name)!;
const role = (key: string): { permissions: string[]; limits: Record<string, Doc> } => ROLES.find((one) => one['key'] === key) as never;
const rowsOf = (key: string, ref: string, action: string): unknown => (role(key).limits[ref]?.['rows'] as Doc | undefined)?.[action];

/** The rows that say when somebody worked, was away, or can work. */
const HOURS = ['taps', 'stints', 'stint_versions', 'sheets', 'corrections'];
const PRIVATE = [...HOURS, 'member_private', 'member_pay', 'availability', 'away'];

describe('the file', () => {
  it('is what the sources say, and Adminium takes it', () => {
    for (const [name, text] of Object.entries(manifestFiles() as Record<string, string>)) expect(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'), `${name}: run npm run manifest`).toBe(text);
    const read = validateManifest(manifest);
    expect(read.ok ? [] : read.issues.map((issue) => `${issue.path}: ${issue.message}`)).toEqual([]);
  });

  it('names every file the build writes, and no other', () => {
    expect(manifest.addOn.provides.map((one) => one.server)).toEqual([OUTPUT.server]);
    expect(Object.fromEntries(SCREENS.map((one) => [one['ref'], one['client']]))).toEqual(OUTPUT.pages);
  });

  it('the shared tablet names columns there are', () => {
    expect(manifest.pinDoors).toHaveLength(1);
    for (const act of CLOCK_DOOR['acts'] as Doc[]) {
      const { table: into, set } = act['create'] as { table: string; set: Record<string, unknown> };
      for (const name of Object.keys(set)) expect(column(into, name), name).toBeDefined();
    }
    for (const name of Object.values(CLOCK_DOOR['writes'] as Doc).map((one) => (typeof one === 'string' ? one : String((one as Doc)['column'])))) expect(column('taps', name), name).toBeDefined();
    for (const name of Object.values(CLOCK_DOOR['settings'] as Doc)) expect(column('settings', String(name)), String(name)).toBeDefined();
  });
});

describe('how long hours are kept', () => {
  /** The class with a law today's Adminium knows: everything else about it is held to the same rules. */
  const known = { ...HOURS_KEPT, law: 'tax' };

  it('all hours of a week go on one day, and each row says whose it is', () => {
    expect(recordClassIssues([known] as never, TABLES as never)).toEqual([]);
    expect([...(HOURS_KEPT['tables'] as string[])].sort()).toEqual([...HOURS, 'export_lines'].sort());
    for (const ref of HOURS_KEPT['tables'] as string[]) {
      expect(column(ref, 'person_id')['references'], ref).toBe('people');
      expect((column(ref, 'kept_from')['rules'] as Doc)[['stints', 'stint_versions', 'export_lines'].includes(ref) ? 'copy' : 'stamp'], ref).toBeDefined();
    }
    // Never shorter than the least the settings take.
    const { validation } = column('settings', 'keep_years')['rules'] as { validation: { min: number } };
    expect((HOURS_KEPT['keep'] as Doc)['n']).toBe(validation.min);
  });

  it('the page asks for a yes only once something goes', () => {
    expect(REMOVES).toBe(JSON.stringify(manifest).includes('"recordClasses"'));
  });

  // Red the day an add-on may say it: then the class moves out of `pending.ts`, and `REMOVES` goes to true with the word that waits for a yes.
  it.fails('Adminium takes the class from an add-on, with the law on working time', () => {
    expect(validateManifest({ ...manifest, recordClasses: [HOURS_KEPT] }).ok).toBe(true);
  });
});

describe('who reads the hours of whom', () => {
  it('a role that was given every table does not get the hours, absences and details of people with them', () => {
    const open = TABLES.filter((one) => one['access'] !== 'named').map((one) => one['ref']);
    // Who works where and when, and what it is made of.
    expect(open).toEqual(['settings', 'places', 'jobs', 'shift_templates', 'people', 'members', 'member_jobs', 'weeks', 'shifts']);
  });

  it('only who answers corrections may have a tap worked out again', () => {
    const again = manifest.addOn.ledgers.flatMap((ledger) => Object.entries(ledger.actions as unknown as Record<string, Doc>).flatMap(([id, action]) => (action['again'] === undefined ? [] : [[id, action['again']]])));
    expect(again).toEqual([['tap', { table: 'corrections', may: 'update' }]]);
    expect(ROLES.filter((one) => (one['permissions'] as string[]).includes('table:@corrections:update')).map((one) => one['key'])).toEqual(['planner', 'lead']);
  });

  it('a phone keeps nothing that was said in private, and no number a person is paid by', () => {
    const { reads } = manifest.addOn.pages.find((one) => one.ref === 'staff-rota-me')!.offline!;
    expect(reads.filter((ref) => ['person_private', 'person_contact', 'member_private', 'member_pay', 'corrections', 'sheets', 'stint_versions', 'messages', 'settings'].includes(ref))).toEqual([]);
  });

  it.each(PRIVATE)('%s hangs on the membership, never on a listing of its own', (ref) => {
    for (const way of table(ref)['belongs'] as Doc[]) expect(Object.keys(way)).not.toContain('through');
  });

  it.each(PRIVATE)('%s: staff read their own, a lead those of the places they lead', (ref) => {
    expect(rowsOf('staff', ref, 'read')).toMatchObject({ reach: 'own', by: 'user_id' });
    // An absence that was taken back is nobody's to read: written again and again, it would say more than the days.
    expect(rowsOf('lead', ref, 'read')).toEqual({ reach: 'own', listedWhile: { table: 'members', column: 'lead', in: [true] }, ...(ref === 'away' ? { while: { column: 'state', in: ['active'] } } : {}) });
  });

  it('how an absence came about is read by nobody: not when it was written, not by whom, and not what was taken back', () => {
    for (const key of ['planner', 'lead', 'staff']) {
      expect(role(key).limits['away']!['readable']).not.toContain('created_at');
      expect(role(key).limits['away']!['readable']).not.toContain('receipt_id');
      expect(role(key).permissions.filter((one) => one.includes('@day_receipts'))).toEqual([]);
    }
    expect(rowsOf('planner', 'away', 'read')).toEqual({ reach: 'all', while: { column: 'state', in: ['active'] } });
  });

  it('an app reads who is in and since when, and nothing else of a person', () => {
    const grants = manifest.requiredSchema.tables.map((one) => [one.ref, (one as Doc)['appGrants']]).filter(([, grant]) => grant !== undefined);
    expect(grants).toEqual([['members', { actions: ['read', 'read_pii'], readable: ['id', 'person_id', 'short_name', 'active', 'clock_state', 'since'] }]]);
  });

  it('a colleague is a name and a colour', () => {
    expect(role('staff').limits['people']!['readable']).toEqual(['short_name', 'colour', 'active']);
    expect(rowsOf('staff', 'members', 'read')).toEqual({ reach: 'own', by: 'user_id' });
  });

  it('why somebody is away is nowhere: not in a column, not in an input, not in a screen’s word', () => {
    expect(columns('away').map((one) => one['ref'])).toEqual(expect.not.arrayContaining(['kind', 'type', 'reason', 'leave_type', 'note', 'why']));
    const away = (manifest.addOn.ledgers.find((one) => one.id === 'days')!.actions as unknown as Record<string, { inputs: Doc }>)['away']!;
    expect(Object.keys(away.inputs)).toEqual(['employee', 'who', 'first_day', 'last_day', 'first_part', 'last_part']);
    // The name another app gave is for the planner, who says who it is.
    for (const key of ['lead', 'staff']) expect(role(key).limits['away']!['readable']).not.toContain('who');
    expect(role('payroll').permissions.filter((one) => one.includes('@away'))).toEqual([]);
  });

  it('nobody but the planner and payroll can take a list out', () => {
    for (const key of ['lead', 'staff']) expect(role(key).permissions.filter((one) => /:export$|@exports|@export_lines|@messages/.test(one))).toEqual([]);
  });
});

describe('what a shift and a week give away', () => {
  const refs = (ref: string): string[] => columns(ref).map((one) => String(one['ref']));
  const seen = ['week_id', 'place_id', 'week_state', 'member_id', 'person_id', 'job_id', 'job_name', 'day', 'starts_at', 'ends_at', 'break_minutes', 'planned_minutes', 'state', 'asked'];

  it('staff learn whom to ask, how many want a shift, and how long hours are kept: a name everybody reads, and two numbers', () => {
    expect(columns('shifts').find((one) => one['ref'] === 'asked')).toMatchObject({ rules: { rollup: { from: 'requests', via: 'shift_id', count: true, where: { column: 'state', eq: 'asked' } } } });
    expect(columns('places').find((one) => one['ref'] === 'contact_id')).toMatchObject({ references: 'people' });
    expect(role('staff').limits['settings']).toEqual({ readable: ['keep_years'] });
    // Who asks is still read by the two it is about, and by whoever leads.
    expect(rowsOf('staff', 'requests', 'read')).toEqual([{ reach: 'own', via: 'from_member', by: 'user_id' }, { reach: 'own', via: 'to_member', by: 'user_id' }]);
  });

  it('nothing on a shift says that it was another one before', () => {
    expect(refs('shifts').sort()).toEqual(['id', ...seen, 'user_id', 'backwards', 'shown', 'offer_id', 'to_answer', 'week_out_at', 'soon', 'stays', 'clocks_since', 'clocked_before', 'settled', 'sample', 'unclocked'].sort());
    // Whoever leads one place reads another as staff: columns add up, so both have the same list.
    for (const key of ['lead', 'staff']) expect(role(key).limits['shifts']!['readable']).toEqual(seen);
    // Who reads its history says so, and staff do not.
    expect(table('shifts')['history']).toBe('named');
    expect(ROLES.filter((one) => (one['permissions'] as string[]).includes('table:@shifts:history')).map((one) => one['key'])).toEqual(['planner', 'lead']);
  });

  it('nothing on a week says what is wrong with it', () => {
    expect(refs('weeks')).toEqual(['id', 'place_id', 'week_of', 'state', 'published_at', 'out_at', 'published_by', 'created_at']);
    expect(ROLES.filter((one) => (one['permissions'] as string[]).some((may) => may.includes('@week_private:'))).map((one) => one['key'])).toEqual(['planner', 'lead']);
  });

  it('a note belongs to the place of its shift, never to the membership it names', () => {
    expect(table('shift_notes')['belongs']).toEqual([{ via: 'shift_id' }]);
    expect(role('staff').permissions.filter((one) => one.includes('@shift_notes:'))).toEqual(['table:@shift_notes:read']);
    // What staff say is a row of their own, whatever roles they have.
    expect((column('shift_answers', 'member_id')['rules'] as Doc)['changes']).toEqual([{ by: 'member_id.user_id' }]);
  });

  it('a shift posts into no ledger: a swap would be refused', () => {
    expect(table('shifts')).not.toHaveProperty('postings');
  });

  it('payroll has no table that says how to reach somebody, and no other role lends it one', () => {
    expect(role('payroll').permissions.filter((one) => /@(person_contact|member_private):/.test(one))).toEqual([]);
    // Columns add up over roles, rows do not reach further: what stands beside a name or a number is payroll's to read.
    expect(columns('person_private').map((one) => one['ref'])).toEqual(['id', 'person_id', 'user_id', 'full_name']);
    expect(columns('member_pay').map((one) => one['ref'])).toEqual(['id', 'member_id', 'personnel_no']);
  });

  it('payroll reads approved hours, and no table that holds the clock', () => {
    expect(role('payroll').permissions.filter((one) => /@(members|taps|stint_versions|corrections|shifts|weeks|requests|availability):/.test(one))).toEqual([]);
    for (const [ref, on] of [['sheets', 'state'], ['stints', 'sheet_state']] as const) expect(rowsOf('payroll', ref, 'read')).toEqual({ reach: 'all', while: { column: on, in: ['approved', 'changed'] } });
  });
});

describe('no hour changes without a trace', () => {
  it('no role writes a stay, a version or a receipt, and none changes or deletes a tap', () => {
    for (const { permissions } of ROLES as unknown as { permissions: string[] }[]) {
      expect(permissions.filter((one) => /@(stints|stint_versions|hour_receipts|day_receipts):(create|update|delete)$/.test(one))).toEqual([]);
      expect(permissions.filter((one) => /@taps:(update|delete)$|@(sheets|corrections):delete$/.test(one))).toEqual([]);
    }
  });

  it('nobody says yes to their own hours or their own correction, whatever roles they have', () => {
    for (const ref of ['sheets', 'corrections']) {
      const [rule] = (column(ref, 'state')['rules'] as { changes: Doc[] }).changes;
      expect(rule!['notBy']).toEqual(['member_id.user_id', 'account_then']);
      expect(rule!['to']).toContain(ref === 'sheets' ? 'approved' : 'applied');
    }
    // Here and not on the lead's reach: Adminium holds a new row to that too, and a lead could not even ask.
    expect((column('corrections', 'state')['rules'] as { changes: Doc[] }).changes[0]!['to']).toEqual(['applied', 'refused']);
    expect(rowsOf('lead', 'corrections', 'update')).not.toHaveProperty('notBy');
  });

  it('a tap from a phone is the person’s own', () => {
    expect((column('taps', 'via')['rules'] as Doc)['changes']).toEqual([{ to: ['phone'], by: 'member_id.user_id' }]);
    expect((role('staff').limits['taps']!['creatableValues'] as Doc)['via']).toEqual(['phone']);
  });
});
