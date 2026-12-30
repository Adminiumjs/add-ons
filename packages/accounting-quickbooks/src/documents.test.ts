import { describe, expect, it } from 'vitest';

import { minorOf, written } from './amounts.ts';
import type { Answer, BooksDocument, Held } from './contract.ts';
import { createAccountingProvider } from './provider.ts';
import { noteOf, saidBy, wayOf } from './reference.ts';
import { shared } from './tax.ts';
import { AMERICAN, BRITISH, NEW_YORK, createFakeQuickBooks, fault, type FakeCompany, type FakeRequest } from './testing/fake-quickbooks.ts';

const company = BRITISH.realm;
const made = (change: Partial<FakeCompany> = {}, of: FakeCompany = BRITISH) => {
  const quickbooks = createFakeQuickBooks({ companies: [{ ...of, ...change, realm: company }] });
  const books = createAccountingProvider({ http: quickbooks.http, subject: company, signal: new AbortController().signal });
  const put = (document: BooksDocument, more: { mark?: string; repeatKey?: string } = {}) => books.put({ company, mark: more.mark ?? `ABCD${document.number.toUpperCase().replace(/[^A-Z0-9]/g, '')}0000`, repeatKey: more.repeatKey ?? `${document.kind}-${document.number}`, document });
  const sent = (list: string) => quickbooks.requests.filter((one) => one.method === 'POST' && one.url.pathname.endsWith(`/${list}`)).map((one) => JSON.parse(one.body) as Record<string, unknown>);
  return { quickbooks, books, put, sent, there: quickbooks.books(company) };
};
const saved = async (answer: Promise<Answer<{ saved: Held }>>): Promise<Held> => {
  const said = await answer;
  if (!('saved' in said)) throw new Error(`${said.accountingError} ${said.part ?? ''}`);
  return said.saved;
};
const maya = { name: 'Maya Lind', email: 'maya@lind.test', taxNumber: 'GB123456789', address: ['1 Quay Street', 'Bristol'], country: 'GB' };
const work = { text: 'Work', account: '79', taxCode: '3', net: 10_001, tax: 2_001 };
const invoice = (number: string, change: Partial<BooksDocument> = {}): BooksDocument => ({ kind: 'invoice', number, day: '2026-12-15', due: '2026-12-29', currency: 'GBP', decimals: 2, party: maya, on: null, lines: [work], money: [], net: 10_001, tax: 2_001, total: 12_002, ...change });
const moved = (kind: 'payment' | 'refund', number: string, on: string, amount: number): BooksDocument => invoice(number, { kind, on, lines: [], money: [{ line: 'cash', account: '91', amount }], net: amount, tax: 0, total: amount });
const day = (number: string, change: Partial<BooksDocument> = {}): BooksDocument => invoice(number, { kind: 'takings', party: null, due: null, money: [{ line: 'cash', account: '91', amount: 7_000 }, { line: 'cards', account: '94', amount: 5_002 }], ...change });
const makes = (list: string) => (request: FakeRequest) => request.method === 'POST' && request.url.pathname.endsWith(`/${list}`);
const line = (change: object) => ({ lines: [{ ...work, ...change }] });
const rated = (rate: string, tax: number, percent: number, net: number) => ({ Amount: tax, DetailType: 'TaxLineDetail', TaxLineDetail: { TaxRateRef: { value: rate }, PercentBased: true, TaxPercent: percent, NetAmountTaxable: net } });

