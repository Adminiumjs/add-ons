/**
 * The manifest, checked the way Adminium checks it, and the promises it makes
 * that no validator can see: lines are written by the ledger alone, every
 * role opens the pages it is given, an app's roles reach only what the add-on
 * lets them, and the statement prints through the Invoices add-on's
 * self-billed document.
 */
import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import { describe as outlineOf } from '../../invoices/src/kinds.ts';
import manifest from '../manifest.json' with { type: 'json' };
import { OUTPUT } from '../vite.config.ts';

type Json = Record<string, unknown>;
const tables = manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string; rules?: Json }[]; appGrants?: Json; postings?: Json[] }[];
const table = (ref: string) => tables.find((one) => one.ref === ref)!;
const ledger = manifest.addOn.ledgers[0]!;

describe('the manifest', () => {
  it('validates', () => {
    const result = validateManifest(manifest);
    expect(result.ok ? [] : result.issues.map((issue) => `${issue.path}: ${issue.message}`)).toEqual([]);
  });

  it('names the one file it builds, and fills no slot', () => {
    expect(manifest.addOn.provides).toEqual([{ contract: 'posting-rows', version: 1, server: OUTPUT.server }]);
    expect((manifest.addOn as Json)['slots']).toBeUndefined();
    expect((manifest.addOn as Json)['pages']).toBeUndefined();
  });

  it('never sends money: no connection, no secret, no network', () => {
    expect(manifest.addOn.connect).toEqual({ kind: 'none' });
    expect(manifest.capabilities).toEqual([]);
    // The points to check name the repository that takes suggestions: a link to read, no address anything is sent to.
    const { points: _points, ...rest } = manifest;
    expect(JSON.stringify(rest)).not.toMatch(/egress|https?:\/\/(?!adminium\.dev)/);
  });
});

describe('the ledger', () => {
  it('writes lines alone, adding them and filing them on a statement, never changing what they say', () => {
    expect(Object.keys(ledger.writes)).toEqual(['lines']);
    expect(ledger.writes.lines.update).toEqual({ by: ['id'], set: ['statement_id', 'filed'] });
    expect(ledger.writes.lines.insert).not.toContain('statement_id');
  });

  it('lets no role make, change or remove a line by hand', () => {
    for (const role of manifest.roles) {
      expect(role.permissions.filter((grant) => /^table:@(lines|postings):(create|update|delete)$/.test(grant)), role.key).toEqual([]);
    }
  });

  it('posts a statement, a payout and a correction from their own rows, once each', () => {
    const posted = Object.fromEntries(tables.filter((one) => one.postings !== undefined).map((one) => [one.ref, one.postings!.map((posting) => (posting['into'] as Json)['action'])]));
    expect(posted).toEqual({ statements: ['statement', 'undo-double'], payouts: ['payout'], corrections: ['correction'] });
  });

  it('keeps a line’s reference unique, so a posting can never write it twice', () => {
    expect(table('lines').columns.find((column) => column.ref === 'ref')).toMatchObject({ unique: true });
  });

  it('caps what is paid on a statement at what it comes to', () => {
    expect(table('statements').columns.find((column) => column.ref === 'paid')!.rules).toEqual({ rollup: { from: 'payouts', via: 'statement_id', sum: 'amount', balance: { column: 'unpaid', of: 'total' }, cap: true } });
  });
});

describe('who reaches what', () => {
  it('gives finance every page, and every table it writes', () => {
    const finance = manifest.roles.find((role) => role.key === 'finance')!;
    for (const page of manifest.pages) expect(finance.permissions, page.ref).toContain(`page:@${page.ref}:view`);
    for (const grant of ['payees:create', 'payees:update', 'rules:create', 'statements:create', 'payouts:create', 'corrections:create']) expect(finance.permissions).toContain(`table:@${grant}`);
  });

  it('gives the viewer every page and reads only', () => {
    const viewer = manifest.roles.find((role) => role.key === 'viewer')!;
    for (const page of manifest.pages) expect(viewer.permissions).toContain(`page:@${page.ref}:view`);
    expect(viewer.permissions.filter((grant) => grant.startsWith('table:') && !grant.endsWith(':read'))).toEqual([]);
  });

  it('lets an app’s role read every table but the receipts, and change only a payee’s own contact and tax details', () => {
    for (const one of tables) {
      if (one.ref === 'postings') expect(one.appGrants).toBeUndefined();
      else expect(one.appGrants, one.ref).toBeDefined();
    }
    expect(table('payees').appGrants).toEqual({ actions: ['read', 'update'], writable: ['email', 'address', 'tax_country', 'tax_number', 'iban'] });
    for (const ref of ['lines', 'statements', 'payouts', 'corrections', 'rules', 'settings']) expect(table(ref).appGrants).toEqual({ actions: ['read'] });
  });
});

describe('the statement prints as a self-billed document', () => {
  const doc = manifest.documents[0]!;
  it('through the Invoices add-on, on the statements table', () => {
    expect([doc.kind, doc.addOn, doc.table]).toEqual(['credit-note', 'invoices', 'statements']);
  });

  it('maps only slots the credit note describes', () => {
    const slots = outlineOf('credit-note').slots;
    for (const [slot, mapping] of Object.entries(doc.mapping)) {
      const described = slots.find((entry) => entry.id === slot);
      expect(described, slot).toBeDefined();
      const collection = (mapping as { collection?: { columns: Record<string, string> } }).collection;
      if (collection !== undefined) for (const id of Object.keys(collection.columns)) expect(described!.columns?.map((entry) => entry.id), `${slot}.${id}`).toContain(id);
    }
  });
});
