// SPDX-License-Identifier: MIT
/**
 * A MONTH OF INVOICES AGAINST THE BOOKS, inside a real Adminium: an app built
 * on the invoice shapes, its invoices, part payments, money given back and
 * credit notes from before this version, the add-on's own update in place,
 * then the practice books Adminium keeps for tests. Every figure is compared
 * to the cent, and nothing of what was there has changed by the update.
 *
 * `INVOICES_BEFORE` is a build of the release an update starts from; without
 * it the month is kept from the start on this version.
 */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, until, type Row, type World } from '../../../offers/src/contract/harness.ts';
import { pack, packAddOn, type Bundle } from '../../../offers/src/contract/pack.ts';
import { sampleApp } from '../testing/desk-app.ts';

const OWN = fileURLToPath(new URL('../..', import.meta.url));
const BEFORE = process.env['INVOICES_BEFORE'] ?? '';

/** The small app of the shape tests, as an operator uploads it: a page to manage its clients, and who an invoice is for. */
function office(version: number): Bundle {
  const app = sampleApp(version);
  const documents = app['documents'] as unknown[];
  return pack('desk', '0.1.0', {
    'package.json': JSON.stringify({ name: '@adminiumjs/app-desk', version: '0.1.0' }),
    'staff/index.html': '<!doctype html><html><body></body></html>',
    'manifest.json': JSON.stringify({
      ...app,
      addOns: { requires: [{ key: 'invoices', range: '>=1.0.0', reason: { 'en-US': 'Draws the invoices.' } }] },
      documents: [...documents, { kind: 'invoice', addOn: 'invoices', table: 'invoices', name: { 'en-US': 'Invoice' }, mapping: { customerName: { via: 'client_id', column: 'company' } } }],
    }),
  });
}

const cents = (value: unknown): number => Math.round(Number(value ?? 0) * 100);
const added = (rows: readonly Row[], column: string): number => rows.reduce((sum, row) => sum + cents(row[column]), 0);
const noon = (day: number): number => Date.UTC(2026, 10, day, 11);

interface Entry { kind: string; number: string; day: string; total: number; tax: number | null; state: string; code: string | null; say: string | null }
interface Proof { equal: boolean; say: string; undated: { count: number }; apps: { app: string; of: string; orders: number; equal: boolean; differ: unknown[]; waiting: unknown[]; open: unknown[] }[] }

