/**
 * WHAT IS SOLD WITHOUT TAX, from an empty start to what stands in QuickBooks: a
 * shop in New York City with taxed and untaxed sales, one in a state without
 * sales tax, and a British business that is not registered for VAT. In a real
 * Adminium, with the stand-in in place of Intuit; the sums by hand.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { biller, ENGINES, invoices, ok, openWorld, sell, stateOf, till, type Engine, type World } from '@adminium/add-on-books-console/contract';
import { text, visit } from '@adminium/add-on-books-console/contract/visit';
import type { BooksLine, BooksLists, Entry } from '@adminium/add-on-books-console/parts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { QUICKBOOKS } from '../service.ts';
import { AMERICAN, BRITISH, NEW_YORK, type FakeCompany } from '../testing/fake-quickbooks.ts';
import { built } from './shops.ts';
import { signIn } from './sign-in.tsx';

const LONG = { timeout: 30_000 };
const PAIR = { id: 'INVENTEDID0123456789', secret: 'invented-secret-value-7f3a9' };
const HOME = 'https://books.corner-cafe.test';

interface Place {
  company: FakeCompany;
  name: string;
  taxes: boolean;
  /** The one code for what is sold without tax, and what the page calls it. */
  none: readonly [id: string, called: string];
  /** The code of the city's own tax. */
  city?: string;
}
const PLACES: readonly (readonly [string, Place])[] = [
  ['a shop in New York City', { company: NEW_YORK, name: 'new-york', taxes: true, none: ['NON', 'No sales tax'], city: '7' }],
  ['a shop in a state without sales tax', { company: AMERICAN, name: 'american', taxes: false, none: ['NON', 'No sales tax'] }],
  ['a British business without VAT', { company: BRITISH, name: 'british', taxes: false, none: ['No tax', 'No tax'] }],
];