describe('an invoice', () => {
  it('goes with our own tax, the day it is due, and a line that names the service of its account', async () => {
    const { put, sent } = made();
    expect(await saved(put(invoice('CC-1041')))).toMatchObject({ id: expect.stringMatching(/^Invoice-\d+$/) as string, total: 12_002, tax: 2_001, state: 'live', party: 'Maya Lind' });
    expect(sent('item')).toEqual([{ Name: 'Sales (Adminium 79)', Sku: 'adminium-79', Type: 'Service', IncomeAccountRef: { value: '79' } }]);
    expect(sent('invoice')).toEqual([{ TxnDate: '2026-12-15', DocNumber: 'CC-1041', PrivateNote: 'ABCDCC10410000', CustomerRef: { value: expect.any(String) as string }, Line: [{ DetailType: 'SalesItemLineDetail', Amount: 100.01, Description: 'Work', SalesItemLineDetail: { ItemRef: { value: expect.any(String) as string }, TaxCodeRef: { value: '3' } } }], GlobalTaxCalculation: 'TaxExcluded', TxnTaxDetail: { TotalTax: 20.01, TaxLine: [rated('4', 20.01, 20, 100.01)] }, DueDate: '2026-12-29' }]);
  });
  it('is found under a number with a comma, a quote or a slash in it, and only in its own letters', async () => {
    const { books, put } = made();
    const numbers = ['A,1', "B'2", 'C/3', 'D 4'];
    for (const number of numbers) await saved(put(invoice(number)));
    const said = await books.find({ company, kind: 'invoice', numbers });
    expect('found' in said && said.found.map((one) => one.number).sort()).toEqual(numbers);
    expect(await books.find({ company, kind: 'invoice', numbers: ['a,1'] })).toEqual({ found: [] });
  });
  it('is not sent under a number that could not be asked for again', async () => {
    const { quickbooks, books, put } = made();
    for (const number of ['Ä-1', 'A\\1', ' A', 'A'.repeat(22)]) expect(await put(invoice(number))).toEqual({ accountingError: 'REFUSED' });
    expect(await books.find({ company, kind: 'invoice', numbers: ['Ä-1'] })).toEqual({ found: [] });
    expect(quickbooks.requests.filter((one) => one.method === 'POST')).toEqual([]);
  });
  it('is not sent where QuickBooks counts by itself: it could not be found again', async () => {
    const { put, there } = made({ ownNumbers: false });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'SETTING_NEEDED' });
    expect(there.lists.Invoice).toEqual([]);
  });
  it('uses the service that is there, whatever its name became, and no other', async () => {
    const { put, sent, there } = made();
    await saved(put(invoice('1')));
    there.lists.Item[0]!['Name'] = 'Everything';
    await saved(put(invoice('2')));
    expect(sent('item')).toHaveLength(1);
    there.lists.Item[0]!['Active'] = false;
    expect(await put(invoice('3'))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '79' });
    Object.assign(there.lists.Item[0]!, { Active: true, IncomeAccountRef: { value: '80' } });
    expect(await put(invoice('4'))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '79' });
  });
});