describe.skipIf(REPO === '').each(ENGINES.flatMap((engine) => ([3, 2, 1] as const).map((version) => ({ engine, version }))))('a month of invoice@$version against the books, on $engine', ({ engine, version }) => {
  let w: World;
  let client: Row;
  const own = packAddOn(OWN);
  const kept: { rows: Record<string, Row[]>; files: Map<string, string> } = { rows: {}, files: new Map() };
  const BILLS = 'desk_invoices';
  const PAYMENTS = 'desk_payments';
  const CREDITS = 'desk_credit_notes';

  /** One sent invoice, and in the newest shape a rate for each line. */
  const bill = async (lines: [qty: number, rate: string, tax: string][]): Promise<Row> => {
    const draft = await w.make(BILLS, { client_id: client['id'], ...(version < 3 ? { tax_rate: lines[0]![2] } : {}) }, { invoice_lines: lines.map(([qty, rate, tax_rate], i) => ({ position: i, description: `Work ${String(i + 1)}`, qty, rate, ...(version < 3 ? {} : { tax_rate }) })) });
    return w.set(BILLS, draft['id'], { status: 'sent' });
  };
  const pays = (invoice: Row, amount: string, day: number, method: string): Promise<Row> => w.make(PAYMENTS, { document_id: invoice['id'], amount, method, paid_on: `2026-11-${String(day).padStart(2, '0')}` });
  const drawn = async (invoice: Row): Promise<{ id: string; reused: boolean; hash: string }> => {
    const made = ok(await w.root.send<{ id: string; reused: boolean; contentUrl: string; printUrl: string }>('POST', '/api/v1/apps/desk/documents/render', { kind: 'invoice', ref: 'invoices', pk: { id: Number(invoice['id']) }, locale: 'en-US' }));
    const hash = createHash('sha256');
    for (const url of [made.contentUrl, made.printUrl]) hash.update(await w.root.text(url));
    return { id: made.id, reused: made.reused, hash: hash.digest('hex') };
  };
  const everything = async (): Promise<Record<string, Row[]>> => {
    const all: Record<string, Row[]> = {};
    for (const name of w.tables().filter((one) => one.startsWith('desk_') && one !== 'desk_messages')) all[name] = await w.rows(name);
    return all;
  };
  /** The invoices as they were drawn: one untouched, one paid in part, one paid and given back in part. */
  let sheets: Row[] = [];

  beforeAll(async () => {
    w = await openWorld({ engine, file: 12 + version, now: noon(3), app: office(version), addOn: BEFORE === '' ? own : packAddOn(BEFORE, '1.0.1') });
    ok(await w.root.send('PUT', '/api/v1/add-ons/invoices/settings', { values: { business_name: 'Harbour Office' } }));
    client = await w.make('desk_clients', { company: 'Nordlicht GmbH', email: 'ann@example.com' });
    const open = await bill([[3, '33.33', '19'], [1, '0.05', '19']]);
    const part = await bill([[1, '119.99', '19'], [2, '10.01', '7']]);
    await pays(part, '50.00', 3, 'bank-transfer');
    await w.clock(noon(9));
    await pays(part, '20.10', 9, 'cash');
    const wrong = await pays(part, '1.00', 9, 'cash');
    await w.set(PAYMENTS, wrong['id'], { voided: true, void_reason: 'Typed twice' });
    const paid = await bill([[1, '84.03', '19']]);
    const whole = await pays(paid, String(paid['total']), 9, 'card');
    if (version > 1) await w.set(PAYMENTS, whole['id'], { refunded_amount: '15.55' });
    if (version > 2) {
      await w.make(CREDITS, { document_id: paid['id'], amount: '15.55', reason: 'One hour less' });
      await w.make(CREDITS, { document_id: part['id'], amount: '33.34', reason: 'A part came back' });
    }
    const taken = await bill([[1, '12.00', '19']]);
    await w.set(BILLS, taken['id'], { status: 'void', void_reason: 'Wrong client' });
    // A draft is nobody's invoice yet.
    await w.make(BILLS, { client_id: client['id'] }, { invoice_lines: [{ description: 'Later', qty: 1, rate: '999.00' }] });
    sheets = [open, part, paid];
    for (const invoice of sheets) {
      const sheet = await drawn(invoice);
      kept.files.set(String(invoice['id']), `${sheet.id} ${sheet.hash}`);
    }
    await w.clock(noon(20));
    kept.rows = await everything();
    if (BEFORE !== '') await w.update(own);
  });
  afterAll(async () => {
    await w?.close();
  });

  it('keeps every row, and every printed invoice to the byte', async () => {
    expect(await everything()).toEqual(kept.rows);
    for (const invoice of sheets) {
      const again = await drawn(invoice);
      expect(`${again.id} ${again.hash}`).toBe(kept.files.get(String(invoice['id'])));
      expect(again.reused).toBe(true);
    }
  });

  it('goes to the books whole: invoices, part payments, money given back and credit notes, equal to the cent', async () => {
    // The month goes on after the update.
    await w.clock(noon(24));
    const later = await bill([[7, '14.29', '19']]);
    await pays(later, '0.01', 24, 'cash');
    const { apps } = ok(await w.root.send<{ apps: { key: string; installId?: string; id?: string }[] }>('GET', '/api/v1/apps'));
    const app = apps.find((one) => one.key === 'desk')!;
    const by = async <T = Row>(method: string, path: string, body?: unknown): Promise<T> => ok(await w.root.send<T>(method, `/api/v1/books${path}`, body));
    const { accountId } = await by<{ accountId: string }>('POST', '/demo', { install: app.installId ?? app.id, company: 'acme', name: 'Acme Ltd' });
    const { id } = await by<{ id: string }>('POST', '/company', { accountId, company: 'acme', name: 'Acme Ltd', startDay: '2026-11-01' });
    const at = `/company/${id}`;
    // Every kind of sale to one account, each with the code of its own rate, as the practice books name them.
    const { lines } = await by<{ lines: { line: string; group: string; taxed: boolean; rateBp: number | null }[] }>('GET', `${at}/lines`);
    await by('PUT', `${at}/lines`, { lines: lines.map((one) => ({ line: one.line, account: one.group === 'money' ? 'acc-cash' : 'acc-sales', taxCode: one.taxed ? `tax-${String((one.rateBp ?? 0) / 100)}` : null })) });
    const state = await by<{ company: { rules: { rule: string }[]; questions: { question: string; about: string | null; options: string[] }[] } }>('GET', '');
    expect(state.company.rules.map((one) => one.rule)).toContain('invoices');
    for (const { rule } of state.company.rules) await by('PUT', `${at}/switches/${rule}`, { gear: 'self' });

    const entries = async (): Promise<Entry[]> => {
      const all: Entry[] = [];
      for (const list of ['waiting', 'needs-you', 'on-its-way', 'sent', 'left-out']) all.push(...(await by<{ entries: Entry[] }>('GET', `${at}/entries?list=${list}&limit=100`)).entries);
      return all;
    };
    const bills = (await w.rows(BILLS)).filter((row) => row['status'] === 'sent');
    const payments = (await w.rows(PAYMENTS)).filter((row) => row['voided'] !== true && row['voided'] !== 1);
    const credits = version > 2 ? await w.rows(CREDITS) : [];
    const expected = bills.length + payments.length + credits.length + payments.filter((row) => cents(row['refunded_amount']) > 0).length;
    // Adminium looks every ten minutes: each time the clock is put just before one, as if a working day went by.
    let went: Entry[] = [];
    const whole = (): boolean => went.length === expected && went.every((one) => one.state === 'sent');
    for (let i = 0; i < 12 && !whole(); i += 1) {
      await w.clock(Date.UTC(2026, 11, 1, 9 + i, 9, 50));
      await until(async () => {
        went = await entries();
        return whole() ? true : undefined;
      }, 'the books', 45_000).catch(() => undefined);
    }
    expect(went.filter((one) => one.state !== 'sent').map((one) => [one.kind, one.number, one.state, one.code, one.say])).toEqual([]);
    const sum = (kind: string, column: 'total' | 'tax' = 'total'): number => went.filter((one) => one.kind === kind).reduce((all, one) => all + Math.abs(one[column] ?? 0), 0);
    expect({ invoices: sum('invoice'), tax: sum('invoice', 'tax'), paid: sum('payment'), back: sum('refund'), credited: sum('credit') }).toEqual({
      invoices: added(bills, 'total'),
      tax: added(bills, 'tax'),
      paid: added(payments, 'amount'),
      back: added(payments, 'refunded_amount'),
      credited: added(credits, 'amount'),
    });
    const counted = (kind: string): number => went.filter((one) => one.kind === kind).length;
    expect({ invoices: counted('invoice'), payments: counted('payment'), back: counted('refund'), credits: counted('credit') }).toEqual({ invoices: 4, payments: 4, back: version > 1 ? 1 : 0, credits: version > 2 ? 2 : 0 });
    expect(went.filter((one) => one.kind === 'invoice').map((one) => one.number).sort()).toEqual(bills.map((row) => String(row['number'])).sort());
    const month = await by<Proof>('GET', `${at}/proof?from=2026-11-01&to=2026-11-30`);
    expect(month.apps.map((one) => [one.of, one.equal, one.differ, one.waiting])).toEqual(month.apps.map((one) => [one.of, true, [], []]));
    expect([month.equal, month.undated.count, month.apps.some((one) => one.of === 'invoices' && one.orders > 0)]).toEqual([true, 0, true]);
    // The books never wrote into the app.
    for (const invoice of sheets) expect((await drawn(invoice)).reused).toBe(true);
  }, 1_200_000);
});
