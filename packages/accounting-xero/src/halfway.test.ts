/** WHAT GOES MISSING, OR WAS CHANGED THERE: answers that are lost halfway, credit that is left over, fields that are empty, contacts that were merged. */
import { describe, expect, it } from 'vitest';

import type { Answer, BooksDocument, Held } from './contract.ts';
import { createAccountingProvider } from './provider.ts';
import { createFakeXero, DEMO, type FakeRequest } from './testing/fake-xero.ts';

const company = DEMO.tenantId;
type Http = ReturnType<typeof createFakeXero>['http'];
const made = (around: (http: Http) => Http = (http) => http) => {
  const xero = createFakeXero({ organisations: [DEMO] });
  const books = createAccountingProvider({ http: around(xero.http), subject: 'somebody', signal: new AbortController().signal });
  const mark = (number: string) => `ABCD${number.toUpperCase().replace(/[^A-Z0-9]/g, '')}0000`;
  const put = (document: BooksDocument, repeatKey = `${document.kind}-${document.number}`) => books.put({ company, mark: mark(document.number), repeatKey, document });
  return { xero, books, put, there: xero.books(company) };
};
const saved = async (answer: Promise<Answer<{ saved: Held }>>): Promise<Held> => {
  const said = await answer;
  if (!('saved' in said)) throw new Error(JSON.stringify(said));
  return said.saved;
};
const maya = { name: 'Maya Lind', email: 'maya@lind.test', taxNumber: null, address: [], country: 'GB' };
const doc = (number: string, total: number, change: Partial<BooksDocument> = {}): BooksDocument => ({ kind: 'invoice', number, day: '2026-12-15', due: null, currency: 'GBP', decimals: 2, party: maya, on: null, lines: [{ text: 'Work', account: '200', taxCode: 'ZERORATEDOUTPUT', net: total, tax: 0 }], money: [], net: total, tax: 0, total, ...change });
const credit = (number: string, on: string, total: number) => doc(number, total, { kind: 'credit', on });
const moved = (kind: 'payment' | 'refund', number: string, on: string, total: number) => doc(number, total, { kind, on, lines: [], money: [{ account: '611', amount: total }] });
const day = (number: string): BooksDocument => doc(number, 12_000, { kind: 'takings', party: null, lines: [{ text: 'Sales', account: '200', taxCode: 'OUTPUT2', net: 10_000, tax: 2_000 }], net: 10_000, tax: 2_000, money: [{ line: 'cash', account: '611', amount: 12_000 }] });
const openThere = (there: ReturnType<typeof made>['there']) => ({ owed: there.invoices.map((one) => Number(one['AmountDue'])).filter((one) => one > 0), credit: there.notes.map((one) => Number(one['RemainingCredit'])).filter((one) => one > 0) });

