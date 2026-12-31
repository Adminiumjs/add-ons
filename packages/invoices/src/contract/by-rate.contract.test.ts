// SPDX-License-Identifier: MIT
/**
 * AN APP THAT MOVES TO `invoice@4`, inside a real Adminium: what it issued on
 * `invoice@3` keeps every figure, its printed page and its place in the books;
 * what it issues from then on has its tax worked out once for each rate, a
 * price of four places, and credit notes whose paper and books say the same
 * tax. Then, in a business that sends e-invoices, both have one original.
 */
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { ENGINES, ok, openWorld, REPO, until, type Row, type World } from '../../../offers/src/contract/harness.ts';
import { packAddOn } from '../../../offers/src/contract/pack.ts';
import { SELLER } from '../testing/einvoice-samples.ts';
import { bookKeeper, office, type Entry } from './office.ts';

const OWN = fileURLToPath(new URL('../..', import.meta.url));
const BILLS = 'desk_invoices';
const LINES = 'desk_invoice_lines';
const CREDITS = 'desk_credit_notes';
const noon = (day: number): number => Date.UTC(2026, 10, day, 11);
const cents = (value: unknown): number => Math.round(Number(value ?? 0) * 100);
const euros = (amount: number): string => `€${(amount / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}`;
const isNothing = (value: unknown): boolean => value === null || value === undefined;

interface Made { id: string; number: string | null; original?: { format?: string } | null }

