import { describe, expect, it } from 'vitest';

import { minorOf, written } from './amounts.ts';
import type { Answer, BooksDocument, Held } from './contract.ts';
import { createAccountingProvider } from './provider.ts';
import { paymentSaidBy, saidBy, wayOf } from './reference.ts';
import { meaningOf } from './refusal.ts';
import { createFakeXero, dateOf, DEMO, type FakeOrganisation, type FakeRequest } from './testing/fake-xero.ts';

const company = DEMO.tenantId;
const made = (change: Partial<FakeOrganisation> = {}) => {
  const xero = createFakeXero({ organisations: [{ ...DEMO, ...change }] });
  const books = createAccountingProvider({ http: xero.http, subject: 'somebody', signal: new AbortController().signal });
  const put = (document: BooksDocument, more: { mark?: string; repeatKey?: string } = {}) => books.put({ company, mark: more.mark ?? `ABCD${document.number.toUpperCase().replace(/[^A-Z0-9]/g, '')}0000`, repeatKey: more.repeatKey ?? `${document.kind}-${document.number}`, document });
  const sent = (part: string) => xero.requests.filter((one) => one.method === 'PUT' && one.url.pathname.endsWith(part)).map((one) => JSON.parse(one.body) as Record<string, unknown>);
  return { xero, books, put, sent, there: xero.books(company) };
};
const saved = async (answer: Promise<Answer<{ saved: Held }>>): Promise<Held> => {
  const said = await answer;
  if (!('saved' in said)) throw new Error(said.accountingError);
  return said.saved;
};
const maya = { name: 'Maya Lind', email: 'maya@lind.test', taxNumber: 'GB123456789', address: ['1 Quay Street', 'Bristol'], country: 'GB' };
const invoice = (number: string, change: Partial<BooksDocument> = {}): BooksDocument => ({ kind: 'invoice', number, day: '2026-12-15', due: '2026-12-29', currency: 'GBP', decimals: 2, party: maya, on: null, lines: [{ text: 'Work', account: '200', taxCode: 'OUTPUT2', net: 10_001, tax: 2_001 }], money: [], net: 10_001, tax: 2_001, total: 12_002, ...change });
const moved = (kind: 'payment' | 'refund', number: string, on: string, amount: number): BooksDocument => invoice(number, { kind, on, lines: [], money: [{ line: 'cash', account: '611', amount }], net: amount, tax: 0, total: amount });
const day = (number: string, change: Partial<BooksDocument> = {}): BooksDocument => invoice(number, { kind: 'takings', party: null, due: null, money: [{ line: 'cash', account: '611', amount: 7_000 }, { line: 'cards', account: '810', amount: 5_002 }], ...change });
const about = (part: string) => (request: FakeRequest) => request.url.pathname.endsWith(part);