describe('credit notes and what they pay off', () => {
  it('the minute is used up right after the credit note: somebody hears of it, or it is set against its invoice later', async () => {
    const { xero, put, books, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    xero.failNext((one) => one.url.pathname.endsWith('/Allocations'), () => new Response('', { status: 429, headers: { 'retry-after': '20' } }));
    const first = await put(credit('C1', on.id, 24_000));
    // What the sender does after anything but `saved`: it looks, and where nothing is there, it creates again.
    if (!('saved' in first)) {
      const found = await books.find({ company, kind: 'credit', numbers: ['C1'], afterPut: true });
      if ('found' in found && found.found.length === 0) await saved(put(credit('C1', on.id, 24_000)));
    }
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
  it('the answer to the credit note is lost, and the look finds it: it is set against its invoice', async () => {
    const { xero, put, books, there } = made();
    const real = xero.http;
    const on = await saved(put(doc('1', 24_000)));
    xero.failNext((one) => one.method === 'PUT' && one.url.pathname.endsWith('/CreditNotes'), async () => {
      const last = xero.requests.at(-1)!;
      await real(last.url, { method: 'PUT', headers: last.headers, body: last.body });
      throw new Error('gone');
    });
    expect(await put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    const found = await books.find({ company, kind: 'credit', numbers: ['C1'], afterPut: true });
    expect(found).toMatchObject({ found: [{ number: 'C1', state: 'live', total: 24_000 }] });
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
  it('a part paid, given back, and the invoice then voided here: nothing is open there', async () => {
    const { put, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const paid = await saved(put(moved('payment', 'P1', on.id, 10_000)));
    await saved(put(moved('refund', 'R1', paid.id, 10_000)));
    await saved(put(credit('C1', on.id, 24_000)));
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
  it('two credit notes, then the money of both given back at once: nothing is open there', async () => {
    const { put, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const paid = await saved(put(moved('payment', 'P1', on.id, 24_000)));
    await saved(put(credit('C1', on.id, 3_000)));
    await saved(put(credit('C2', on.id, 3_000)));
    await saved(put(moved('refund', 'R1', paid.id, 6_000)));
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
});

/** As Xero answers a text filter on a field that is empty in one of the rows, and where nothing asks for that first. */
const strict = (state: { empty: boolean }) => (http: Http): Http => async (input, init) => {
  const where = new URL(input).searchParams.get('where') ?? '';
  if (state.empty && /Reference\.StartsWith/.test(where) && !/Reference\s*!=\s*null/.test(where)) return Response.json({ ErrorNumber: 16, Type: 'QueryParseException', Message: 'Operations on optional fields must be preceded by a null guard' }, { status: 400 });
  return http(input, init);
};
describe('what a look goes on with', () => {
  const half = async () => {
    const all = made();
    const on = await saved(all.put(doc('1', 24_000)));
    all.xero.failNext((one) => one.url.pathname.endsWith('/Allocations'), () => new Response('', { status: 429, headers: { 'retry-after': '20' } }));
    expect(await all.put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    return { ...all, look: (numbers = ['C1']) => all.books.find({ company, kind: 'credit', numbers, afterPut: true }) };
  };
  it('is said to be there only once it is paid off', async () => {
    const { xero, look, there } = await half();
    xero.failNext((one) => one.url.pathname.endsWith('/Allocations'), () => new Response('', { status: 429, headers: { 'retry-after': '20' } }));
    expect(await look()).toEqual({ accountingError: 'RATE_LIMITED', retryAfterMs: 20_000 });
    xero.failNext((one) => one.url.searchParams.has('ContactIDs'), () => new Response('', { status: 503 }));
    expect(await look()).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await look()).toMatchObject({ found: [{ number: 'C1' }] });
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
  it('is nothing where nobody waits for an answer: a look at night writes nothing, while sending is paused or not', async () => {
    const { xero, put, books, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    xero.failNext((one) => one.url.pathname.endsWith('/Allocations'), () => new Response('', { status: 503 }));
    expect(await put(credit('C1', on.id, 24_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    const asked = { company, kind: 'credit' as const, numbers: ['C1'] };
    const before = xero.requests.length;
    expect(await books.find(asked)).toMatchObject({ found: [{ number: 'C1' }] });
    expect(xero.requests.slice(before).every((one) => one.method === 'GET')).toBe(true);
    expect(openThere(there)).toEqual({ owed: [240], credit: [240] });
    // The sender says that it is the one that asks. That may be another server, so nothing is kept from the put.
    const second = createAccountingProvider({ http: xero.http, subject: 'somebody', signal: new AbortController().signal });
    await second.find({ ...asked, afterPut: true });
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
  it('is nothing where several are asked for at once, or by their id', async () => {
    const { books, look, there } = await half();
    expect(await look(['C1', 'C2'])).toMatchObject({ found: [{ number: 'C1' }] });
    await books.read({ company, documents: [{ kind: 'credit', id: String(there.notes[0]!['CreditNoteID']) }] });
    expect(openThere(there)).toEqual({ owed: [240], credit: [240] });
  });
  it('is no reason to stop where Xero refuses it: it stays the customer\'s credit', async () => {
    const { xero, look, there } = await half();
    xero.failNext((one) => one.url.pathname.endsWith('/Allocations'), () => Response.json({ Message: 'No' }, { status: 400 }));
    expect(await look()).toMatchObject({ found: [{ number: 'C1' }] });
    expect(openThere(there)).toEqual({ owed: [240], credit: [240] });
  });
  it('is money back too, whose credit notes had not paid it off', async () => {
    const { xero, put, books, there } = made();
    const on = await saved(put(doc('1', 24_000)));
    const paid = await saved(put(moved('payment', 'P1', on.id, 24_000)));
    for (const number of ['C1', 'C2']) await saved(put(credit(number, on.id, 3_000)));
    xero.failNext((one) => one.url.pathname.endsWith('/Allocations'), () => new Response('', { status: 503 }));
    expect(await put(moved('refund', 'R1', paid.id, 6_000))).toEqual({ accountingError: 'UNAVAILABLE' });
    expect(await books.find({ company, kind: 'refund', numbers: ['R1'], afterPut: true })).toMatchObject({ found: [{ number: 'R1', kind: 'refund' }] });
    expect(openThere(there)).toEqual({ owed: [], credit: [] });
  });
});

describe('looking', () => {
  it('a payment is found where somebody typed one there with no reference', async () => {
    const { put, books } = made(strict({ empty: true }));
    const on = await saved(put(doc('1', 24_000)));
    await saved(put(moved('payment', 'P1', on.id, 24_000)));
    expect(await books.find({ company, kind: 'payment', numbers: ['P1'] })).toMatchObject({ found: [{ number: 'P1' }] });
  });
  it('a day whose reference somebody rewrote still has its sum', async () => {
    const { put, books, there } = made();
    const { id } = await saved(put(day('D-1')));
    there.invoices[0]!['Reference'] = 'checked by Sam';
    expect(await books.read({ company, documents: [{ kind: 'takings', id }] })).toMatchObject({ documents: [{ id, kind: 'takings', total: 12_000, tax: 2_000 }] });
  });
  it('a full batch of the longest numbers asks with no address that is too long, and finds them all', async () => {
    const { xero, put, books, there } = made();
    const numbers = Array.from({ length: 25 }, (_, at) => `CREDIT/${'N'.repeat(55)}${String(at).padStart(2, '0')}`);
    for (const number of numbers) await saved(put(credit(number, (await saved(put(doc(`I${number.slice(-2)}`, 100)))).id, 100)));
    const said = await books.find({ company, kind: 'credit', numbers });
    expect('found' in said && said.found.map((one) => one.number).sort()).toEqual(numbers);
    const read = await books.read({ company, documents: there.notes.map((one) => ({ kind: 'credit' as const, id: String(one['CreditNoteID']) })) });
    expect('documents' in read && read.documents).toHaveLength(25);
    for (const kind of ['payment', 'invoice'] as const) expect(await books.find({ company, kind, numbers })).toEqual({ found: [] });
    expect(Math.max(...xero.requests.map((one: FakeRequest) => one.url.href.length))).toBeLessThan(2_000);
  });
});

describe('a customer', () => {
  it('whose contact was merged into another there goes to that one', async () => {
    const { xero, put, there } = made();
    await saved(put(doc('1', 1_000)));
    const other = there.contact({ Name: 'Lind Studio' });
    // Xero: a merged contact is archived and names the one it went into.
    Object.assign(there.contacts[0]!, { ContactStatus: 'ARCHIVED', MergedToContactID: other['ContactID'] });
    for (const [status, said] of [[429, { accountingError: 'RATE_LIMITED', retryAfterMs: 20_000 }], [503, { accountingError: 'UNAVAILABLE' }]] as const) {
      xero.failNext((one) => one.url.pathname.endsWith(String(other['ContactID'])), () => new Response('', { status, headers: { 'retry-after': '20' } }));
      expect(await put(doc('2', 1_000))).toEqual(said);
    }
    const second = await put(doc('2', 1_000));
    expect(second).toMatchObject({ saved: { number: '2' } });
    expect(there.invoices[1]!['Contact']).toMatchObject({ ContactID: other['ContactID'] });
  });
});

describe('an account', () => {
  it('is the same one after its code went to another', async () => {
    const { xero, put, books, there } = made();
    const said = await books.accounts({ company });
    const id = (code: string) => ('accounts' in said ? said.accounts.find((one) => one.code === code)!.id : '');
    const [sales, till] = [id('200'), id('611')];
    const of = (code: string) => xero.organisations[0]!.accounts.find((one) => one.Code === code)!;
    const [first, other] = [of('200'), of('260')];
    Object.assign(first, { Code: '201' });
    Object.assign(other, { Code: '200' });
    const line = { text: 'Work', account: sales, taxCode: 'ZERORATEDOUTPUT', net: 1_000, tax: 0 };
    const on = await saved(put(doc('1', 1_000, { lines: [line] })));
    expect(there.invoices[0]!['LineItems']).toMatchObject([{ AccountCode: '201', AccountID: sales }]);
    await saved(put(doc('P1', 1_000, { kind: 'payment', on: on.id, lines: [], money: [{ account: till, amount: 1_000 }] })));
    expect(there.payments).toMatchObject([{ Account: { Code: '611', AccountID: till } }]);
    Object.assign(first, { Status: 'ARCHIVED' });
    expect(await put(doc('2', 1_000, { lines: [line] }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: sales });
    const gone = '5f0c1a7e-0000-4000-8000-999999999999';
    expect(await put(doc('3', 1_000, { lines: [{ ...line, account: gone }] }))).toEqual({ accountingError: 'NOT_MATCHED', part: 'account', ref: gone });
  });
});

describe('tax that Xero does not take on its line', () => {
  it('goes as two lines with the same sums, and is read back as one day', async () => {
    const { put, books, there } = made();
    const line = (net: number, tax: number) => ({ text: 'Sales', account: '200', taxCode: 'OUTPUT2', net, tax });
    const lines = [line(10_000, 2_000), line(0, 1), line(100, -5), line(-200, 10), line(-100, -20)];
    const [net, tax] = [9_800, 1_986];
    const sent = await saved(put({ ...day('D-1'), lines, net, tax, total: net + tax, money: [{ account: '611', amount: net + tax }] }));
    expect(sent).toMatchObject({ total: net + tax, tax, state: 'live' });
    expect(await books.find({ company, kind: 'takings', numbers: ['D-1'] })).toMatchObject({ found: [{ total: net + tax, tax }] });
    const rows = there.invoices[0]!['LineItems'] as Record<string, unknown>[];
    expect(rows.map((one) => [one['LineAmount'], one['TaxAmount']])).toEqual([[100, 20], [0.01, 0.01], [-0.01, 0], [-0.05, -0.05], [1.05, 0], [0.1, 0.1], [-2.1, 0], [-1, -0.2], [-117.86, 0]]);
  });
});
