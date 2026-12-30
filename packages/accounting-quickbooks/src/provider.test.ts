import { describe, expect, it } from 'vitest';

import { createAccountingProvider } from './provider.ts';
import { AMERICAN, BRITISH, createFakeQuickBooks, fault, type FakeRequest } from './testing/fake-quickbooks.ts';
import { accountOf, countryOf, dayOf } from './wire.ts';

const made = (subject = BRITISH.realm) => {
  const quickbooks = createFakeQuickBooks();
  return { quickbooks, books: createAccountingProvider({ http: quickbooks.http, subject, signal: new AbortController().signal }) };
};
const about = (list: string) => (request: FakeRequest) => (request.url.searchParams.get('query') ?? request.url.pathname).includes(list);
const company = BRITISH.realm;
const gone = { accountingError: 'COMPANY_MISSING' };

describe('the company', () => {
  it('is the one the sign-in names, with its country and currency', async () => {
    const { quickbooks, books } = made();
    expect(await books.companies()).toEqual({ companies: [{ id: company, name: 'Sandbox Company_GB_1', country: 'GB', currency: 'GBP' }] });
    expect(quickbooks.requests.map((one) => one.url.pathname)).toEqual([`/v3/company/${company}/companyinfo/${company}`, `/v3/company/${company}/preferences`]);
    expect(quickbooks.requests.every((one) => one.headers.get('accept') === 'application/json' && one.url.searchParams.get('minorversion') === '75')).toBe(true);
    expect(await made(AMERICAN.realm).books.companies()).toMatchObject({ companies: [{ country: 'US', currency: 'USD' }] });
  });
  it('is no other, and another is not even asked for', async () => {
    const { quickbooks, books } = made();
    expect(await books.accounts({ company: AMERICAN.realm })).toEqual(gone);
    expect(await books.closedUntil({ company: 'corner-cafe' })).toEqual(gone);
    expect(await made('somebody@example.test').books.companies()).toEqual(gone);
    expect(quickbooks.requests).toEqual([]);
  });
  it('says its country in either way of writing it', () => {
    expect(['US', 'USA', 'UK', 'GB', 'Canada', null].map(countryOf)).toEqual(['US', 'US', 'GB', 'GB', null, null]);
  });
});

describe('the accounts and codes', () => {
  it('leave out the bank, the customers\' account and what QuickBooks books on by itself', async () => {
    const said = await made().books.accounts({ company });
    if (!('accounts' in said)) throw new Error('refused');
    expect(said.accounts.map((one) => [one.id, one.use, one.active])).toEqual([['79', 'sales', true], ['80', 'sales', true], ['82', 'income', true], ['4', 'money', true], ['91', 'money', true], ['92', 'money', true], ['93', 'money', true], ['94', 'debt', true], ['98', 'cost', true], ['99', 'sales', false]]);
    expect(said.accounts.slice(0, 2).map((one) => [one.code, one.name])).toEqual([['200', 'Sales'], [null, 'Sales:Workshops']]);
    expect(accountOf({ Id: '1', Name: 'A\u0000b', AccountType: 'Income' })).toMatchObject({ name: 'A b', use: 'sales' });
  });
  it('are the codes a sale can have, in hundredths of a percent', async () => {
    const said = await made().books.taxCodes({ company });
    expect('taxCodes' in said && said.taxCodes.map((one) => [one.id, one.rateBp, one.active])).toEqual([['2', 0, true], ['3', 2000, true], ['4', 500, true], ['5', 0, true], ['9', 0, true]]);
  });
  it('are whole groups of rates in the United States, without its two words for taxed and not', async () => {
    const said = await made(AMERICAN.realm).books.taxCodes({ company: AMERICAN.realm });
    expect('taxCodes' in said && said.taxCodes.map((one) => [one.id, one.name, one.rateBp])).toEqual([['NON', 'No sales tax', 0], ['3', 'Tucson', 910], ['2', 'California', 800]]);
  });
  it('are one of our own where tax is not set up: no tax', async () => {
    const [british, american] = [made(), made(AMERICAN.realm)];
    for (const { quickbooks } of [british, american]) for (const one of quickbooks.companies) one.taxes = false;
    expect(await british.books.taxCodes({ company })).toEqual({ taxCodes: [{ id: 'No tax', name: 'No tax', rateBp: 0, active: true }] });
    expect(await american.books.taxCodes({ company: AMERICAN.realm })).toEqual({ taxCodes: [{ id: 'NON', name: 'No sales tax', rateBp: 0, active: true }] });
  });
  it('leave out a sales tax of 0 % in the United States: "no sales tax" is on the line there', async () => {
    const { quickbooks, books } = made(AMERICAN.realm);
    quickbooks.companies[1]!.rates.find((one) => one['Id'] === '3')!['RateValue'] = 0;
    const said = await books.taxCodes({ company: AMERICAN.realm });
    expect('taxCodes' in said && said.taxCodes.map((one) => one.id)).toEqual(['NON', '3']);
  });
  it('have no rate where it is finer than can be compared', async () => {
    const { quickbooks, books } = made();
    quickbooks.companies[0]!.rates.find((one) => one['Id'] === '6')!['RateValue'] = 8.875;
    const said = await books.taxCodes({ company });
    expect('taxCodes' in said && said.taxCodes.find((one) => one.id === '4')).toMatchObject({ rateBp: null, active: true });
  });
});