describe.skipIf(REPO === '').each(ENGINES)('an app that moves from invoice@3 to invoice@4, on %s', (engine) => {
  let w: World;
  let client: Row;
  let [before, note]: Row[] = [];
  const pages: string[] = [];

  const bill = async (lines: Row[], more: Row = {}): Promise<Row> => {
    const draft = await w.make(BILLS, { client_id: client['id'] }, { invoice_lines: lines.map((line, position) => ({ position, description: `Work ${String(position + 1)}`, qty: 1, ...line })) });
    return w.set(BILLS, draft['id'], { ...more, status: 'sent' });
  };
  const pays = (invoice: Row, amount: unknown, day: number): Promise<Row> => w.make('desk_payments', { document_id: invoice['id'], amount, method: 'cash', paid_on: `2026-11-${String(day).padStart(2, '0')}` });
  const draw = async (kind: string, ref: string, row: Row): Promise<Made & { page: string }> => {
    const { document, printUrl } = ok(await w.root.send<{ document: Made; printUrl: string }>('POST', '/api/v1/apps/desk/documents/render', { kind, ref, pk: { id: Number(row['id']) }, locale: 'en-US' }));
    return { ...document, page: (await w.root.text(printUrl)).replace(/<style[^]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/[\u2066-\u2069]/g, '').replace(/\s+/g, ' ') };
  };
  const THREE = Array.from({ length: 3 }, () => ({ rate: '33.33', tax_rate: '19' }));

  beforeAll(async () => {
    w = await openWorld({ engine, file: 17, now: noon(3), app: office(3), addOn: packAddOn(OWN) });
    ok(await w.root.send('PUT', '/api/v1/add-ons/invoices/settings', { values: { business_name: 'Harbour Office' } }));
    client = await w.make('desk_clients', { company: 'Nordlicht GmbH', email: 'ann@example.com' });
    before = await bill(THREE);
    await pays(before, '50.00', 3);
    note = await w.make(CREDITS, { document_id: before['id'], amount: '10.00', reason: 'One hour less' });
    pages.push((await draw('invoice', 'invoices', before)).page);
  });
  afterAll(async () => {
    await w?.close();
  });

  it('keeps every figure and every page of what was issued before', async () => {
    const tables = [BILLS, LINES, 'desk_payments', CREDITS];
    const old = new Map<string, Row[]>();
    for (const table of tables) old.set(table, await w.rows(table));
    await w.clock(noon(5));
    await w.updateApp(office(4, '0.2.0'));
    for (const table of tables) {
      const now = await w.rows(table);
      expect(now.length).toBe(old.get(table)!.length);
      now.forEach((row, at) => {
        const was = old.get(table)![at]!;
        for (const [column, value] of Object.entries(was)) {
          // The price has room for four places now, and is the same price.
          if (table === LINES && column === 'rate') expect(Number(row[column])).toBe(Number(value));
          else expect(row[column], `${table}.${column}`).toEqual(value);
        }
        // Nothing is said of it that nobody said when it was issued. What its lines come to by rate is worked out, and not used.
        for (const [column, value] of Object.entries(row)) if (!(column in was) && column !== 'rates_tax' && column !== 'client_id') expect(isNothing(value), `${table}.${column}: ${String(value)}`).toBe(true);
      });
    }
    before = await w.row(BILLS, before!['id']);
    expect([cents(before['tax']), cents(before['total'])]).toEqual([1899, 11_898]);
    const again = await draw('invoice', 'invoices', before);
    // Only the day it is drawn on, at its foot, is another.
    const undated = (page: string): string => page.replace(/Harbour Office · \w+ \d+, 2026 $/, '');
    expect(undated(again.page)).toBe(undated(pages[0]!));
    expect(again.page).toContain('Nordlicht GmbH');
    const old_note = await draw('credit-note', 'credit_notes', note!);
    for (const word of [String(note!['number']), String(before['number']), 'Nordlicht GmbH', '€10.00']) expect(old_note.page).toContain(word);
  });

  it('prints what it issues now by rate, and books it and its credit notes to the same cent', async () => {
    await w.clock(noon(9));
    const three = await bill(THREE);
    expect([three['tax_by'], cents(three['tax']), cents(three['total'])]).toEqual(['rate', 1900, 11_899]);
    // 1,000 litres at 1.5290, books at 7 %, and a course without tax.
    const mixed = await bill([
      { rate: '1.5290', qty: 1000, unit: 'l', tax_rate: '19' },
      { rate: '3.50', tax_rate: '7' }, { rate: '3.50', tax_rate: '7' }, { rate: '3.50', tax_rate: '7' },
      { rate: '40.00', tax_rate: '19', exempt_reason: 'Exempt under § 4 No. 21 UStG' },
    ]);
    expect([cents(mixed['subtotal']), cents(mixed['tax']), cents(mixed['total'])]).toEqual([157_950, 29_051 + 74, 187_075]);
    const sheet = await draw('invoice', 'invoices', mixed);
    for (const word of ['€1.529', '19% on €1,529.00', '€290.51', '7% on €10.50', '€0.74']) expect(sheet.page).toContain(word);
    await pays(mixed, mixed['total'], 9);
    const notes = [
      await w.make(CREDITS, { document_id: mixed['id'], amount: '333.33', reason: 'A part came back' }),
      await w.make(CREDITS, { document_id: mixed['id'], amount: '7.49', tax_rate: '7', reason: 'Two books' }),
      await w.make(CREDITS, { document_id: mixed['id'], amount: '500.00', reason: 'Another part' }),
    ];
    const papers = [];
    for (const one of notes) papers.push((await draw('credit-note', 'credit_notes', one)).page);

    const { entries, sales, by, at } = await bookKeeper(w);
    let went: Entry[] = [];
    // Three invoices, two payments, four credit notes.
    const whole = (): boolean => went.length === 9 && went.every((one) => one.state === 'sent');
    for (let i = 0; i < 12 && !whole(); i += 1) {
      await w.clock(Date.UTC(2026, 11, 1, 9 + i, 9, 50));
      await until(async () => {
        went = await entries();
        return whole() ? true : undefined;
      }, 'the books', 45_000).catch(() => undefined);
    }
    expect(went.filter((one) => one.state !== 'sent').map((one) => [one.kind, one.number, one.state, one.code, one.say])).toEqual([]);
    expect(went.length).toBe(9);
    const entryOf = (number: unknown): Entry => went.find((one) => one.number === String(number) && ['invoice', 'credit'].includes(one.kind))!;
    expect(await sales(entryOf(before!['number']))).toEqual({ 'sales.1900': [9999, 1899] });
    expect(await sales(entryOf(three['number']))).toEqual({ 'sales.1900': [9999, 1900] });
    expect(await sales(entryOf(mixed['number']))).toEqual({ 'sales.1900': [152_900, 29_051], 'sales.700': [1050, 74], exempt: [4000, 0] });

    // Each credit note: the paper says what the books say.
    for (const [n, one] of notes.entries()) {
      const booked = await sales(entryOf(one['number']));
      expect(Object.values(booked).reduce((sum, [net, tax]) => sum + net + tax, 0)).toBe(cents(one['amount']));
      for (const [line, [net, tax]] of Object.entries(booked)) {
        if (line.startsWith('sales.')) expect(papers[n], `${String(one['number'])} ${line}`).toContain(`${String(Number(line.slice(6)) / 100)}% on ${euros(net)} ${euros(tax)}`);
        else expect(papers[n], `${String(one['number'])} ${line}`).toContain(euros(net));
      }
    }
    expect(await sales(entryOf(notes[1]!['number']))).toEqual({ 'sales.700': [700, 49] });
    const month = await by<{ equal: boolean }>('GET', `${at}/proof?from=2026-11-01&to=2026-11-30`);
    expect(month.equal).toBe(true);
  }, 1_200_000);

  it('gives the invoice and the credit note one original each, both e-invoices, once the business sends them', async () => {
    const { payment_instructions, ...seller } = SELLER;
    ok(await w.root.send('PUT', '/api/v1/add-ons/invoices/settings', { values: { ...seller, payment_instructions, einvoices_from: '2026-12-01' } }));
    const buyer = { buyer_street: 'Mühlenweg 3', buyer_postcode: '50667', buyer_city: 'Köln', buyer_country: 'de', buyer_reference: 'K-77', service_from: '2026-11-01', service_to: '2026-11-30' };
    const sent = await bill([{ rate: '100.00', tax_rate: '19' }, { rate: '100.00', tax_rate: '7' }], buyer);
    // Whom it is for is locked with the rest, and the country is a code.
    expect(sent['buyer_country']).toBe('DE');
    expect((await w.change(BILLS, sent['id'], { buyer_city: 'Bonn' })).status).toBe(409);
    const invoice = await draw('invoice', 'invoices', sent);
    expect(invoice.original).toMatchObject({ format: 'zugferd' });
    await pays(sent, '226.00', 30);
    const credit = await w.make(CREDITS, { document_id: sent['id'], amount: '35.70', tax_rate: '19', reason: 'Less work' });
    const paper = await draw('credit-note', 'credit_notes', credit);
    expect(paper.original).toMatchObject({ format: 'zugferd' });
    expect(paper.number).toBe(credit['number']);
    for (const word of ['19% on €30.00 €5.70', String(sent['number']), 'Nordlicht GmbH']) expect(paper.page).toContain(word);
    // One original: whoever asks later gets that very file.
    await w.make(CREDITS, { document_id: sent['id'], amount: '10.00', reason: 'A little more' });
    const again = await draw('credit-note', 'credit_notes', credit);
    expect([again.id, again.page]).toEqual([paper.id, paper.page]);
  });

  it('gives no number to an invoice that could not become one, and says what is missing', async () => {
    const buyer = { buyer_street: 'Mühlenweg 3', buyer_city: 'Köln', buyer_country: 'DE', service_from: '2026-11-01', service_to: '2026-11-30' };
    const draft = await w.make(BILLS, { client_id: client['id'], ...buyer, buyer_tax_id: 'DE12345678' }, { invoice_lines: [{ position: 0, description: 'Work → Köln ✓', qty: 1, rate: '400.00', tax_rate: '19' }] });
    const last = Math.max(...(await w.rows(BILLS)).map((row) => Number(row['number_seq'] ?? 0)));
    const refused = await w.change(BILLS, draft['id'], { status: 'sent' });
    expect(refused.status).toBe(422);
    const said = JSON.stringify(refused);
    for (const word of ['DOCUMENT_HELD_BACK', 'customer-postcode', 'customer-vat-form']) expect(said).toContain(word);
    expect(said).not.toContain('issued-wrong');
    expect(await w.row(BILLS, draft['id'])).toMatchObject({ status: 'draft', number: null });
    const sent = await w.set(BILLS, draft['id'], { buyer_postcode: '50667', buyer_tax_id: 'DE123456788', status: 'sent' });
    expect(Number(sent['number_seq'])).toBe(last + 1);
    const invoice = await draw('invoice', 'invoices', sent);
    expect(invoice.original).toMatchObject({ format: 'zugferd' });
    expect(invoice.page).toContain('VAT ID DE123456788');
    // No letter of a reason, which nobody can change afterwards, keeps the credit note from being made.
    await pays(sent, sent['total'], 30);
    const credit = await w.make(CREDITS, { document_id: sent['id'], amount: '11.90', reason: '✓ ж → 退款 🦁' });
    const paper = await draw('credit-note', 'credit_notes', credit);
    expect(paper.original).toMatchObject({ format: 'zugferd' });
    expect(paper.page).toContain('✓ ж → 退款 🦁');
  });
});
