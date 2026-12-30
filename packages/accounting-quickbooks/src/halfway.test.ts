/** WHAT GOES MISSING, OR WAS CHANGED THERE: answers that are lost halfway, credit that is left over, fields that are empty, long questions, odd tax. */
import { describe, expect, it } from 'vitest';

import type { Answer, BooksDocument, Held } from './contract.ts';
import { createAccountingProvider } from './provider.ts';
import { AMERICAN, BRITISH, createFakeQuickBooks, fault, type FakeCompany, type FakeRequest } from './testing/fake-quickbooks.ts';

const company = BRITISH.realm;
const made = (of: FakeCompany = BRITISH) => {
  const quickbooks = createFakeQuickBooks({ companies: [{ ...of, realm: company }] });
  const books = createAccountingProvider({ http: quickbooks.http, subject: company, signal: new AbortController().signal });
  const put = (document: BooksDocument) => books.put({ company, mark: `ABCD${document.number.toUpperCase().replace(/[^A-Z0-9]/g, '')}0000`, repeatKey: `${document.kind}-${document.number}`, document });
  const look = (kind: BooksDocument['kind'], ...numbers: string[]) => books.find({ company, kind, numbers });
  /** As the sender looks for what it sent without an answer. */
  const after = (kind: BooksDocument['kind'], ...numbers: string[]) => books.find({ company, kind, numbers, afterPut: true });
  return { quickbooks, books, put, look, after, there: quickbooks.books(company) };
};
const saved = async (answer: Promise<Answer<{ saved: Held }>>): Promise<Held> => {
  const said = await answer;
  if (!('saved' in said)) throw new Error(JSON.stringify(said));
  return said.saved;
};
const maya = { name: 'Maya Lind', email: 'maya@lind.test', taxNumber: null, address: [], country: 'GB' };
const doc = (number: string, total: number, change: Partial<BooksDocument> = {}): BooksDocument => ({ kind: 'invoice', number, day: '2026-12-15', due: null, currency: 'GBP', decimals: 2, party: maya, on: null, lines: [{ text: 'Work', account: '79', taxCode: '5', net: total, tax: 0 }], money: [], net: total, tax: 0, total, ...change });
const credit = (number: string, on: string, total: number) => doc(number, total, { kind: 'credit', on });
const moved = (kind: 'payment' | 'refund', number: string, on: string, total: number) => doc(number, total, { kind, on, lines: [], money: [{ account: '91', amount: total }] });
const makes = (list: string) => (one: FakeRequest) => one.method === 'POST' && one.url.pathname.endsWith(`/${list}`);
const open = (there: ReturnType<typeof made>['there']) => ({ owed: there.lists.Invoice.map((one) => Number(one['Balance'])).filter((one) => one > 0), credit: there.lists.CreditMemo.map((one) => Number(one['Balance'])).filter((one) => one > 0) });
const busy = () => new Response('', { status: 429, headers: { 'retry-after': '20' } });
const none = { owed: [], credit: [] };
/** It arrives, and its answer does not. */
const lost = (quickbooks: ReturnType<typeof made>['quickbooks'], list: string) => {
  quickbooks.failNext(makes(list), async () => {
    const last = quickbooks.requests.at(-1)!;
    await quickbooks.http(last.url, { method: 'POST', headers: last.headers, body: last.body });
    throw new Error('gone');
  });
};