describe.each(PLACES.flatMap(([what, place]) => ENGINES.map((engine): [string, Engine, Place] => [what, engine, place])))('%s on %s', (_what, engine, place) => {
  const { company, none, city } = place;
  let world: World;
  let bill: number;
  const folder = mkdtempSync(join(tmpdir(), 'books-quickbooks-'));
  type There = Record<'Invoice' | 'SalesReceipt' | 'CreditMemo', Record<string, unknown>[]>;
  const there = (): There => JSON.parse(readFileSync(join(folder, 'books.json'), 'utf8')) as There;
  const at = async (path: string): Promise<string> => `/api/v1/books/company/${(await stateOf(world.owner)).company!.id}/${path}`;
  const linesOf = async (): Promise<BooksLine[]> => ok(await world.owner.send<{ lines: BooksLine[] }>('GET', await at('lines'))).lines;
  const listed = async (list: string): Promise<Entry[]> => ok(await world.owner.send<{ entries: Entry[] }>('GET', await at(`entries?list=${list}`))).entries;
  /** Looks after the books, as an owner does who answers what they ask, until it is so. */
  const until = async (settled: () => Promise<boolean>, what: string): Promise<void> => {
    for (let tries = 0; tries < 40; tries += 1) {
      if (await settled()) return;
      const { questions, rules } = (await stateOf(world.owner)).company!;
      // The till sells at one rate each time. A rate it did not have before makes the question come again.
      for (const one of questions) if (one.question.startsWith('one-rate:')) ok(await world.owner.send('PUT', await at(`answers/${encodeURIComponent(one.question)}`), { answer: 'yes', about: one.about }));
      for (const one of rules) if (one.rule !== 'corrections') await world.owner.send('PUT', await at(`switches/${encodeURIComponent(one.rule)}`), { gear: 'self' });
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    throw new Error(`gave up waiting: ${what}: ${JSON.stringify([(await stateOf(world.owner)).company, await listed('needs-you')])}`);
  };
  const night = async (hour: string): Promise<void> => {
    vi.setSystemTime(Date.parse(`${hour}Z`));
    await world.clock(Date.parse(`${hour}Z`));
  };
  const sent = (count: number) => async (): Promise<boolean> => (await stateOf(world.owner)).company!.counts.sent === count;
  const wait = (code: string) => async (): Promise<boolean> => {
    const codes = (await listed('needs-you')).map((one) => one.code);
    return codes.length === 2 && codes.every((one) => one === code);
  };
  /** What each line sold for, and what it says of tax. */
  const sold = (row: Record<string, unknown>): unknown[] =>
    (row['Line'] as Record<string, unknown>[]).filter((one) => one['DetailType'] === 'SalesItemLineDetail' && Number(one['Amount']) > 0).map((one) => [one['Amount'], ((one['SalesItemLineDetail'] as Record<string, unknown>)['TaxCodeRef'] as { value: string } | undefined)?.value ?? null]).sort((a, b) => Number(a[0]) - Number(b[0]));
  const free = company.country === 'US' ? 'NON' : null;

  beforeAll(async () => {
    Object.assign(process.env, { STAND_IN_PAIR: `${PAIR.id}:${PAIR.secret}`, STAND_IN_BOOKS: join(folder, 'books.json'), STAND_IN_COMPANY: place.name, STAND_IN_TAXES: place.taxes ? 'on' : 'off' });
    const now = Date.parse('2027-06-01T06:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    world = await openWorld({ now, engine, first: [invoices()], apps: [till(), biller()], addOns: [built()], load: [join(import.meta.dirname, '../testing/stand-in.ts')] });
    ok(await world.owner.send('PATCH', `/api/v1/connections/${world.connection}`, { currency: company.home }));
    ok(await world.owner.send('PUT', '/api/v1/settings/email', { publicOrigin: HOME }));
  });
  afterAll(async () => {
    vi.useRealTimers();
    await world?.close();
    for (const one of ['STAND_IN_COMPANY', 'STAND_IN_TAXES']) delete process.env[one];
    rmSync(folder, { recursive: true, force: true });
  });

  it('is connected', async () => {
    visit(world.owner, QUICKBOOKS, 'start', 'guide');
    fireEvent.change(await screen.findByLabelText('Client ID', {}, LONG), { target: { value: PAIR.id } });
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: PAIR.secret } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByRole('button', { name: 'Sign in to QuickBooks Online' }, LONG);
    await signIn(world, company, PAIR.id, HOME);
  });
  it('has a choice for what is sold without tax, and the account is all a person chooses', async () => {
    await sell(world, 'till', 'T-1', '2027-06-01T09:00:00Z', city === undefined ? { net: '100.00', tax: '0.00', total: '100.00', rate: '0' } : { net: '100.00', tax: '8.88', total: '108.88', rate: '8.875' });
    await sell(world, 'till', 'T-2', '2027-06-01T11:00:00Z', { net: '50.00', tax: '0.00', total: '50.00', way: 'card', rate: '0' });
    const client = await world.make('practice_biller_clients', { company: 'Harbour Studio', address: '1 Quay Street' });
    bill = await world.make('practice_biller_bills', { number: 'CC-1041', status: 'draft', issued_on: '2027-06-01', due_on: '2027-06-15', currency: company.home, client_id: client, ...(city === undefined ? { net: '1000.00', tax: '0.00', total: '1000.00' } : { net: '1100.00', tax: '8.88', total: '1108.88' }) });
    if (city !== undefined) await world.make('practice_biller_bill_lines', { document_id: bill, net: '100.00', tax: '8.88', tax_rate: '8.875' });
    await world.make('practice_biller_bill_lines', { document_id: bill, net: '1000.00', tax: '0.00', tax_rate: '0' });
    await world.change('practice_biller_bills', bill, { status: 'sent' });
    await night('2027-06-02T03:50:00');
    await until(wait('no-match'), 'the day and the invoice, which nobody has matched');

    const { taxCodes } = ok(await world.owner.send<BooksLists>('GET', await at('lists')));
    expect(taxCodes.map((one) => [one.id, one.rateBp])).toEqual([[none[0], 0], ...(city === undefined ? [] : [[city, null]])]);
    const free = (await linesOf()).filter((one) => one.taxed && one.rateBp === 0);
    expect(free.map((one) => one.line)).toEqual(expect.arrayContaining(['practice-till:sales.0', 'practice-biller:sales.0']));
    visit(world.owner, QUICKBOOKS, 'matching');
    // The choices come after the lines: the accounts are asked for at QuickBooks.
    const names = (await screen.findAllByRole('combobox', { name: /^Account for Sales at 0%/ }, LONG)).map((field) => field.getAttribute('aria-label')!);
    expect(names).toHaveLength(2);
    expect(text()).not.toContain('Your books have no tax code');
    for (const name of names) {
      fireEvent.change(screen.getByRole('combobox', { name }), { target: { value: '79' } });
      await waitFor(() => expect(screen.getByRole<HTMLSelectElement>('combobox', { name: name.replace('Account', 'Tax code') }).value).toBe(none[0]), LONG);
      expect(screen.getByRole<HTMLSelectElement>('combobox', { name: name.replace('Account', 'Tax code') }).selectedOptions[0]!.text).toBe(none[1]);
    }
    const lines = (await linesOf()).filter((one) => !(one.taxed && one.rateBp === 0));
    ok(await world.owner.send('PUT', await at('lines'), { lines: lines.map((one) => ({ line: one.line, account: one.group === 'money' ? (one.line === 'card' ? '92' : '91') : one.group === 'debts' ? '94' : '79', taxCode: !one.taxed ? null : one.rateBp === null ? none[0] : city })) }));
  });
  if (city !== undefined)
    it('a choice from before, with the city’s tax on what has none, waits and says why', async () => {
      const lines = (await linesOf()).filter((one) => one.taxed && one.rateBp === 0);
      ok(await world.owner.send('PUT', await at('lines'), { lines: lines.map((one) => ({ line: one.line, account: '79', taxCode: city })) }));
      await until(wait('not-matched'), 'both wait');
      expect([there().Invoice, there().SalesReceipt]).toEqual([[], []]);
      const waits = await listed('needs-you');
      expect(waits.map((one) => [one.code, one.part, one.ref])).toEqual([['not-matched', 'tax', city], ['not-matched', 'tax', city]]);
      visit(world.owner, QUICKBOOKS, 'documents', 'entry', waits.find((one) => one.kind === 'invoice')!.id);
      await waitFor(() => expect(text()).toContain('CC-1041 has sales without tax, and under Matching they were given “New York City”, which is a tax.'), LONG);
      visit(world.owner, QUICKBOOKS, 'matching');
      await waitFor(() => expect(text()).toMatch(/\d+ of \d+ matched/), LONG);
      ok(await world.owner.send('PUT', await at('lines'), { lines: lines.map((one) => ({ line: one.line, account: '79', taxCode: none[0] })) }));
    });
  it('the day and the invoice go, each line with or without tax', async () => {
    await until(sent(2), 'the day and its invoice');
    const { Invoice, SalesReceipt } = there();
    expect([Invoice, SalesReceipt].map((all) => all.map((one) => one['TotalAmt']))).toEqual([[city === undefined ? 1000 : 1108.88], [0]]);
    expect(sold(Invoice[0]!)).toEqual(city === undefined ? [[1000, free]] : [[100, 'TAX'], [1000, 'NON']]);
    expect(sold(SalesReceipt[0]!)).toEqual(city === undefined ? [[150, free]] : [[50, 'NON'], [100, 'TAX']]);
    for (const one of [Invoice[0]!, SalesReceipt[0]!]) {
      expect(one['TxnTaxDetail']).toMatchObject(city === undefined ? { TotalTax: 0 } : { TotalTax: 8.88, TxnTaxCodeRef: { value: city } });
      expect(one['GlobalTaxCalculation']).toBe(company.country === 'US' ? undefined : 'NotApplicable');
    }
  });
  it('a credit note for all of it settles the invoice', async () => {
    await world.make('practice_biller_bill_credits', { document_id: bill, number: 'CN-7', issued_on: '2027-06-03', amount: city === undefined ? '1000.00' : '1108.88' });
    await night('2027-06-04T03:30:00');
    await until(sent(3), 'the credit note');
    expect(sold(there().CreditMemo[0]!)).toEqual(sold(there().Invoice[0]!));
    expect([there().Invoice, there().CreditMemo]).toMatchObject([[{ Balance: 0 }], [{ Balance: 0 }]]);
    expect((await stateOf(world.owner)).company).toMatchObject({ hold: null, counts: { 'needs-you': 0, waiting: 0 } });
  });
});
