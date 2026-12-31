// SPDX-License-Identifier: MIT
/**
 * A MONTH OF INVOICES AGAINST THE BOOKS, inside a real Adminium: an app built
 * on the invoice shapes, its invoices, part payments, money given back and
 * credit notes from before this version, the add-on's own update in place,
 * then the practice books Adminium keeps for tests. Every figure is compared
 * to the cent, and nothing of what was there has changed by the update.
 *
 * `INVOICES_BEFORE` is a build of the release an update starts from; without
 * it, and for the shape that came with this one, the month is kept from the
 * start on this version.
 */
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, until, type Row, type World } from '../../../offers/src/contract/harness.ts';
import { packAddOn } from '../../../offers/src/contract/pack.ts';
import { bookKeeper, office, type Entry } from './office.ts';

const OWN = fileURLToPath(new URL('../..', import.meta.url));
const BEFORE = process.env['INVOICES_BEFORE'] ?? '';

const cents = (value: unknown): number => Math.round(Number(value ?? 0) * 100);
const added = (rows: readonly Row[], column: string): number => rows.reduce((sum, row) => sum + cents(row[column]), 0);
const noon = (day: number): number => Date.UTC(2026, 10, day, 11);

interface Proof { equal: boolean; say: string; undated: { count: number }; apps: { app: string; of: string; orders: number; equal: boolean; differ: unknown[]; waiting: unknown[]; open: unknown[] }[] }

describe.skipIf(REPO === '').each(ENGINES.flatMap((engine) => ([4, 3, 2, 1] as const).map((version) => ({ engine, version }))))('a month of invoice@$version against the books, on $engine', ({ engine, version }) => {
  let w: World;
  let client: Row;
  const own = packAddOn(OWN);
  // A release from before invoice@4 has nothing to build on it.
  const updates = BEFORE !== '' && version < 4;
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
    w = await openWorld({ engine, file: 12 + version, now: noon(3), app: office(version), addOn: updates ? packAddOn(BEFORE, '1.0.1') : own });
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
    if (updates) await w.update(own);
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
    const { by, at, entries } = await bookKeeper(w);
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
