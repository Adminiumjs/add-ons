/**
 * TWO DAYS OF A CAFE THAT ALSO WRITES INVOICES, from the guide to what stands in
 * QuickBooks, in a real Adminium, with the stand-in in place of Intuit. The
 * sums were worked out by hand from the orders below.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { biller, ENGINES, invoices, nightOf, ok, openWorld, sell, stateOf, till, until, type Engine, type World } from '@adminium/add-on-books-console/contract';
import { text, visit } from '@adminium/add-on-books-console/contract/visit';
import type { BooksLine, BooksLists, Entry } from '@adminium/add-on-books-console/parts';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { QUICKBOOKS } from '../service.ts';
import { BRITISH, codeOf } from '../testing/fake-quickbooks.ts';
import { built } from './shops.ts';

const LONG = { timeout: 30_000 };
const PAIR = { id: 'INVENTEDID0123456789', secret: 'invented-secret-value-7f3a9' };
const HOME = 'https://books.corner-cafe.test';

describe.each(ENGINES)('sending to QuickBooks on %s', (engine: Engine) => {
  let world: World;
  const folder = mkdtempSync(join(tmpdir(), 'books-quickbooks-'));
  type There = Record<'Customer' | 'Item' | 'Invoice' | 'SalesReceipt' | 'CreditMemo' | 'Payment', Record<string, unknown>[]>;
  const there = (): There => JSON.parse(readFileSync(join(folder, 'books.json'), 'utf8')) as There;
  const company = async (): Promise<string> => (await stateOf(world.owner)).company!.id;
  const listed = async (list: string): Promise<Entry[]> => ok(await world.owner.send<{ entries: Entry[] }>('GET', `/api/v1/books/company/${await company()}/entries?list=${list}`)).entries;
  const night = async (at: string, sent: number, what: string): Promise<void> => {
    vi.setSystemTime(Date.parse(`${at}Z`));
    await nightOf(world, at, (counts) => counts.sent === sent, what);
  };
  /** Each line gets an account of its kind. A way of paying that is new asks for one again. */
  const match = async (): Promise<void> => {
    const id = await company();
    const { lines } = ok(await world.owner.send<{ lines: BooksLine[] }>('GET', `/api/v1/books/company/${id}/lines`));
    const { accounts, taxCodes } = ok(await world.owner.send<BooksLists>('GET', `/api/v1/books/company/${id}/lists`));
    expect(accounts.map((one) => one.name)).not.toContain('Current account');
    const code = (rateBp: number | null) => taxCodes.find((one) => one.active && one.rateBp === (rateBp ?? 2000))!.id;
    ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/lines`, { lines: lines.map((one) => ({ line: one.line, account: one.group === 'money' ? (one.line === 'card' ? '92' : '91') : one.group === 'debts' ? '94' : '79', taxCode: one.taxed ? code(one.rateBp) : null })) }));
  };
  let bill: number;
  let paid: number;

  beforeAll(async () => {
    process.env['STAND_IN_PAIR'] = `${PAIR.id}:${PAIR.secret}`;
    process.env['STAND_IN_BOOKS'] = join(folder, 'books.json');
    const now = Date.parse('2027-06-01T06:00:00Z');
    vi.useFakeTimers({ now, toFake: ['Date'] });
    world = await openWorld({ now, engine, first: [invoices()], apps: [till(), biller()], addOns: [built()], load: [join(import.meta.dirname, '../testing/stand-in.ts')] });
    ok(await world.owner.send('PATCH', `/api/v1/connections/${world.connection}`, { currency: 'GBP' }));
    ok(await world.owner.send('PUT', '/api/v1/settings/email', { publicOrigin: HOME }));
  });
  afterAll(async () => {
    vi.useRealTimers();
    await world?.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it('the guide takes the pair Intuit knows, and no other', async () => {
    visit(world.owner, QUICKBOOKS, 'start', 'guide');
    await screen.findByText(`${HOME}/api/v1/add-ons/accounting-quickbooks/oauth/callback`, {}, LONG);
    fireEvent.change(await screen.findByLabelText('Client ID'), { target: { value: PAIR.id } });
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: 'another-invented-secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByText('QuickBooks Online does not know this pair', {}, LONG);
    fireEvent.change(screen.getByLabelText('Client secret'), { target: { value: PAIR.secret } });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await screen.findByRole('button', { name: 'Sign in to QuickBooks Online' }, LONG);
  });
  it('signs in at Intuit, which names one company, and that is opened by its name', async () => {
    const { url } = ok(await world.owner.send<{ url: string }>('POST', `/api/v1/add-ons/${QUICKBOOKS.key}/connect/accounts/link`, {}));
    const door = async (path: string, body: unknown, cookie = ''): Promise<{ said: Record<string, unknown>; cookie: string }> => {
      const reply = await fetch(`${world.base}/x/connect/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: world.base, ...(cookie === '' ? {} : { cookie }) }, body: JSON.stringify(body) });
      return { said: (await reply.json()) as Record<string, unknown>, cookie: reply.headers.getSetCookie()[0]?.split(';')[0] ?? '' };
    };
    const token = /[#?&](?:token=|t=)?([^&=#]+)$/.exec(url)![1]!;
    const opened = await door('open', { token });
    const provider = (opened.said['providers'] as { id?: string; key?: string }[])[0]!;
    const { said, cookie } = await door('start', { token, provider: provider.id ?? provider.key });
    const asked = new URL(said['authorizeUrl'] as string);
    expect([asked.origin, asked.searchParams.get('redirect_uri')]).toEqual(['https://appcenter.intuit.com', `${HOME}/api/v1/add-ons/accounting-quickbooks/oauth/callback`]);
    const code = codeOf({ realm: BRITISH.realm, challenge: asked.searchParams.get('code_challenge')!, redirectUri: asked.searchParams.get('redirect_uri')!, clientId: PAIR.id });
    expect((await door('complete', { state: asked.searchParams.get('state'), code, token }, cookie)).said).toMatchObject({ outcome: 'connected' });
    visit(world.owner, QUICKBOOKS, 'start', 'company');
    fireEvent.change(await screen.findByLabelText('Type its name, so nothing lands in the wrong books', {}, LONG), { target: { value: 'Sandbox Company_GB_1' } });
    fireEvent.change(screen.getByLabelText('Start day'), { target: { value: '2027-06-01' } });
    fireEvent.click(screen.getByRole('button', { name: 'Yes, this is my company' }));
    await waitFor(async () => expect((await stateOf(world.owner)).company).toMatchObject({ name: 'Sandbox Company_GB_1', startDay: '2027-06-01' }), LONG);
  });
  it('offers its accounts and rates, and says how an account in between is made', async () => {
    await sell(world, 'till', 'T-1', '2027-06-01T09:00:00Z', { net: '100.00', tax: '20.00', total: '120.00' });
    await sell(world, 'till', 'T-2', '2027-06-01T11:00:00Z', { net: '41.67', tax: '8.33', total: '50.00', way: 'card' });
    const client = await world.make('practice_biller_clients', { company: 'Harbour Studio', address: '1 Quay Street, Bristol' });
    bill = await world.make('practice_biller_bills', { number: 'CC-1041', status: 'draft', issued_on: '2027-06-01', due_on: '2027-06-15', currency: 'GBP', client_id: client, net: '200.00', tax: '40.00', total: '240.00' });
    await world.make('practice_biller_bill_lines', { document_id: bill, net: '200.00', tax: '40.00', tax_rate: '20' });
    await world.change('practice_biller_bills', bill, { status: 'sent' });
    const id = await company();
    const { questions, rules } = (await stateOf(world.owner)).company!;
    for (const one of questions) if (one.question.startsWith('one-rate:')) ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/answers/${encodeURIComponent(one.question)}`, { answer: 'yes', about: one.about }));
    for (const one of rules) if (one.rule !== 'corrections') ok(await world.owner.send('PUT', `/api/v1/books/company/${id}/switches/${encodeURIComponent(one.rule)}`, { gear: 'self' }));
    await match();
    visit(world.owner, QUICKBOOKS, 'matching');
    await screen.findByText(/Other current assets/, {}, LONG);
  });
  it('sends the day and the invoice, once each', async () => {
    await night('2027-06-02T03:50:00', 2, 'the first day and its invoice');
    const { Customer, Item, Invoice, SalesReceipt } = there();
    expect(Customer.map((one) => one['DisplayName']).sort()).toEqual(['Daily sales', 'Harbour Studio']);
    expect(Item.map((one) => one['Sku']).sort()).toEqual(['adminium-79', 'adminium-91', 'adminium-92']);
    const accountOf = (line: Record<string, unknown>) => (Item.find((one) => one['Id'] === (line['SalesItemLineDetail'] as { ItemRef: { value: string } }).ItemRef.value)!['IncomeAccountRef'] as { value: string }).value;
    expect(SalesReceipt).toMatchObject([{ TotalAmt: 0, TxnTaxDetail: { TotalTax: 28.33 }, CustomerRef: { name: 'Daily sales' } }]);
    const lines = (SalesReceipt[0]!['Line'] as Record<string, unknown>[]).filter((one) => one['DetailType'] === 'SalesItemLineDetail');
    expect(lines.map((one) => [one['Amount'], accountOf(one)]).sort((one, other) => Number(other[0]) - Number(one[0]))).toEqual([[141.67, '79'], [-50, '92'], [-120, '91']]);
    expect(Invoice).toMatchObject([{ DocNumber: 'CC-1041', TotalAmt: 240, TxnTaxDetail: { TotalTax: 40 }, Balance: 240 }]);
    const entries = await listed('sent');
    expect(entries.map((one) => [one.kind, one.total]).sort()).toEqual([['invoice', 24_000], ['takings', 17_000]]);
    visit(world.owner, QUICKBOOKS, 'documents', 'entry', entries.find((one) => one.kind === 'invoice')!.id);
    await waitFor(() => expect(text()).toContain('CC-1041'), LONG);
    for (const one of entries) expect(one.link).toMatch(/^https:\/\/app\.qbo\.intuit\.com\/app\/(?:invoice|salesreceipt)\?txnId=\d+$/);
  });
  it('sends its payment, the credit note and the money given back', async () => {
    paid = await world.make('practice_biller_bill_payments', { document_id: bill, amount: '240.00', method: 'bank-transfer', paid_on: '2027-06-02' });
    vi.setSystemTime(Date.parse('2027-06-02T10:00:00Z'));
    await world.clock(Date.parse('2027-06-02T10:00:00Z'));
    await until(async () => (ok(await world.owner.send<{ lines: BooksLine[] }>('GET', `/api/v1/books/company/${await company()}/lines`)).lines.some((one) => one.line === 'transfer') ? true : undefined), 'the new way of paying');
    await match();
    await night('2027-06-03T03:40:00', 3, 'the payment');
    expect(there().Payment).toMatchObject([{ TotalAmt: 240, DepositToAccountRef: { value: '91' } }]);
    await world.make('practice_biller_bill_credits', { document_id: bill, number: 'CN-7', issued_on: '2027-06-03', amount: '60.00' });
    await night('2027-06-04T03:30:00', 4, 'the credit note');
    expect(there().CreditMemo).toMatchObject([{ DocNumber: 'CN-7', TotalAmt: 60, TxnTaxDetail: { TotalTax: 10 }, Balance: 60 }]);
    await world.change('practice_biller_bill_payments', paid, { given_back: '60.00' });
    await night('2027-06-05T03:20:00', 5, 'the money given back');
    expect(there().Invoice).toMatchObject([{ DocNumber: 'CC-1041' }, { TotalAmt: 60, Balance: 0, CustomerRef: { name: 'Harbour Studio' } }]);
    expect(there().CreditMemo).toMatchObject([{ Balance: 0 }]);
    expect(there().Payment).toMatchObject([{ TotalAmt: 240 }, { TotalAmt: 0 }]);
    expect((await stateOf(world.owner)).company).toMatchObject({ hold: null, counts: { 'needs-you': 0, waiting: 0 } });
  });
  it('writes the secret and the tokens nowhere a person or a log could read them', async () => {
    const audit = JSON.stringify(ok(await world.owner.send('GET', '/api/v1/audit?limit=100')));
    for (const secret of [PAIR.secret, 'stand-in-access', 'stand-in-refresh']) expect([world.log(), audit].some((one) => one.includes(secret)), secret.slice(0, 8)).toBe(false);
  });
});
