/**
 * THE MANIFEST, HELD TO WHAT IT PROMISES: accepted by the validator an install
 * uses, never behind its sources, and careful with the people in it. Who may
 * read what is written out here a second time on purpose: a column added to a
 * role by mistake has to be added in two places.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
// @ts-expect-error — a build script, plain JavaScript with no types of its own.
import { written } from '../scripts/manifest.mjs';
import { BUILT_FILES, SERVER } from '../vite.config.ts';
import { PENDING } from './manifest/pending.ts';
import { REASONS } from './manifest/seeds.ts';
import { HOLDS_PEOPLE } from './shared/forget.ts';
import { ROOT } from './testing/build.ts';

interface Column {
  ref: string;
  type: string;
  nullable?: boolean;
  default?: unknown;
  maxLength?: number;
  references?: string;
  rules?: Record<string, unknown>;
}
interface Table {
  ref: string;
  columns: Column[];
  expire?: { after: string; days: number; unless?: unknown };
  states?: { moves: Record<string, (string | { to: string; roles?: string[]; planned?: true; requires?: { children?: Record<string, number> } })[]> };
}
interface Role {
  key: string;
  permissions: string[];
  limits?: Record<string, { readable?: string[]; writable?: string[]; creatable?: string[]; rows?: unknown }>;
}
const tables = manifest.requiredSchema.tables as unknown as Table[];
const table = (ref: string): Table => tables.find((one) => one.ref === ref)!;
const role = (key: string): Role => (manifest.roles as unknown as Role[]).find((one) => one.key === key)!;
const personal = (ref: string): string[] => table(ref).columns.filter((column) => column.rules?.['personal'] === true).map((column) => column.ref);
const may = (key: string, verb: string): string[] => role(key).permissions.flatMap((permission) => /^table:@(\w+):(\w+)$/.exec(permission)?.slice(1).join(' ') ?? []).filter((one) => one.endsWith(` ${verb}`)).map((one) => one.split(' ')[0]!);

describe('the manifest', () => {
  it('is one an install accepts', () => {
    const result = validateManifest(manifest);
    expect(result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`)).toEqual([]);
  });
  it('is not behind src/manifest', () => {
    for (const [path, text] of Object.entries(written() as Record<string, string>)) expect(readFileSync(join(ROOT, path), 'utf8') === text, `${path}: run node scripts/manifest.mjs`).toBe(true);
  });
  it('names the files the build writes, and only those', () => {
    expect(manifest.addOn.provides).toEqual([{ contract: 'posting-rows', version: 1, server: SERVER }]);
    expect([SERVER, ...manifest.addOn.pages.map((page) => page.client)].sort()).toEqual([...BUILT_FILES].sort());
  });
  it('has twenty tables, each text of them bounded', () => {
    expect(tables).toHaveLength(20);
    for (const { ref, columns } of tables) for (const column of columns.filter((one) => one.type === 'text')) expect(column.maxLength, `${ref}.${column.ref}`).toBeGreaterThan(0);
  });
  it('says no word that is still waited for', () => {
    expect(new Set(PENDING.map((one) => one.id)).size).toBe(PENDING.length);
    expect(JSON.stringify(manifest)).not.toContain('"offline"');
    // Adminium knows a moment as an input since the lowest version this runs on (0.4.17). An address still brings none: an app hands over the day.
    const { address } = (manifest.addOn as unknown as { ledgers: { id: string; actions: Record<string, { inputs: Record<string, string> }> }[] }).ledgers[0]!.actions;
    expect(Object.values(address!.inputs)).not.toContain('timestamp?');
  });
  it('puts a stop on a round after it made the stop: one save runs its ledgers by name', () => {
    const { ledgers } = manifest.addOn as unknown as { ledgers: { id: string; actions: Record<string, unknown> }[] };
    const [makes, rides] = ['stop', 'next'].map((action) => ledgers.find((one) => Object.keys(one.actions).includes(action))!.id);
    expect(rides! > makes!).toBe(true);
  });
  it('brings one row of settings and seven reasons in eight languages', () => {
    expect(manifest.seeds.map((seed) => [seed.table, seed.rows.length])).toEqual([['settings', 1], ['fail_reasons', 7]]);
    for (const { names } of REASONS) expect(Object.keys(names).sort()).toEqual(['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW']);
    // Said on three ways, and the same on each: the row the add-on brings, Adminium's own list, and the pages.
    for (const tag of Object.keys(REASONS[0]!.names)) {
      const words = (folder: string): Record<string, string> => JSON.parse(readFileSync(join(ROOT, `translations/${folder}/${tag}.json`), 'utf8')) as Record<string, string>;
      const [labels, pages] = [words('manifest'), words('staff')];
      for (const { code, names } of REASONS) expect([labels[names['en-US']!], pages[`shared.office.reason.${code.replace(/_(\w)/g, (_, letter: string) => letter.toUpperCase())}`]], `${tag} ${code}`).toEqual([names[tag], names[tag]]);
    }
  });
});

describe('what is deleted, and when', () => {
  it('names a last day for every table that says anything of a person', () => {
    const kept = Object.fromEntries(tables.filter((one) => one.expire !== undefined).map((one) => [one.ref, [one.expire!.after, one.expire!.days]]));
    expect(kept).toEqual({
      runs: ['ends_at', 410],
      stops: ['closes_at', 400],
      vehicle_faults: ['fixed_at', 400],
      stop_items: ['created_at', 399],
      handovers: ['kept_from', 399],
      tries: ['kept_from', 399],
      proofs: ['received_at', 90],
      late_acts: ['received_at', 90],
      messages: ['created_at', 90],
      removals: ['kept_from', 399],
      addresses: ['last_used_at', 730],
    });
    // Drivers and the sender's own reply address are the business's own, and go when it takes them out.
    for (const { ref } of tables.filter((one) => personal(one.ref).length > 0)) expect([...Object.keys(kept), 'drivers', 'settings'], ref).toContain(ref);
  });
  it('counts from a day that is written as the row is, never from one another stamp brings', () => {
    for (const { ref, columns, expire } of tables.filter((one) => one.expire !== undefined && one.ref !== 'stops' && one.ref !== 'vehicle_faults')) {
      const after = columns.find((one) => one.ref === expire!.after)!;
      const stamp = after.rules?.['stamp'] as { on: unknown } | undefined;
      expect(stamp?.on === 'create' || after.default === 'now' || after.nullable !== true, `${ref}.${after.ref}`).toBe(true);
    }
  });
  it('lets a row go before the row it points at', () => {
    const days = (ref: string): number => table(ref).expire?.days ?? Infinity;
    for (const { ref, columns, expire } of tables) {
      // A message never holds the row it is about: Adminium takes the link out of it as the row goes.
      if (expire === undefined || ref === 'messages') continue;
      for (const column of columns.filter((one) => one.type === 'fk' && one.references !== ref)) expect(days(ref), `${ref}.${column.ref}`).toBeLessThan(days(column.references!));
    }
  });
  it('empties every column of a person when their details are to go', () => {
    for (const ref of ['stops', 'handovers', 'tries', 'late_acts'] as const) {
      // A yes or a no that Adminium works out, and nobody's name.
      const emptied = HOLDS_PEOPLE[ref] as readonly string[];
      expect(personal(ref).filter((column) => !emptied.includes(column) && !['has_mail', 'address_ok'].includes(column)), ref).toEqual([]);
      // Neither says who somebody is by itself; both go with the address.
      expect(emptied.filter((column) => !personal(ref).includes(column)), ref).toEqual(ref === 'stops' ? ['town', 'given_mark'] : []);
    }
  });
  it('says so once, for the office’s own button and for an app that removes a person', () => {
    const { stop, address } = manifest.addOn.ledgers.find((one) => one.id === 'stops')!.actions as unknown as Record<string, { holdsPeople?: unknown }>;
    expect(stop!.holdsPeople).toEqual(HOLDS_PEOPLE);
    // The rows are found by the posting that added the stop: under the other one an app would believe itself safe, and none would be found.
    expect(address!.holdsPeople).toBeUndefined();
  });
  it('keeps nothing of a person where nobody could empty it: in a column Adminium works out', () => {
    for (const ref of Object.keys(HOLDS_PEOPLE).filter((one) => HOLDS_PEOPLE[one as keyof typeof HOLDS_PEOPLE] !== 'delete')) {
      const held = [...(HOLDS_PEOPLE[ref as 'stops'] as readonly string[])];
      for (const column of table(ref).columns.filter((one) => one.type === 'text' && one.rules?.['formula'] !== undefined)) expect(held.filter((one) => JSON.stringify(column.rules!['formula']).includes(`"${one}"`)), `${ref}.${column.ref}`).toEqual([]);
    }
  });
});

describe('who sees what', () => {
  it('gives a driver what the door needs, and no more', () => {
    const { limits } = role('driver');
    expect(personal('stops').filter((column) => limits!['stops']!.readable!.includes(column)).sort()).toEqual(['has_mail', 'line1', 'line2', 'name', 'note', 'phone', 'pin_note', 'place', 'postcode']);
    for (const column of ['email', 'address_key', 'source_table', 'source_row', 'receipt_id']) expect(limits!['stops']!.readable, column).not.toContain(column);
    expect(limits!['stops']!.writable).toEqual(['state', 'on_way_said_at', 'pin_wrong', 'pin_note']);
    // It may read what Adminium holds back of the settings, so the list is all that keeps the rest from it.
    expect(limits!['settings']!.readable).toEqual(['business_name', 'phone', 'proof_door', 'proof_left', 'amount_shown', 'tell_left', 'tell_next']);
    expect(limits!['late_acts']!.readable).not.toContain('words');
  });
  it('gives a driver only rows of their own round, wherever a row is somebody’s', () => {
    for (const ref of may('driver', 'read')) {
      const open = ['settings', 'fail_reasons', 'vehicles', 'vehicle_faults'];
      expect(role('driver').limits![ref]?.readable, ref).toBeDefined();
      if (open.includes(ref)) expect(personal(ref).filter((column) => role('driver').limits![ref]!.readable!.includes(column)), ref).toEqual([]);
      else expect(role('driver').limits![ref]?.rows, ref).toBeDefined();
    }
  });
  it('lets a driver take nothing out, delete nothing, and read neither the address book nor the other drivers', () => {
    for (const verb of ['delete', 'export', 'import']) expect(may('driver', verb), verb).toEqual([]);
    for (const ref of ['addresses', 'drivers', 'messages', 'depots', 'stop_receipts']) expect(may('driver', 'read'), ref).not.toContain(ref);
  });
  it('tells whoever is asked "where is it" the state and the window, and nothing of the person', () => {
    expect(role('reader').permissions.filter((one) => one.startsWith('table:'))).toEqual(['table:@stops:read']);
    expect(personal('stops').filter((column) => role('reader').limits!['stops']!.readable!.includes(column))).toEqual([]);
  });
  it('lets the office change nothing of a stop that its order says, nor what a removal leaves', () => {
    const { writable, creatable } = role('planner').limits!['stops']!;
    // The line of a list a stop was made from is written with it, and never after.
    expect(creatable).toEqual([...writable!, 'import_key']);
    const decided = (column: Column): boolean => column.ref === 'id' || ['stamp', 'formula', 'copy', 'rollup'].some((rule) => column.rules?.[rule] !== undefined);
    expect(table('stops').columns.filter((column) => !decided(column) && !writable!.includes(column.ref)).map((column) => column.ref).sort()).toEqual(['address_given', 'address_said', 'created_at', 'details_early', 'emptied', 'given_mark', 'import_key', 'receipt_id', 'settings_id', 'source_row', 'source_table', 'told_off', 'turn']);
  });
  it('gives an app no address, whatever it asks for', () => {
    const grants = tables.filter((one) => (one as { appGrants?: unknown }).appGrants !== undefined) as (Table & { appGrants: { actions: string[]; readable: string[] } })[];
    expect(grants.map((one) => [one.ref, one.appGrants.actions])).toEqual([['stops', ['read']]]);
    expect(grants[0]!.appGrants.readable.filter((column) => personal('stops').includes(column))).toEqual([]);
  });
  it('shows nothing of a person on the page behind the link but the place it was left at', () => {
    for (const page of manifest.statusPages) expect(page.show.map((one) => one.column).filter((column) => personal(page.table).includes(column))).toEqual(['left_note']);
    // The number is the one the mails print: the shop's, never the customer's.
    expect(table('stops').columns.find((column) => column.ref === 'call_us')!.rules!['copy']).toMatchObject({ via: 'settings_id', from: 'phone', follow: true });
  });
  it('tells an order nothing of a person', () => {
    for (const ledger of manifest.addOn.ledgers) for (const action of Object.values(ledger.actions) as { tells?: { table: string; columns: string[] } }[]) for (const column of action.tells?.columns ?? []) expect(personal(action.tells!.table)).not.toContain(column);
  });
});

describe('who moves a stop', () => {
  it('to delivered or not delivered: only a row that says so', () => {
    for (const [from, moves] of Object.entries(table('stops').states!.moves)) {
      for (const move of moves) {
        if (typeof move === 'string') throw new Error(`${from} to ${move} says nobody`);
        if (move.to === 'delivered') expect(move.requires?.children, from).toEqual({ handovers: 1 });
        if (move.to === 'failed') expect(move.requires?.children, from).toEqual({ tries: 1 });
        if (['withdrawn', 'in_doubt'].includes(move.to)) expect(move.planned, from).toBe(true);
        if (['waiting', 'planned', 'cancelled', 'delivered', 'failed'].includes(move.to)) expect(move.roles, `${from} to ${move.to}`).toEqual(['planner']);
      }
    }
  });
});