describe('the closed months', () => {
  it('end with the closing date somebody set', async () => {
    const { quickbooks, books } = made();
    expect(await books.closedUntil({ company })).toEqual({ known: true, day: null });
    quickbooks.companies[0]!.closed = '2026-03-31';
    expect(await books.closedUntil({ company })).toEqual({ known: true, day: '2026-03-31' });
    expect([dayOf('2026-03-31'), dayOf('2026-03-31T00:00:00-07:00'), dayOf('31/03/2026'), dayOf('')]).toEqual(['2026-03-31', '2026-03-31', null, null]);
  });
});

describe('a refusal', () => {
  const answers: [string, () => Response | Promise<Response>, unknown][] = [
    ['too many calls', () => fault(429, '3001', 'ThrottleExceeded'), { accountingError: 'RATE_LIMITED', retryAfterMs: 60_000 }],
    ['too many calls, with a time', () => new Response('', { status: 429, headers: { 'retry-after': '37' } }), { accountingError: 'RATE_LIMITED', retryAfterMs: 37_000 }],
    ['a sign-in that ended', () => Response.json({ fault: { error: [{ code: '3200' }], type: 'AUTHENTICATION' } }, { status: 401 }), { accountingError: 'UNAUTHORIZED' }],
    ['somebody who is no administrator any more', () => fault(401, '120', 'AuthorizationFailure'), { accountingError: 'PERMISSION_MISSING' }],
    ['a company this sign-in does not open', () => Response.json({ fault: { error: [{ code: '3100' }] } }, { status: 403 }), { accountingError: 'PERMISSION_MISSING' }],
    ['a subscription that ended', () => fault(400, '6190', 'Invalid Company Status'), { accountingError: 'PERMISSION_MISSING' }],
    ['a page of something in front of Intuit', () => new Response('<html>Forbidden</html>', { status: 403 }), { accountingError: 'REFUSED' }],
    ['a company that is locked for a while', () => fault(400, '140', 'Company locked'), { accountingError: 'UNAVAILABLE' }],
    ['a fault that came as a good answer', () => fault(200, '10000', 'An application error has occurred'), { accountingError: 'UNAVAILABLE' }],
    ['a question it does not take', () => fault(400, '4000', 'Error parsing query'), { accountingError: 'REFUSED' }],
    ['a page instead of an answer', () => new Response('<html>'), { accountingError: 'UNAVAILABLE' }],
    ['an answer without the list', () => Response.json({ time: 'now' }), { accountingError: 'UNAVAILABLE' }],
    ['a service that is down', () => new Response('', { status: 503 }), { accountingError: 'UNAVAILABLE' }],
    ['no answer', () => Promise.reject(new Error('gone')), { accountingError: 'UNAVAILABLE' }],
  ];
  it.each(answers)('of %s says so, and carries no word of Intuit', async (_name, answer, expected) => {
    const { quickbooks, books } = made();
    quickbooks.failNext(about('FROM Account'), answer);
    expect(await books.accounts({ company })).toEqual(expected);
  });
});

describe('the page of a document', () => {
  it('is the one for its sort', () => {
    const { books } = made();
    const link = (id: string) => books.link({ company, kind: 'invoice', id });
    expect(['Invoice-145', 'SalesReceipt-37', 'CreditMemo-9', 'Payment-12'].map(link)).toEqual(['invoice?txnId=145', 'salesreceipt?txnId=37', 'creditmemo?txnId=9', 'recvpayment?txnId=12'].map((page) => `https://app.qbo.intuit.com/app/${page}`));
    expect(['145', 'Bill-1', 'Invoice-1-2', 'Invoice-x'].map(link)).toEqual([null, null, null, null]);
  });
});
