/**
 * THE MANIFEST, HELD TO WHAT THIS ADD-ON PROMISES. The hours of people at
 * work are read by the wrong person because of one word in a file like this:
 * so each promise has a test here, and `src/contract` asks a real Adminium.
 */
import { readFileSync } from 'node:fs';

import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

// @ts-expect-error a plain script, read as the build runs it
import { manifestFiles } from '../scripts/manifest.mjs';
import manifest from '../manifest.json' with { type: 'json' };
import { OUTPUT } from '../vite.config.ts';
import { TABLES } from './manifest/index.ts';
import { CLOCK_DOOR, PENDING } from './manifest/pending.ts';
import { SCREENS } from './manifest/pages.ts';
import { ROLES } from './manifest/roles.ts';
import type { Doc } from './manifest/words.ts';

const table = (ref: string): Doc => TABLES.find((one) => one['ref'] === ref)!;
const columns = (ref: string): Doc[] => table(ref)['columns'] as Doc[];
const column = (ref: string, name: string): Doc => columns(ref).find((one) => one['ref'] === name)!;
const role = (key: string): { permissions: string[]; limits: Record<string, Doc> } => ROLES.find((one) => one['key'] === key) as never;
const rowsOf = (key: string, ref: string, action: string): unknown => (role(key).limits[ref]?.['rows'] as Doc | undefined)?.[action];

/** The rows that say when somebody worked, was away, or can work. */
const HOURS = ['taps', 'stints', 'stint_versions', 'sheets', 'corrections'];
const PRIVATE = [...HOURS, 'member_private', 'availability', 'away'];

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

  it('holds nothing that waits for a newer Adminium', () => {
    const text = JSON.stringify(manifest);
    for (const one of PENDING.filter((pending) => ['pinDoors', "access: 'named'", 'timestamp?', "keep: 'working-time'"].includes(pending.word))) expect(text, one.word).not.toContain(one.word.replace(/^\w+: |'/g, ''));
    for (const act of CLOCK_DOOR['acts'] as Doc[]) {
      const { table: into, set } = act['create'] as { table: string; set: Record<string, unknown> };
      for (const name of Object.keys(set)) expect(column(into, name), name).toBeDefined();
    }
    for (const name of Object.values(CLOCK_DOOR['writes'] as Doc).map((one) => (typeof one === 'string' ? one : String((one as Doc)['column'])))) expect(column('taps', name), name).toBeDefined();
    for (const name of Object.values(CLOCK_DOOR['settings'] as Doc)) expect(column('settings', String(name)), String(name)).toBeDefined();
  });
});

describe('who reads the hours of whom', () => {
  it.each(PRIVATE)('%s hangs on the membership, never on a listing of its own', (ref) => {
    for (const way of table(ref)['belongs'] as Doc[]) expect(Object.keys(way)).not.toContain('through');
  });

  it.each(PRIVATE)('%s: staff read their own, a lead those of the places they lead', (ref) => {
    expect(rowsOf('staff', ref, 'read')).toMatchObject({ reach: 'own', by: 'user_id' });
    expect(rowsOf('lead', ref, 'read')).toEqual({ reach: 'own', listedWhile: { table: 'members', column: 'lead', in: [true] } });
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
  });

  it('a tap from a phone is the person’s own', () => {
    expect((column('taps', 'via')['rules'] as Doc)['changes']).toEqual([{ to: ['phone'], by: 'member_id.user_id' }]);
    expect((role('staff').limits['taps']!['creatableValues'] as Doc)['via']).toEqual(['phone']);
  });
});