describe('tax', () => {
  it('names each rate once with what we worked out, and a line without tax by the code that says so', async () => {
    const { put, sent } = made();
    const lines = [work, { ...work, net: 333, tax: 66 }, { ...work, taxCode: '4', net: 1_000, tax: 50 }, { ...work, taxCode: null, net: 500, tax: 0 }];
    await saved(put(invoice('1', { lines, net: 11_834, tax: 2_117, total: 13_951 })));
    expect(sent('invoice')).toMatchObject([{ Line: [{}, {}, {}, { SalesItemLineDetail: { TaxCodeRef: { value: '9' } } }], TxnTaxDetail: { TotalTax: 21.17, TaxLine: [rated('4', 20.67, 20, 103.34), rated('6', 0.5, 5, 10), rated('10', 0, 0, 5)] } }]);
  });
  it('is not sent on a rate of QuickBooks\' own where its sum is another', async () => {
    const { quickbooks, put, sent } = made();
    quickbooks.companies[0]!.rates.find((one) => one['Id'] === '4')!['DisplayType'] = 'ReadOnly';
    await saved(put(invoice('1', { lines: [{ ...work, tax: 2_000 }], tax: 2_000, total: 12_001 })));
    expect(sent('invoice')[0]).not.toHaveProperty('TxnTaxDetail');
    expect(await put(invoice('2'))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: '3' });
  });
  it('that is not set up there is never left out in silence', async () => {
    const { put, sent } = made({ taxes: false });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: '3' });
    await saved(put(invoice('2', { ...line({ taxCode: null, tax: 0 }), tax: 0, total: 10_001 })));
    expect(sent('invoice')).toMatchObject([{ GlobalTaxCalculation: 'NotApplicable' }]);
  });
  it('that nobody charges is said for the whole document, and the choice for it is refused once there is tax', async () => {
    const { quickbooks, put, sent } = made({ taxes: false });
    const none = { ...line({ taxCode: 'No tax', tax: 0 }), tax: 0, total: 10_001 };
    await saved(put(invoice('1', none)));
    await saved(put(day('D-1', { ...none, money: [{ line: 'cash', account: '91', amount: 10_001 }] })));
    for (const list of ['invoice', 'salesreceipt']) {
      expect(sent(list)).toMatchObject([{ GlobalTaxCalculation: 'NotApplicable' }]);
      expect(sent(list)[0]).not.toHaveProperty('TxnTaxDetail');
      expect(JSON.stringify(sent(list))).not.toContain('TaxCodeRef');
    }
    expect(await put(invoice('2', line({ taxCode: 'No tax' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: 'No tax' });
    quickbooks.companies[0]!.taxes = true;
    expect(await put(invoice('3', none))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: 'No tax' });
  });
  it('of a rate that could not be compared is never put on what was sold without tax', async () => {
    const { quickbooks, put, there } = made();
    quickbooks.companies[0]!.rates.find((one) => one['Id'] === '6')!['RateValue'] = 8.875;
    expect(await put(invoice('1', { lines: [work, { ...work, taxCode: '4', net: 1_000, tax: 0 }], net: 11_001, total: 13_002 }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: '4' });
    expect(there.lists.Invoice).toEqual([]);
    // Eleven pence have no penny of tax, and a line of nothing has none either.
    await saved(put(invoice('2', { lines: [{ ...work, taxCode: '4', net: 10_000, tax: 888 }, { ...work, taxCode: '4', net: 11, tax: 0 }, { ...work, taxCode: '4', net: 0, tax: 0 }], net: 10_011, tax: 888, total: 10_899 })));
  });
  it('is shared out to the cent', () => {
    expect([shared(100, [1, 1, 1]), shared(-5, [2, 1]), shared(7, [0, 0]), shared(0, [5]), shared(3, [])]).toEqual([[34, 33, 33], [-3, -2], [7, 0], [0], []]);
  });
});

describe('in the United States', () => {
  const us = (change: Partial<FakeCompany> = {}) => made(change, AMERICAN);
  const dollars = (number: string, change: Partial<BooksDocument> = {}) => invoice(number, { currency: 'USD', lines: [{ ...work, taxCode: '2', tax: 801 }], tax: 801, total: 10_802, ...change });
  it('the document names one code and the whole tax, and no invoice is mailed by itself', async () => {
    const { put, sent } = us();
    expect(await saved(put(dollars('1', { lines: [{ ...work, taxCode: '2', tax: 801 }, { ...work, taxCode: null, net: 100, tax: 0 }], net: 10_101, total: 10_902 })))).toMatchObject({ total: 10_902, tax: 801 });
    expect(sent('invoice')).toMatchObject([{ Line: [{ SalesItemLineDetail: { TaxCodeRef: { value: 'TAX' } } }, { SalesItemLineDetail: { TaxCodeRef: { value: 'NON' } } }], TxnTaxDetail: { TxnTaxCodeRef: { value: '2' }, TotalTax: 8.01 }, AllowOnlineCreditCardPayment: false, AllowOnlineACHPayment: false }]);
    expect(sent('invoice')[0]).not.toHaveProperty('GlobalTaxCalculation');
    expect(sent('customer')[0]).not.toHaveProperty('PrimaryTaxIdentifier');
  });
  it('what was sold without tax stands beside what was taxed, in an invoice as in a day', async () => {
    const { put, sent } = us();
    const lines = [{ ...work, taxCode: '2', tax: 801 }, { ...work, text: 'Bread', taxCode: 'NON', net: 5_000, tax: 0 }];
    const sums = { lines, net: 15_001, tax: 801, total: 15_802 };
    expect(await saved(put(dollars('1', sums)))).toMatchObject({ total: 15_802, tax: 801 });
    expect(await saved(put(day('D-1', { ...sums, currency: 'USD', money: [{ line: 'cash', account: '91', amount: 15_802 }] })))).toMatchObject({ total: 15_802, tax: 801 });
    for (const [list, words] of [['invoice', ['TAX', 'NON']], ['salesreceipt', ['TAX', 'NON', 'NON']]] as const) {
      expect(sent(list)).toMatchObject([{ Line: words.map((value) => ({ SalesItemLineDetail: { TaxCodeRef: { value } } })), TxnTaxDetail: { TxnTaxCodeRef: { value: '2' }, TotalTax: 8.01 } }]);
    }
  });
  it.each([['with sales tax', true], ['without', false]])('sales without tax alone name no sales tax, in a company %s', async (_name, taxes) => {
    const { put, sent } = us({ taxes });
    const none = { ...line({ taxCode: 'NON', tax: 0 }), tax: 0, total: 10_001 };
    await saved(put(dollars('1', none)));
    expect(sent('invoice')).toMatchObject([{ Line: [{ SalesItemLineDetail: { TaxCodeRef: { value: 'NON' } } }] }]);
    for (const word of ['TxnTaxDetail', 'GlobalTaxCalculation']) expect(sent('invoice')[0]).not.toHaveProperty(word);
    expect(await put(dollars('2', { lines: [{ ...work, taxCode: 'NON', tax: 801 }] }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: 'NON' });
  });
  it('New York: what was sold without tax is not written as taxed, and waits where it was matched so', async () => {
    const { put, sent, there } = made({}, NEW_YORK);
    const both = (taxCode: string) => ({ lines: [{ ...work, taxCode: '7', net: 10_000, tax: 888 }, { ...work, taxCode, net: 100_000, tax: 0 }], net: 110_000, tax: 888, total: 110_888 });
    expect(await put(dollars('1', both('7')))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: '7' });
    expect(there.lists.Invoice).toEqual([]);
    await saved(put(dollars('1', both('NON')), { repeatKey: 'matched anew' }));
    expect(sent('invoice')).toMatchObject([{ Line: [{ SalesItemLineDetail: { TaxCodeRef: { value: 'TAX' } } }, { SalesItemLineDetail: { TaxCodeRef: { value: 'NON' } } }], TxnTaxDetail: { TxnTaxCodeRef: { value: '7' }, TotalTax: 8.88 } }]);
  });
  it('a sales tax of 0 % somebody made there counts as none', async () => {
    const { quickbooks, put, sent } = us();
    quickbooks.companies[0]!.rates.find((one) => one['Id'] === '1')!['RateValue'] = -2;
    await saved(put(dollars('1', { lines: [{ ...work, taxCode: '2', tax: 801 }, { ...work, taxCode: '3', net: 5_000, tax: 0 }], net: 15_001, total: 15_802 })));
    expect(sent('invoice')).toMatchObject([{ Line: [{ SalesItemLineDetail: { TaxCodeRef: { value: 'TAX' } } }, { SalesItemLineDetail: { TaxCodeRef: { value: 'NON' } } }], TxnTaxDetail: { TxnTaxCodeRef: { value: '2' } } }]);
  });
  it('two codes in one document are for a person to part', async () => {
    const { put, there } = us();
    expect(await put(dollars('1', { lines: [{ ...work, taxCode: '2', tax: 801 }, { ...work, taxCode: '3', net: 100, tax: 9 }], net: 10_101, tax: 810, total: 10_911 }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: '3' });
    expect(there.lists.Invoice).toEqual([]);
  });
  it('a company that keeps its own sum of tax answers with it, and the difference is seen', async () => {
    const { put } = us({ automatic: 'stubborn' });
    expect(await saved(put(dollars('1')))).toMatchObject({ tax: 800, total: 10_801 });
  });
  it('a day comes to zero there too', async () => {
    const { put, there } = us();
    await saved(put(day('D-1', { currency: 'USD', lines: [{ ...work, taxCode: '2', tax: 801 }], tax: 801, total: 10_802, money: [{ line: 'cash', account: '91', amount: 10_802 }] })));
    expect(there.lists.SalesReceipt).toMatchObject([{ TotalAmt: 0 }]);
  });
});

describe('a customer', () => {
  it('is made once, and the second invoice finds them', async () => {
    const { put, sent } = made();
    await saved(put(invoice('1')));
    await saved(put(invoice('2')));
    expect(sent('customer')).toEqual([{ DisplayName: 'Maya Lind', PrimaryEmailAddr: { Address: 'maya@lind.test' }, PrimaryTaxIdentifier: 'GB123456789', BillAddr: { Line1: '1 Quay Street', Line2: 'Bristol', Country: 'GB' } }]);
  });
  it('who is there already is used as they are, but not somebody else of that name', async () => {
    const { put, sent, there } = made();
    const typed = there.customer({ DisplayName: 'Maya Lind' });
    await saved(put(invoice('1')));
    expect(sent('customer')).toEqual([]);
    expect(there.lists.Invoice[0]!['CustomerRef']).toMatchObject({ value: typed['Id'] });
    typed['PrimaryEmailAddr'] = { Address: 'another@lind.test' };
    await saved(put(invoice('2')));
    expect(sent('customer')).toMatchObject([{ DisplayName: 'Maya Lind (maya@lind.test)' }]);
  });
  it('whose name a supplier has gets a word beside it', async () => {
    const { put, there } = made({ suppliers: ['maya lind', 'Tom'] });
    expect((await saved(put(invoice('1')))).party).toBe('Maya Lind (maya@lind.test)');
    expect((await saved(put(invoice('2', { party: { ...maya, name: 'Tom', email: null } })))).party).toBe('Tom (customer)');
    expect(there.lists.Customer).toHaveLength(2);
  });
  it.each([['keeps their name', false, 'Maya Lind (maya@lind.test)'], ['gives them another', true, 'Maya Lind']])('who was made inactive there stops no document, where QuickBooks %s', async (_name, renamed, called) => {
    const { put, there } = made();
    await saved(put(invoice('1')));
    await saved(put(day('D-1')));
    for (const one of [...there.lists.Customer]) there.putAway(String(one['Id']), renamed);
    expect((await saved(put(invoice('2')))).party).toBe(called);
    expect((await saved(put(invoice('3')))).party).toBe(called);
    await saved(put(day('D-2')));
    expect(there.lists.SalesReceipt[1]!['CustomerRef']).toMatchObject({ name: renamed ? 'Daily sales' : 'Daily sales (customer)' });
    expect(there.lists.Customer).toHaveLength(4);
    // And that one as well.
    for (const one of [...there.lists.Customer]) if (one['Active'] === true) there.putAway(String(one['Id']), renamed);
    expect((await saved(put(invoice('4')))).party).toBe(renamed ? 'Maya Lind' : 'Maya Lind (maya@lind.test) 2');
  });
  it('who was made one with another there: the next goes, and what belongs to the old invoice goes to the other', async () => {
    const { put, there } = made();
    const on = await saved(put(invoice('1')));
    const other = there.customer({ DisplayName: 'M. Lind' });
    there.putAway(String(there.lists.Customer[0]!['Id']), true, String(other['Id']));
    await saved(put(invoice('C1', { kind: 'credit', on: on.id, due: null })));
    expect([there.lists.Invoice[0], there.lists.CreditMemo[0]]).toMatchObject([{ Balance: 0 }, { Balance: 0, CustomerRef: { value: other['Id'] } }]);
    expect((await saved(put(invoice('2')))).party).toBe('Maya Lind');
  });
  it('who is inactive and has the invoice a credit note is for has to be brought back by a person', async () => {
    const { quickbooks, put, there } = made();
    const on = await saved(put(invoice('1')));
    there.putAway(String(there.lists.Customer[0]!['Id']));
    const waits = { accountingError: 'NOT_MATCHED', part: 'party' };
    expect(await put(invoice('C1', { kind: 'credit', on: on.id, due: null }))).toEqual(waits);
    // As the real one says it.
    quickbooks.failNext(makes('creditmemo'), () => fault(400, '610', 'Object Not Found'));
    expect(await put(invoice('C2', { kind: 'credit', on: on.id, due: null }))).toEqual(waits);
    expect(there.lists.CreditMemo).toEqual([]);
  });
  it('whose address QuickBooks does not take is a person\'s to put right', async () => {
    const { put, there } = made();
    await saved(put(invoice('1')));
    expect(await put(invoice('3', { party: { ...maya, name: 'Tom', email: 'tom at home' } }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'party' });
    expect(there.lists.Invoice).toHaveLength(1);
  });
});

describe('a day', () => {
  it('holds what was sold and where the money went, and comes to zero', async () => {
    const { put, sent, there } = made();
    expect(await saved(put(day('D-1')))).toMatchObject({ kind: 'takings', total: 12_002, tax: 2_001, state: 'live', party: null });
    expect(sent('salesreceipt')).toMatchObject([{ PrivateNote: 'ABCDD10000 day', Line: [{ Amount: 100.01 }, { Description: 'Received: cash', Amount: -70, SalesItemLineDetail: { TaxCodeRef: { value: '9' } } }, { Description: 'Received: gift cards', Amount: -50.02 }] }]);
    expect(there.lists.SalesReceipt).toMatchObject([{ TotalAmt: 0 }]);
    expect(there.lists.Customer).toMatchObject([{ DisplayName: 'Daily sales' }]);
  });
  it('is told from what was sold even where a line is called like a payment', async () => {
    expect(await saved(made().put(day('D-1', line({ text: 'Received: parcels' }))))).toMatchObject({ total: 12_002 });
  });
  it('on which more came back than was sold is written too', async () => {
    const back = { ...line({ net: -1_000, tax: -200 }), money: [{ account: '91', amount: -1_200 }], net: -1_000, tax: -200, total: -1_200 };
    expect(await saved(made().put(day('D-1', back)))).toMatchObject({ total: -1_200, tax: -200 });
  });
  it('that QuickBooks does not take with a minus line is refused, and nothing is there', async () => {
    const { quickbooks, put, there } = made();
    quickbooks.failNext(makes('salesreceipt'), () => fault(400, '2290', 'Negative amounts aren\'t supported on transaction lines'));
    expect(await put(day('D-1'))).toEqual({ accountingError: 'REFUSED' });
    expect(there.lists.SalesReceipt).toEqual([]);
  });
  it('stands beside an invoice of the same number: each sort counts for itself', async () => {
    const { books, put, there } = made();
    there.typed({ number: 'D-1', day: '2026-12-15', total: 500 });
    await saved(put(day('D-1')));
    expect(await books.find({ company, kind: 'takings', numbers: ['D-1'] })).toMatchObject({ found: [{ total: 12_002 }] });
    expect(await books.find({ company, kind: 'invoice', numbers: ['D-1'] })).toMatchObject({ found: [{ total: 500, mark: null }] });
  });
});

describe('credit and money back', () => {
  const credit = (number: string, on: string, change: Partial<BooksDocument> = {}) => invoice(number, { kind: 'credit', on, due: null, ...change });
  it('a credit note pays off an invoice that is still open', async () => {
    const { put, sent, there } = made();
    const on = await saved(put(invoice('1')));
    expect(await saved(put(credit('C1', on.id)))).toMatchObject({ kind: 'credit', total: 12_002, state: 'live' });
    expect(there.lists.CreditMemo).toMatchObject([{ PrivateNote: 'ABCDC10000 credit 1', Balance: 0 }]);
    expect(there.lists.Invoice).toMatchObject([{ Balance: 0 }]);
    expect(sent('payment')).toMatchObject([{ TotalAmt: 0, PrivateNote: 'Sets off credit for 1', Line: [{ Amount: 120.02, LinkedTxn: [{ TxnType: 'Invoice' }] }, { Amount: 120.02, LinkedTxn: [{ TxnType: 'CreditMemo' }] }] }]);
  });
  it('is not called sent while QuickBooks does not want it set against the invoice, until somebody has done it there', async () => {
    const { quickbooks, books, put, sent, there } = made();
    const on = await saved(put(invoice('1')));
    const no = () => quickbooks.failNext(makes('payment'), () => fault(400, '6000', 'Business Validation Error'));
    const look = () => books.find({ company, kind: 'credit', numbers: ['C1'], afterPut: true });
    no();
    expect(await put(credit('C1', on.id))).toEqual({ accountingError: 'UNAVAILABLE' });
    no();
    expect(await look()).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(there.lists.CreditMemo).toMatchObject([{ Balance: 120.02 }]);
    for (const list of ['Invoice', 'CreditMemo'] as const) there.lists[list][0]!['Balance'] = 0;
    there.lists.CreditMemo[0]!['RemainingCredit'] = 0;
    expect(await look()).toMatchObject({ found: [{ number: 'C1' }] });
    expect([sent('creditmemo'), sent('payment')].map((all) => all.length)).toEqual([1, 2]);
  });
  it('money back for a paid invoice is set against its credit note', async () => {
    const { books, put, there } = made();
    const on = await saved(put(invoice('1')));
    const paid = await saved(put(moved('payment', 'P1', on.id, 12_002)));
    await saved(put(credit('C1', on.id)));
    const back = await saved(put(moved('refund', 'R1', paid.id, 12_002)));
    expect(back).toMatchObject({ kind: 'refund', number: 'R1', total: 12_002, tax: null, mark: 'ABCDR10000' });
    expect(there.lists.CreditMemo).toMatchObject([{ Balance: 0 }]);
    expect(there.lists.Invoice).toMatchObject([{ Balance: 0 }, { Balance: 0, PrivateNote: 'ABCDR10000 refund 1' }]);
    expect(await books.find({ company, kind: 'refund', numbers: ['R1'] })).toMatchObject({ found: [{ id: back.id }] });
    expect(await books.find({ company, kind: 'invoice', numbers: ['R1'] })).toEqual({ found: [] });
    // What sets both off is none of ours to find again.
    const all = await books.marked({ company, mark: 'ABCD', since: '2026-01-01T00:00:00.000Z' });
    expect('documents' in all && all.documents.map((one) => one.kind).sort()).toEqual(['credit', 'invoice', 'payment', 'refund']);
  });
  it('without a credit note the customer owes it again, and a later one settles that', async () => {
    const { books, put, there } = made();
    const on = await saved(put(invoice('1')));
    const paid = await saved(put(moved('payment', 'P1', on.id, 12_002)));
    const back = await saved(put(moved('refund', 'R1', paid.id, 5_000)));
    expect(there.lists.Invoice[1]).toMatchObject({ Balance: 50 });
    there.row('Invoice', back.id.split('-')[1])!['PrivateNote'] = 'seen by Tom';
    expect(await books.read({ company, documents: [{ kind: 'refund', id: back.id }] })).toMatchObject({ documents: [{ id: back.id, kind: 'refund', mark: null }] });
    there.row('Invoice', back.id.split('-')[1])!['PrivateNote'] = 'ABCDR10000 refund 1';
    await saved(put(credit('C1', on.id)));
    expect(there.lists.Invoice[1]).toMatchObject({ Balance: 0 });
    expect(there.lists.CreditMemo).toMatchObject([{ Balance: 70.02 }]);
  });
  it('money back for one invoice leaves the credit of another alone', async () => {
    const { put, there } = made();
    const [one, two] = [await saved(put(invoice('1'))), await saved(put(invoice('2')))];
    await saved(put(moved('payment', 'P1', one.id, 12_002)));
    await saved(put(moved('payment', 'P2', two.id, 12_002)));
    await saved(put(credit('C1', one.id)));
    await saved(put(moved('refund', 'R1', two.id, 12_002)));
    expect(there.lists.CreditMemo).toMatchObject([{ Balance: 120.02 }]);
  });
  it('hangs on nothing that is void, deleted or not there', async () => {
    const { put, there } = made();
    const on = await saved(put(invoice('1')));
    there.void('Invoice', on.id.split('-')[1]!);
    const gone = { accountingError: 'TARGET_MISSING' };
    expect(await put(credit('C1', on.id))).toEqual(gone);
    expect(await put(moved('payment', 'P1', on.id, 100))).toEqual(gone);
    for (const id of [on.id, 'Invoice-999999', 'SalesReceipt-1', '17']) expect(await put(moved('refund', 'R1', id, 100))).toEqual(gone);
    const other = await saved(put(invoice('2')));
    expect(await put(moved('payment', 'P2', other.id, 99_999))).toEqual(gone);
    expect([there.lists.CreditMemo, there.lists.Payment]).toEqual([[], []]);
  });
  it('a payment goes only to an account money can lie on', async () => {
    const { put } = made();
    const on = await saved(put(invoice('1')));
    expect(await put({ ...moved('payment', 'P1', on.id, 100), money: [{ line: 'cash', account: '94', amount: 100 }] })).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '94' });
  });
});

describe('what QuickBooks refuses', () => {
  it('names the account, the code or the currency, before anything is written', async () => {
    const { put, there } = made();
    expect(await put(invoice('1', line({ account: '99' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '99' });
    expect(await put(invoice('2', line({ account: '35' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: '35' });
    expect(await put(invoice('3', line({ taxCode: '12' })))).toEqual({ accountingError: 'NOT_MATCHED', part: 'tax', ref: '12' });
    expect(await put(invoice('4', { currency: 'USD' }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'currency' });
    expect([there.lists.Invoice, there.lists.Customer]).toEqual([[], []]);
  });
  it('another currency needs the rate of that day', async () => {
    const { put, sent } = made({ currencies: true, exchange: [{ SourceCurrencyCode: 'USD', TargetCurrencyCode: 'GBP', Rate: 0.79, AsOfDate: '2026-12-15' }] });
    await saved(put(invoice('1', { currency: 'USD' })));
    expect(sent('invoice')).toMatchObject([{ CurrencyRef: { value: 'USD' }, ExchangeRate: 0.79 }]);
    expect(sent('customer')).toMatchObject([{ CurrencyRef: { value: 'USD' } }]);
    expect(await put(invoice('2', { currency: 'EUR' }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'currency' });
    expect((await saved(put(invoice('3')))).party).toBe('Maya Lind (maya@lind.test)');
  });
  it('a closed month is closed, also where only the refusal says so', async () => {
    const { quickbooks, put, there } = made({ closed: '2026-12-31' });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'CLOSED' });
    delete quickbooks.companies[0]!.closed;
    quickbooks.failNext(makes('invoice'), () => fault(400, '6210', 'Account Period Closed'));
    expect(await put(invoice('2'))).toEqual({ accountingError: 'CLOSED' });
    expect(there.lists.Invoice).toEqual([]);
  });
  it.each([['invoice', 'invoice'], ['service', 'item'], ['customer', 'customer']])('a subscription that allows no more is said for the %s, and nothing is made', async (_name, entity) => {
    const { quickbooks, put, there } = made();
    quickbooks.failNext(makes(entity), () => fault(400, '6570', 'Usage Limit Exceeded'));
    expect(await put(invoice('1'))).toEqual({ accountingError: 'PLAN_LIMIT' });
    expect(there.lists.Invoice).toEqual([]);
    expect(await saved(put(invoice('1'), { repeatKey: 'later' }))).toMatchObject({ number: '1' });
  });
  it('an answer that was lost says that it may be there, and the same key makes no second', async () => {
    const { quickbooks, put, there } = made();
    const real = quickbooks.http;
    quickbooks.failNext(makes('invoice'), async () => {
      const last = quickbooks.requests.at(-1)!;
      await real(last.url, { method: 'POST', headers: last.headers, body: last.body });
      throw new Error('gone');
    });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await saved(put(invoice('1')))).toMatchObject({ number: '1' });
    expect(await saved(put(invoice('1'), { repeatKey: 'another' }))).toMatchObject({ number: '1' });
    expect(there.lists.Invoice).toHaveLength(1);
  });
  it('a number that somebody used meanwhile is taken, and theirs stays', async () => {
    const { quickbooks, put, there } = made();
    there.typed({ number: '1', day: '2026-12-15', total: 500 });
    expect(await put(invoice('1'))).toEqual({ accountingError: 'NUMBER_TAKEN' });
    quickbooks.failNext(makes('invoice'), () => fault(400, '6140', 'Duplicate Document Number Error'));
    expect(await put(invoice('2'))).toEqual({ accountingError: 'NUMBER_TAKEN' });
    expect(there.lists.Invoice).toHaveLength(1);
  });
  it('every key is one Intuit takes, and no two things share one', async () => {
    const { quickbooks, put } = made();
    const on = await saved(put(invoice('1')));
    await saved(put(invoice('C1', { kind: 'credit', on: on.id, due: null })));
    const keys = quickbooks.requests.filter((one) => one.method === 'POST').map((one) => one.url.searchParams.get('requestid') ?? '');
    expect(keys.every((one) => /^[0-9a-f]{50}$/.test(one))).toBe(true);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('what was made since', () => {
  it('is read page by page to its end, and never cut short', async () => {
    const { quickbooks, books, there } = made();
    for (let at = 0; at < 1_200; at += 1) there.typed({ number: `T-${String(at)}`, day: '2026-12-01', total: 100, note: at % 4 === 0 ? `ABCD${String(at).padStart(4, '0')}` : 'theirs' });
    const look = () => books.marked({ company, mark: 'ABCD', since: '2026-01-01T00:00:00.000Z' });
    const said = await look();
    expect('documents' in said && said.documents).toHaveLength(300);
    expect(quickbooks.requests.map((one) => one.url.searchParams.get('query'))).toContain("SELECT * FROM Invoice WHERE MetaData.LastUpdatedTime >= '2026-01-01T00:00:00Z' ORDERBY MetaData.CreateTime STARTPOSITION 1001 MAXRESULTS 1000");
    quickbooks.failNext((one) => one.url.searchParams.get('query')?.includes('STARTPOSITION 1001') === true, () => new Response('', { status: 503 }));
    expect(await look()).toEqual({ accountingError: 'UNAVAILABLE' });
  });
});

describe('amounts and notes', () => {
  it('go over to the cent and back', () => {
    for (const minor of [0, 1, -1, 5, 10, 99, 100, -12_345, 1_000_000_000_01]) expect(minorOf(written(minor, 2), 2)).toBe(minor);
    expect([written(-5, 2), written(1_234, 0), written(1_230, 3), written(1_234, 3)]).toEqual([-0.05, 1234, 1.23, null]);
  });
  it('are read for what we wrote, and a person\'s own word is none of ours', () => {
    expect(saidBy(noteOf('ABCD1234', 'credit', 'CC 10'))).toEqual({ mark: 'ABCD1234', sort: 'credit', about: 'CC 10', voided: false });
    for (const note of ['Voided - ABCD1234 day', 'Voided ABCD1234 day', 'VOIDED: ABCD1234 day']) expect(saidBy(note)).toMatchObject({ mark: 'ABCD1234', sort: 'day', voided: true });
    expect(saidBy('for the trip').mark).toBeNull();
    expect(saidBy(null)).toMatchObject({ mark: null, voided: false });
    expect(['cards', 'open', 'online.stripe', 'a-voucher', undefined].map(wayOf)).toEqual(['gift cards', 'paid ahead', 'online', 'a voucher', 'money']);
  });
});