describe('a credit note and what it pays off', () => {
  const half = async () => {
    const all = made();
    const on = await saved(all.put(doc('1', 24_000)));
    all.quickbooks.failNext(makes('payment'), busy);
    expect(await all.put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(open(all.there)).toEqual({ owed: [240], credit: [240] });
    return { ...all, on };
  };
  it('is said to be there only once it is paid off', async () => {
    const { quickbooks, after, there } = await half();
    quickbooks.failNext(makes('payment'), busy);
    expect(await after('credit', 'C1')).toEqual({ accountingError: 'RATE_LIMITED', retryAfterMs: 20_000 });
    quickbooks.failNext((one) => one.url.searchParams.get('query')?.includes('FROM CreditMemo WHERE CustomerRef') === true, () => new Response('', { status: 503 }));
    expect(await after('credit', 'C1')).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ number: 'C1', state: 'live', total: 24_000 }] });
    expect(open(there)).toEqual(none);
  });
  it('is gone on with where the same is sent once more', async () => {
    const { put, there, on } = await half();
    await saved(put(credit('C1', on.id, 24_000)));
    expect(open(there)).toEqual(none);
    expect(there.lists.CreditMemo).toHaveLength(1);
  });
  it.each(['creditmemo', 'payment'])('is found and set off once, also where the answer to the %s was lost', async (list) => {
    const { quickbooks, put, after, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    lost(quickbooks, list);
    expect(await put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ number: 'C1' }] });
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ number: 'C1' }] });
    expect(open(there)).toEqual(none);
    expect(there.lists.Payment).toHaveLength(1);
  });
  it('is finished on the word of the sender alone, whichever server it asks from: another look writes nothing', async () => {
    const { quickbooks, look, there } = await half();
    expect(await look('credit', 'C1')).toMatchObject({ found: [{ number: 'C1' }] });
    expect(open(there)).toEqual({ owed: [240], credit: [240] });
    const second = createAccountingProvider({ http: quickbooks.http, subject: company, signal: new AbortController().signal });
    expect(await second.find({ company, kind: 'credit', numbers: ['C1'], afterPut: true })).toMatchObject({ found: [{ number: 'C1' }] });
    expect(open(there)).toEqual(none);
  });
  it('is left as it is where several are asked for at once, or by their id, or where it was voided', async () => {
    const { books, after, there } = await half();
    expect(await after('credit', 'C1', 'C2')).toMatchObject({ found: [{ number: 'C1' }] });
    const id = String(there.lists.CreditMemo[0]!['Id']);
    await books.read({ company, documents: [{ kind: 'credit', id: `CreditMemo-${id}` }] });
    expect(open(there)).toEqual({ owed: [240], credit: [240] });
    there.void('CreditMemo', id);
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ state: 'void' }] });
    expect(there.lists.Payment).toEqual([]);
  });
  it.each([
    ['QuickBooks does not take it', () => fault(400, '6000', 'Business Validation Error')],
    ['its day is closed there', () => fault(400, '6200', 'Account Period Closed')],
    ['a page of something in front of Intuit answers', () => new Response('<html>Access denied</html>', { status: 403 })],
  ])('is not said to be done while it is open beside its invoice: %s', async (_name, answer) => {
    const { quickbooks, put, after, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    quickbooks.failNext(makes('payment'), answer);
    expect(await put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    quickbooks.failNext(makes('payment'), answer);
    expect(await after('credit', 'C1')).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(open(there)).toEqual({ owed: [240], credit: [240] });
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ number: 'C1' }] });
    expect(open(there)).toEqual(none);
  });
  it.each([['CreditMemo'], ['Invoice']])('is not said to be done where the look at every %s was not let through', async (list) => {
    const { quickbooks, put, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    quickbooks.failNext((one) => one.url.searchParams.get('query')?.includes(`FROM ${list} WHERE CustomerRef`) === true, () => new Response('<html>Access denied</html>', { status: 403 }));
    expect(await put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    await saved(put(credit('C1', on.id, 24_000)));
    expect(open(there)).toEqual(none);
  });
  it.each([['typed there by hand', true], ['ours, and somebody wrote its memo anew', false]])('is finished also on an invoice without our word: %s', async (_name, byHand) => {
    const { quickbooks, put, after, there } = made();
    await saved(put(doc(byHand ? '0' : '1', 24_000)));
    const first = there.lists.Invoice[0]!;
    if (byHand) Object.assign(there.typed({ number: '1', day: '2026-12-15', total: 24_000 }), { CustomerRef: first['CustomerRef'] });
    else first['PrivateNote'] = 'checked by Sam';
    const on = `Invoice-${String(there.lists.Invoice.at(-1)!['Id'])}`;
    quickbooks.failNext(makes('payment'), busy);
    expect(await put(credit('C1', on, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ number: 'C1' }] });
    expect(open(there)).toEqual({ owed: byHand ? [240] : [], credit: [] });
    expect(there.lists.Invoice.at(-1)).toMatchObject({ Balance: 0 });
  });
  it('waits for a person where two invoices without our word have that number, and goes on once they set it off', async () => {
    const { quickbooks, put, after, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const other = there.typed({ number: '1', day: '2026-12-01', total: 24_000 });
    other['CustomerRef'] = there.lists.Invoice[0]!['CustomerRef'];
    there.lists.Invoice[0]!['PrivateNote'] = 'checked by Sam';
    quickbooks.failNext(makes('payment'), busy);
    await put(credit('C1', on.id, 24_000));
    expect(await after('credit', 'C1')).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(there.lists.Payment).toEqual([]);
    // The one it was sent for is known as long as it is sent.
    await saved(put(credit('C1', on.id, 24_000)));
    expect(there.lists.Invoice.map((one) => one['Balance'])).toEqual([0, 240]);
    expect(await after('credit', 'C1')).toMatchObject({ found: [{ number: 'C1' }] });
  });
  it('pays off our invoice, and not one somebody typed under the same number', async () => {
    const { quickbooks, put, after, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const typed = there.typed({ number: '1', day: '2026-12-01', total: 24_000 });
    typed['CustomerRef'] = there.lists.Invoice[0]!['CustomerRef'];
    quickbooks.failNext(makes('payment'), busy);
    await put(credit('C1', on.id, 24_000));
    await after('credit', 'C1');
    expect(there.lists.Invoice.map((one) => one['Balance'])).toEqual([0, 240]);
  });
  it('a part paid, given back, and the rest then credited: nothing is open', async () => {
    const { put, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const paid = await saved(put(moved('payment', 'P1', on.id, 10_000)));
    await saved(put(moved('refund', 'R1', paid.id, 10_000)));
    await saved(put(credit('C1', on.id, 24_000)));
    expect(open(there)).toEqual(none);
  });
  it('two of them, and the money of both given back at once: nothing is open, also where the first try failed', async () => {
    const { quickbooks, put, after, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const paid = await saved(put(moved('payment', 'P1', on.id, 24_000)));
    for (const number of ['C1', 'C2']) await saved(put(credit(number, on.id, 3_000)));
    quickbooks.failNext(makes('payment'), () => new Response('', { status: 503 }));
    expect(await put(moved('refund', 'R1', paid.id, 6_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await after('refund', 'R1')).toMatchObject({ found: [{ number: 'R1', kind: 'refund' }] });
    expect(open(there)).toEqual(none);
  });
});

describe('looking', () => {
  it('a payment is found where somebody typed one there with no reference', async () => {
    const { put, look, books, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    there.payment({ CustomerRef: { value: there.lists.Customer[0]!['Id'] }, TxnDate: '2026-12-15', TotalAmt: 1 });
    const paid = await saved(put(moved('payment', 'P1', on.id, 24_000)));
    expect(await look('payment', 'P1', 'P2')).toMatchObject({ found: [{ number: 'P1' }] });
    expect(await books.read({ company, documents: [{ kind: 'payment', id: paid.id }] })).toMatchObject({ documents: [{ number: 'P1' }] });
    expect(await books.marked({ company, mark: 'ABCDP1', since: '2026-01-01T00:00:00.000Z' })).toMatchObject({ documents: [{ number: 'P1' }] });
  });
  it('a full batch of the longest numbers is asked for in short addresses, and each is found once', async () => {
    const { quickbooks, put, look, books, there } = made();
    const numbers = Array.from({ length: 25 }, (_, at) => `Ü/'&/'&/'&/'&/'&/${String(at).padStart(2, '0')}`.slice(1));
    for (const number of numbers) await saved(put(doc(number, 100)));
    const said = await look('invoice', ...numbers, ...numbers.map((one) => one.toLowerCase()));
    expect('found' in said && said.found.map((one) => one.number).sort()).toEqual([...numbers].sort());
    const read = await books.read({ company, documents: there.lists.Invoice.map((one) => ({ kind: 'invoice', id: `Invoice-${String(one['Id'])}` })) });
    expect('documents' in read && read.documents).toHaveLength(25);
    expect(Math.max(...quickbooks.requests.map((one) => one.url.href.length))).toBeLessThan(2_000);
  });
  it('money back whose note somebody rewrote is read as what it was sent as', async () => {
    const { put, books, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const back = await saved(put(moved('refund', 'R1', on.id, 1_000)));
    there.lists.Invoice[1]!['PrivateNote'] = 'checked by Sam';
    expect(await books.read({ company, documents: [{ kind: 'refund', id: back.id }] })).toMatchObject({ documents: [{ kind: 'refund', tax: null, total: 1_000 }] });
  });
});

describe('odd tax', () => {
  const row = (taxCode: string, net: number, tax: number) => ({ text: 'Sales', account: '79', taxCode, net, tax });
  const day = (number: string, lines: BooksDocument['lines'], currency = 'GBP') => {
    const [net, tax] = [lines.reduce((sum, one) => sum + one.net, 0), lines.reduce((sum, one) => sum + one.tax, 0)];
    return doc(number, net + tax, { kind: 'takings', party: null, currency, lines, net, tax, money: [{ account: '91', amount: net + tax }] });
  };
  it('of single lines never reaches QuickBooks: a rate is told its sum alone', async () => {
    const { quickbooks, put, look } = made();
    const document = day('D-1', [row('3', 10_000, 2_000), row('3', 0, 1), row('3', 100, -5), row('3', -200, 10), row('3', -100, -20)]);
    expect(await saved(put(document))).toMatchObject({ total: 11_786, tax: 1_986 });
    expect(await look('takings', 'D-1')).toMatchObject({ found: [{ total: 11_786, tax: 1_986 }] });
    const sent = JSON.parse(quickbooks.requests.filter(makes('salesreceipt'))[0]!.body) as { TxnTaxDetail: { TaxLine: unknown[] } };
    expect(sent.TxnTaxDetail.TaxLine).toMatchObject([{ Amount: 19.86, TaxLineDetail: { NetAmountTaxable: 98 } }, { Amount: 0, TaxLineDetail: { NetAmountTaxable: -117.86 } }]);
  });
  it.each([['on nothing', 0, 1], ['of more than its net', 3, 5], ['against its net', 100, -5], ['to pay on a return', -200, 10]])('of a whole day goes as it is: tax %s', async (_name, net, tax) => {
    expect(await saved(made().put(day('D-1', [row('3', net, tax)])))).toMatchObject({ total: net + tax, tax });
    expect(await saved(made(AMERICAN).put(day('D-1', [row('2', net, tax)], 'USD')))).toMatchObject({ total: net + tax, tax });
  });
});
