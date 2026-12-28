import { describe, expect, it } from 'vitest';

import { createAccountingProvider } from './provider.ts';
import { createFakeXero, dateOf, DEMO, REAL, type FakeRequest } from './testing/fake-xero.ts';
import { accountOf, dayOf, taxCodeOf } from './wire.ts';

const made = (options?: Parameters<typeof createFakeXero>[0]) => {
  const xero = createFakeXero(options);
  return { xero, books: createAccountingProvider({ http: xero.http, subject: 'somebody', signal: new AbortController().signal }) };
};
const about = (part: string) => (request: FakeRequest) => request.url.pathname.endsWith(part);
const company = DEMO.tenantId;

describe('the organisations', () => {
  it('are those somebody chose, with their country and currency', async () => {
    const { xero, books } = made({ organisations: [DEMO, REAL, { ...REAL, tenantId: 'e0da6937-de07-4a14-adee-37abfac298ce', tenantType: 'PRACTICEMANAGER', Name: 'A practice' }] });
    expect(await books.companies()).toEqual({ companies: [{ id: DEMO.tenantId, name: 'Demo Company (UK)', country: 'GB', currency: 'GBP' }, { id: REAL.tenantId, name: 'Harbour Studio Ltd', country: 'GB', currency: 'GBP' }] });
    expect(xero.requests.map((one) => one.headers.get('xero-tenant-id'))).toEqual([null, DEMO.tenantId, REAL.tenantId]);
    expect(xero.requests.every((one) => one.headers.get('accept') === 'application/json')).toBe(true);
  });
  it('leave out one that may not be reached any more, and are none where none was chosen', async () => {
    const { xero, books } = made();
    xero.failNext(about('/Organisation'), () => Response.json({ Title: 'Forbidden', Status: 403, Detail: 'AuthenticationUnsuccessful' }, { status: 403 }));
    expect(await books.companies()).toMatchObject({ companies: [{ name: 'Harbour Studio Ltd' }] });
    xero.connected.clear();
    expect(await books.companies()).toEqual({ companies: [] });
  });
  it('are never a part of them: one that did not answer is an error', async () => {
    const { xero, books } = made();
    xero.failNext(about('/Organisation'), () => new Response('The Organisation is offline', { status: 503 }));
    expect(await books.companies()).toEqual({ accountingError: 'UNAVAILABLE' });
  });
});

describe('the accounts and rates', () => {
  it('come under their codes, without a bank account and one that has no code', async () => {
    const { books } = made();
    const said = await books.accounts({ company });
    if (!('accounts' in said)) throw new Error('refused');
    expect(said.accounts.map((one) => [one.code, one.use, one.active])).toEqual([['200', 'sales', true], ['260', 'sales', true], ['270', 'income', true], ['310', 'cost', true], ['611', 'money', true], ['612', 'money', true], ['620', 'other', true], ['810', 'debt', true], ['960', 'other', true], ['299', 'sales', false]]);
  });
  it('are the rates sales can have, in hundredths of a percent', async () => {
    const { books } = made();
    const said = await books.taxCodes({ company });
    if (!('taxCodes' in said)) throw new Error('refused');
    expect(said.taxCodes.map((one) => [one.id, one.rateBp, one.active])).toEqual([['OUTPUT2', 2000, true], ['RROUTPUT', 500, true], ['ZERORATEDOUTPUT', 0, true], ['NONE', 0, true], ['SROUTPUT', 1750, false]]);
  });
  it('read a number or a text, and no rate that is finer than can be compared', () => {
    const of = (EffectiveRate: unknown) => taxCodeOf({ TaxType: 'TAX001', Name: 'City', CanApplyToRevenue: true, EffectiveRate })?.rateBp;
    expect([of(8.25), of('8.2500'), of('8.875'), of('no'), of(null), of(-1)]).toEqual([825, 825, null, null, null, null]);
    expect(accountOf({ Code: '1', Type: 'CURRENT', Name: 'A\u0000b', EnablePaymentsToAccount: 'true' })).toMatchObject({ name: 'A b', use: 'money' });
  });
});

describe('the closed months', () => {
  it('end with the later of the two dates', async () => {
    const { xero, books } = made();
    expect(await books.closedUntil({ company })).toEqual({ known: true, day: null });
    expect(await books.closedUntil({ company: REAL.tenantId })).toEqual({ known: true, day: '2026-03-31' });
    xero.organisations[1]!.EndOfYearLockDate = dateOf('2026-06-30');
    expect(await books.closedUntil({ company: REAL.tenantId })).toEqual({ known: true, day: '2026-06-30' });
  });
  it('are read from either way of writing a day', () => {
    expect([dayOf('/Date(1254268800000+0000)/'), dayOf('/Date(1488338543217)/'), dayOf('2026-03-31T00:00:00'), dayOf('31/03/2026'), dayOf(7)]).toEqual(['2009-09-30', '2017-03-01', '2026-03-31', null, null]);
  });
});

describe('a refusal', () => {
  const answers: [string, () => Response | Promise<Response>, unknown][] = [
    ['too many calls', () => new Response('', { status: 429, headers: { 'retry-after': '37', 'x-rate-limit-problem': 'minute' } }), { accountingError: 'RATE_LIMITED', retryAfterMs: 37_000 }],
    ['too many for today', () => new Response('', { status: 429, headers: { 'retry-after': '999999' } }), { accountingError: 'RATE_LIMITED', retryAfterMs: 86_400_000 }],
    ['a sign-in that ended', () => Response.json({ Detail: 'TokenExpired' }, { status: 401 }), { accountingError: 'UNAUTHORIZED' }],
    ['a permission not given', () => new Response('', { status: 401, headers: { 'www-authenticate': 'Bearer error="insufficient_scope"' } }), { accountingError: 'PERMISSION_MISSING' }],
    ['an organisation taken away', () => Response.json({ Detail: 'AuthenticationUnsuccessful' }, { status: 403 }), { accountingError: 'COMPANY_MISSING' }],
    ['a user without the right', () => Response.json({ Detail: 'Somebody Else may not do this' }, { status: 403 }), { accountingError: 'PERMISSION_MISSING' }],
    ['the firewall before Xero', () => new Response('<HTML><TITLE>Access Denied</TITLE></HTML>', { status: 403, headers: { 'content-type': 'text/html' } }), { accountingError: 'UNAVAILABLE' }],
    ['a page instead of an answer', () => new Response('<html>'), { accountingError: 'UNAVAILABLE' }],
    ['an answer without the list', () => Response.json({ Status: 'OK' }), { accountingError: 'UNAVAILABLE' }],
    ['no answer', () => Promise.reject(new Error('gone')), { accountingError: 'UNAVAILABLE' }],
  ];
  it.each(answers)('of %s says so, and carries no word of Xero', async (_name, answer, expected) => {
    const { xero, books } = made();
    xero.failNext(about('/Accounts'), answer);
    expect(await books.accounts({ company })).toEqual(expected);
  });
  it('comes for a company that is no id before anything is asked', async () => {
    const { xero, books } = made();
    expect(await books.accounts({ company: 'corner-cafe' })).toEqual({ accountingError: 'COMPANY_MISSING' });
    expect(xero.requests).toEqual([]);
  });
});