describe('an invoice', () => {
  it('goes approved, with our own tax on its line and the day it is due', async () => {
    const { put, sent } = made();
    await saved(put(invoice('CC-1041')));
    expect(sent('/Invoices')).toEqual([{ Type: 'ACCREC', Status: 'AUTHORISED', InvoiceNumber: 'CC-1041', Reference: 'ABCDCC10410000', Contact: { ContactID: expect.any(String) as string }, Date: '2026-12-15', DueDate: '2026-12-29', CurrencyCode: 'GBP', LineAmountTypes: 'Exclusive', LineItems: [{ Description: 'Work', Quantity: 1, UnitAmount: 100.01, LineAmount: 100.01, AccountCode: '200', TaxType: 'OUTPUT2', TaxAmount: 20.01 }] }]);
  });
  it('is found under a number with a comma, a quote or a slash in it, and no bill of somebody else is', async () => {
    const { books, put, there } = made();
    const numbers = ['A,1', "B'2", 'C/3', 'D 4'];
    for (const number of numbers) await saved(put(invoice(number)));
    there.invoices.push({ ...there.invoices[0]!, Type: 'ACCPAY' });
    const said = await books.find({ company, kind: 'invoice', numbers });
    expect('found' in said && said.found.map((one) => one.number).sort()).toEqual(numbers);
  });
  it('is looked for by how its number begins, where the firewall before Xero stops the whole one', async () => {
    const { books, put, there } = made();
    const odd = "INV-1' or '1'='1";
    for (const number of ['INV-1', 'INV-2,3']) await saved(put(invoice(number)));
    // The number itself does not get through either, and that is no missing permission.
    expect(await put(invoice(odd))).toEqual({ accountingError: 'REFUSED' });
    expect(await books.find({ company, kind: 'invoice', numbers: [odd] })).toEqual({ found: [] });
    expect(await books.find({ company, kind: 'invoice', numbers: [odd, 'INV-1'] })).toMatchObject({ found: [{ number: 'INV-1' }] });
    expect(await books.find({ company, kind: 'invoice', numbers: [`${odd},2`, 'INV-2,3'] })).toMatchObject({ found: [{ number: 'INV-2,3' }] });
    there.invoices[0]!['InvoiceNumber'] = odd;
    expect(await books.find({ company, kind: 'invoice', numbers: [odd] })).toMatchObject({ found: [{ number: odd }] });
    for (const kind of ['credit', 'payment', 'refund'] as const) expect(await books.find({ company, kind, numbers: [odd] })).toEqual({ found: [] });
    expect(await books.find({ company, kind: 'invoice', numbers: ["' or '1'='1"] })).toEqual({ accountingError: 'UNAVAILABLE' });
  });
  it('with a text the firewall before Xero stops waits for a person; where nothing gets through, it is tried again', async () => {
    const { xero, put, there } = made();
    expect(await put(invoice('1', { party: { ...maya, name: '<script>alert(1)</script>' } }))).toEqual({ accountingError: 'REFUSED' });
    expect(await put(invoice('2', { lines: [{ text: '../../etc', account: '200', taxCode: 'OUTPUT2', net: 10_001, tax: 2_001 }] }))).toEqual({ accountingError: 'REFUSED' });
    const denied = () => new Response('<HTML></HTML>', { status: 403 });
    xero.failNext((one) => one.method === 'PUT' && one.url.pathname.endsWith('/Invoices'), denied);
    xero.failNext((one) => one.url.pathname.endsWith('/Organisation') && xero.requests.some((other) => other.method === 'PUT' && other.body.includes('"3"')), denied);
    expect(await put(invoice('3'))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(there.invoices).toEqual([]);
  });
  it('whose key was used for something else is looked for first', async () => {
    const { put } = made();
    await saved(put(invoice('1'), { repeatKey: 'one' }));
    expect(await put(invoice('2'), { repeatKey: 'one' })).toEqual({ accountingError: 'UNAVAILABLE' });
  });
  it('is not sent under a number Xero does not take', async () => {
    const { xero, books, put } = made();
    for (const number of ['Ä-1', 'A"1', 'A\\1', ' A']) expect(await put(invoice(number))).toEqual({ accountingError: 'REFUSED' });
    expect(await books.find({ company, kind: 'invoice', numbers: ['Ä-1'] })).toEqual({ found: [] });
    expect(xero.requests.filter((one) => one.method === 'PUT')).toEqual([]);
  });
  it('says no tax the way the country does', async () => {
    const line = [{ text: 'Work', account: '200', taxCode: null, net: 100, tax: 0 }];
    const { put, sent } = made();
    await put(invoice('1', { lines: line, net: 100, tax: 0, total: 100 }));
    expect(sent('/Invoices')).toMatchObject([{ LineItems: [{ TaxType: 'NONE' }] }]);
  });
});

describe('a customer', () => {
  it('is made once, and the second invoice finds them', async () => {
    const { put, sent } = made();
    await saved(put(invoice('1')));
    await saved(put(invoice('2')));
    expect(sent('/Contacts')).toEqual([{ ContactNumber: expect.stringMatching(/^adm-[0-9a-f]{40}$/) as string, Name: 'Maya Lind', EmailAddress: 'maya@lind.test', TaxNumber: 'GB123456789', Addresses: [{ AddressType: 'POBOX', AddressLine1: '1 Quay Street', AddressLine2: 'Bristol', Country: 'GB' }] }]);
  });
  it('who is there already is used as they are, but not somebody else of that name', async () => {
    const { put, sent, there } = made();
    const typed = there.contact({ Name: 'Maya Lind' });
    await saved(put(invoice('1')));
    expect(sent('/Contacts')).toEqual([]);
    expect(there.invoices[0]!['Contact']).toMatchObject({ ContactID: typed['ContactID'] });
    typed['EmailAddress'] = 'another@lind.test';
    await saved(put(invoice('2')));
    expect(sent('/Contacts')).toMatchObject([{ Name: 'Maya Lind (maya@lind.test)' }]);
  });
  it('who was archived, or whose address Xero does not take, is a person\'s to put right', async () => {
    const { put, there } = made();
    await saved(put(invoice('1')));
    there.contacts[0]!['ContactStatus'] = 'ARCHIVED';
    expect(await put(invoice('2'))).toEqual({ accountingError: 'NOT_MATCHED', part: 'party' });
    expect(await put(invoice('3', { party: { ...maya, name: 'Tom', email: 'tom at home' } }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'party' });
    expect(there.invoices).toHaveLength(1);
  });
});

describe('a day', () => {
  it('holds what was sold and where the money went, and comes to zero', async () => {
    const { put, sent, there } = made();
    expect(await saved(put(day('D-1')))).toMatchObject({ kind: 'takings', total: 12_002, tax: 2_001, state: 'live', party: null });
    expect(sent('/Invoices')).toMatchObject([{ Reference: 'ABCDD10000 day', DueDate: '2026-12-15', LineItems: [{ UnitAmount: 100.01 }, { Description: 'Received: cash', UnitAmount: -70, AccountCode: '611', TaxType: 'NONE', TaxAmount: 0 }, { Description: 'Received: gift cards', UnitAmount: -50.02 }] }]);
    expect(there.invoices[0]).toMatchObject({ Total: 0, Status: 'PAID' });
    expect(there.contacts).toMatchObject([{ Name: 'Daily sales' }]);
  });
  it('is told from what was sold even where a line is called like a payment', async () => {
    const { put } = made();
    expect(await saved(put(day('D-1', { lines: [{ text: 'Received: parcels', account: '200', taxCode: 'OUTPUT2', net: 10_001, tax: 2_001 }] })))).toMatchObject({ total: 12_002 });
  });
  it('on which more came back than was sold is written too', async () => {
    const { put } = made();
    const back = { lines: [{ text: 'Sales', account: '200', taxCode: 'OUTPUT2', net: -1_000, tax: -200 }], money: [{ account: '611', amount: -1_200 }], net: -1_000, tax: -200, total: -1_200 };
    expect(await saved(put(day('D-1', back)))).toMatchObject({ total: -1_200, tax: -200 });
  });
  it('that somebody voided there is found as void, and its number stays used', async () => {
    const { books, put, there } = made();
    const { id } = await saved(put(day('D-1')));
    there.end(id, 'VOIDED');
    expect(await books.find({ company, kind: 'takings', numbers: ['D-1'] })).toMatchObject({ found: [{ id, total: 12_002, state: 'void' }] });
    expect(await put(day('D-1'), { repeatKey: 'again' })).toEqual({ accountingError: 'NUMBER_TAKEN' });
  });
  it('whose number somebody used by hand is not written, and theirs stays', async () => {
    const { books, put, there } = made();
    there.typed({ number: 'D-1', day: '2026-12-15', total: 500 });
    expect(await put(day('D-1'))).toEqual({ accountingError: 'NUMBER_TAKEN' });
    expect(there.invoices).toHaveLength(1);
    expect(await books.find({ company, kind: 'takings', numbers: ['D-1'] })).toEqual({ found: [] });
    expect(await books.find({ company, kind: 'invoice', numbers: ['D-1'] })).toMatchObject({ found: [{ total: 500, mark: null }] });
  });
});

describe('credit and money back', () => {
  const credit = (number: string, on: string, change: Partial<BooksDocument> = {}) => invoice(number, { kind: 'credit', on, due: null, ...change });
  it('a credit note pays off an invoice that is still open', async () => {
    const { put, there } = made();
    const on = await saved(put(invoice('1')));
    expect(await saved(put(credit('C1', on.id)))).toMatchObject({ kind: 'credit', total: 12_002, state: 'live' });
    expect(there.notes).toMatchObject([{ Reference: 'ABCDC10000 credit 1', RemainingCredit: 0 }]);
    expect(there.invoices).toMatchObject([{ Status: 'PAID', AmountDue: 0 }]);
  });
  it('is saved even where Xero does not want it set against the invoice', async () => {
    const { xero, put, there } = made();
    const on = await saved(put(invoice('1')));
    xero.failNext(about('/Allocations'), () => Response.json({ Message: 'No' }, { status: 400 }));
    expect(await saved(put(credit('C1', on.id)))).toMatchObject({ number: 'C1' });
    expect(there.notes).toMatchObject([{ RemainingCredit: 120.02 }]);
  });
  it('money back for a paid invoice is paid out of its credit note', async () => {
    const { books, put, there } = made();
    const on = await saved(put(invoice('1')));
    const paid = await saved(put(moved('payment', 'P1', on.id, 12_002)));
    await saved(put(credit('C1', on.id)));
    const back = await saved(put(moved('refund', 'R1', paid.id, 12_002)));
    expect(back).toMatchObject({ kind: 'refund', number: 'R1', total: 12_002, mark: 'ABCDR10000' });
    expect(there.notes).toMatchObject([{ RemainingCredit: 0 }]);
    expect(there.payments.map((one) => one['PaymentType'])).toEqual(['ACCRECPAYMENT', 'ARCREDITPAYMENT']);
    expect(await books.find({ company, kind: 'refund', numbers: ['R1'] })).toMatchObject({ found: [{ id: back.id }] });
    expect(await books.find({ company, kind: 'payment', numbers: ['R1'] })).toEqual({ found: [] });
  });
  it('without a credit note the customer owes it again, and a later one settles that', async () => {
    const { books, put, there } = made();
    const on = await saved(put(invoice('1')));
    const paid = await saved(put(moved('payment', 'P1', on.id, 12_002)));
    const back = await saved(put(moved('refund', 'R1', paid.id, 5_000)));
    expect(back).toMatchObject({ kind: 'refund', total: 5_000, tax: null, party: 'Maya Lind' });
    expect(there.invoices[1]).toMatchObject({ Reference: 'ABCDR10000 refund 1', AmountDue: 50, LineItems: [{ AccountCode: '611', TaxType: 'NONE' }] });
    expect(await books.find({ company, kind: 'refund', numbers: ['R1'] })).toMatchObject({ found: [{ id: back.id }] });
    expect(await books.find({ company, kind: 'invoice', numbers: ['R1'] })).toEqual({ found: [] });
    expect(await books.read({ company, documents: [{ kind: 'refund', id: back.id }] })).toMatchObject({ documents: [{ id: back.id, kind: 'refund' }] });
    await saved(put(credit('C1', on.id)));
    expect(there.invoices[1]).toMatchObject({ AmountDue: 0, Status: 'PAID' });
    expect(there.notes).toMatchObject([{ RemainingCredit: 70.02 }]);
  });
  it('hangs on nothing that is void, deleted or not there', async () => {
    const { put, there } = made();
    const on = await saved(put(invoice('1')));
    there.void(on.id);
    const gone = { accountingError: 'TARGET_MISSING' };
    expect(await put(credit('C1', on.id))).toEqual(gone);
    expect(await put(moved('payment', 'P1', on.id, 100))).toEqual(gone);
    expect(await put(moved('refund', 'R1', on.id, 100))).toEqual(gone);
    expect(await put(moved('refund', 'R2', '5f0c1a7e-0000-4000-8000-999999999999', 100))).toEqual(gone);
    const other = await saved(put(invoice('2')));
    expect(await put(moved('payment', 'P2', other.id, 99_999))).toEqual(gone);
    expect([there.notes, there.payments]).toEqual([[], []]);
  });
});

describe('what Xero refuses', () => {
  it('names the account or rate, also where its words say nothing', async () => {
    const { xero, put } = made();
    const line = (change: object) => ({ lines: [{ text: 'Work', account: '200', taxCode: 'OUTPUT2', net: 10_001, tax: 2_001, ...change }] });
    expect(await put(invoice('1', line({ account: '299' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '299' });
    expect(await put(invoice('2', line({ account: '090' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '090' });
    expect(await put(invoice('3', line({ taxCode: 'SROUTPUT' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: 'SROUTPUT' });
    expect(await put(invoice('4', { currency: 'USD' }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'currency' });
    xero.failNext(about('/Invoices'), () => Response.json({ Message: 'Etwas anderes' }, { status: 400 }));
    expect(await put(invoice('5', line({ account: '299' })))).toMatchObject({ ref: '299' });
    xero.failNext(about('/Invoices'), () => Response.json({ Message: 'You have reached the limit of invoices you can approve for Maya Lind' }, { status: 400 }));
    expect(await put(invoice('6'))).toEqual({ accountingError: 'PLAN_LIMIT' });
    xero.failNext(about('/Invoices'), () => Response.json({ Message: 'Something of Maya Lind' }, { status: 400 }));
    expect(await put(invoice('7'))).toEqual({ accountingError: 'REFUSED' });
  });
  it('a closed month is closed whatever the words', async () => {
    const { xero, put, there } = made({ EndOfYearLockDate: dateOf('2026-12-31') });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'CLOSED' });
    xero.failNext(about('/Invoices'), () => Response.json({}, { status: 400 }));
    expect(await put(invoice('2'))).toEqual({ accountingError: 'CLOSED' });
    expect(there.invoices).toEqual([]);
  });
  it('an answer that was lost says that it may be there, and the same key makes no second', async () => {
    const { xero, put, there } = made();
    const real = xero.http;
    xero.failNext((one) => one.method === 'PUT' && one.url.pathname.endsWith('/Invoices'), async () => {
      const last = xero.requests.at(-1)!;
      await real(last.url, { method: 'PUT', headers: last.headers, body: last.body });
      throw new Error('gone');
    });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await saved(put(invoice('1')))).toMatchObject({ number: '1' });
    expect(there.invoices).toHaveLength(1);
  });
  it('a day whose calls are used up makes nothing, and says how long to wait', async () => {
    const { xero, put, there } = made();
    await saved(put(invoice('1')));
    xero.failNext(about('/Invoices'), () => new Response('', { status: 429, headers: { 'retry-after': '40000', 'x-rate-limit-problem': 'day' } }));
    expect(await put(invoice('2'))).toEqual({ accountingError: 'RATE_LIMITED', retryAfterMs: 40_000_000 });
    expect(there.invoices).toHaveLength(1);
  });
  it('a demo company that was reset is missing, for every question', async () => {
    const { xero, books, put } = made();
    await saved(put(invoice('1')));
    xero.connected.clear();
    const missing = { accountingError: 'COMPANY_MISSING' };
    expect(await put(invoice('2'))).toEqual(missing);
    expect(await books.find({ company, kind: 'invoice', numbers: ['1'] })).toEqual(missing);
    expect(await books.find({ company, kind: 'invoice', numbers: ['Ä'] })).toEqual(missing);
    expect(await books.marked({ company, mark: 'ABCD', since: '2026-01-01T00:00:00.000Z' })).toEqual(missing);
    expect(await books.closedUntil({ company })).toEqual(missing);
  });
});

describe('what was made since', () => {
  it('is read page by page to its end, and never cut short', async () => {
    const { xero, books, there } = made();
    for (let at = 0; at < 450; at += 1) there.typed({ number: `T-${String(at)}`, day: '2026-12-01', total: 100, reference: at % 3 === 0 ? `ABCD${String(at).padStart(4, '0')}` : 'theirs' });
    const said = await books.marked({ company, mark: 'ABCD', since: '2026-01-01T00:00:00.000Z' });
    expect('documents' in said && said.documents).toHaveLength(150);
    expect(xero.requests.find((one) => one.url.pathname.endsWith('/Invoices'))?.headers.get('if-modified-since')).toBe('2026-01-01T00:00:00');
    xero.failNext((one) => one.url.searchParams.get('page') === '3', () => new Response('', { status: 503 }));
    expect(await books.marked({ company, mark: 'ABCD', since: '2026-01-01T00:00:00.000Z' })).toEqual({ accountingError: 'UNAVAILABLE' });
  });
});

describe('the page of a document', () => {
  it('opens its own organisation first', async () => {
    const { books, put } = made();
    const { id } = await saved(put(invoice('1')));
    expect(books.link({ company, kind: 'invoice', id })).toBe(`https://go.xero.com/organisationlogin/default.aspx?shortcode=!23eYt&redirecturl=%2FAccountsReceivable%2FView.aspx%3FInvoiceID%3D${id}`);
    expect(books.link({ company, kind: 'refund', id })).toBeNull();
    expect(books.link({ company: 'nobody', kind: 'invoice', id })).toBeNull();
  });
});

describe('amounts and references', () => {
  it('go over to the cent and back', () => {
    for (const minor of [0, 1, -1, 5, 10, 99, 100, -12_345, 1_000_000_000_01]) expect(minorOf(written(minor, 2), 2)).toBe(minor);
    expect([written(-5, 2), written(1_234, 0), written(1_230, 3), written(1_234, 3)]).toEqual([-0.05, 1234, 1.23, null]);
    expect([minorOf('218.9', 2), minorOf('', 2), minorOf(1.005, 2), minorOf(undefined, 2)]).toEqual([21_890, null, null, null]);
  });
  it('are read for what we wrote, and a person\'s own word is none of ours', () => {
    expect(saidBy('ABCD1234 credit CC 10')).toEqual({ mark: 'ABCD1234', sort: 'credit', about: 'CC 10' });
    expect(saidBy('ABCD1234 day trip').mark).toBe('ABCD1234');
    expect(saidBy('for the trip')).toEqual({ mark: null, sort: 'invoice', about: '' });
    expect(paymentSaidBy('P 1 ABCD1234')).toEqual({ number: 'P 1', mark: 'ABCD1234' });
    expect(paymentSaidBy('Bank transfer')).toBeNull();
    expect(['cards', 'open', 'online.stripe', 'a-voucher', undefined].map(wayOf)).toEqual(['gift cards', 'paid ahead', 'online', 'a voucher', 'money']);
    expect(meaningOf(['Invoice # must be unique.'])).toBe('number');
  });
});
