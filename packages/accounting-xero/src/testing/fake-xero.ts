/**
 * A STAND-IN FOR XERO, shaped from the answers on Xero's own reference pages
 * (read on 27 December 2026). It is not a recording of a real organisation:
 * what only the real service can prove is on a list of its own.
 *
 * Amounts come as numbers, a yes sometimes as text and a day as `/Date(…)/`,
 * as on those pages.
 */
import { createHash } from 'node:crypto';

import { FakeBooks, Turned, filtered } from './fake-books.ts';

export interface FakeAccount {
  Code?: string;
  Name: string;
  Type: string;
  Status?: string;
  EnablePaymentsToAccount?: boolean;
}
export interface FakeOrganisation {
  tenantId: string;
  tenantType: string;
  Name: string;
  CountryCode: string;
  BaseCurrency: string;
  Version: string;
  IsDemoCompany: boolean;
  ShortCode: string;
  PeriodLockDate?: string;
  EndOfYearLockDate?: string;
  accounts: FakeAccount[];
  taxRates: Record<string, unknown>[];
}
export interface FakeRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

const rate = (Name: string, TaxType: string, percent: string, sells = true, Status = 'ACTIVE') => ({ Name, TaxType, DisplayTaxRate: percent, EffectiveRate: percent, Status, CanApplyToRevenue: String(sells), CanApplyToLiabilities: 'true', CanApplyToExpenses: String(!sells) });
export const dateOf = (day: string): string => `/Date(${String(Date.parse(`${day}T00:00:00Z`))}+0000)/`;
/** Accounts and rates as an organisation in the United Kingdom has them. */
export const british = (): Pick<FakeOrganisation, 'accounts' | 'taxRates'> => ({
  accounts: [
    { Code: '090', Name: 'Business Bank Account', Type: 'BANK' },
    { Code: '200', Name: 'Sales', Type: 'REVENUE' },
    { Code: '260', Name: 'Other Revenue', Type: 'REVENUE' },
    { Code: '270', Name: 'Interest Income', Type: 'OTHERINCOME' },
    { Code: '310', Name: 'Cost of Goods Sold', Type: 'DIRECTCOSTS' },
    { Code: '611', Name: 'Cash in the till', Type: 'CURRENT', EnablePaymentsToAccount: true },
    { Code: '612', Name: 'Cards on their way', Type: 'CURRENT', EnablePaymentsToAccount: true },
    { Code: '620', Name: 'Prepayments', Type: 'CURRENT', EnablePaymentsToAccount: false },
    { Code: '810', Name: 'Gift cards and deposits', Type: 'CURRLIAB' },
    { Code: '960', Name: 'Retained Earnings', Type: 'EQUITY' },
    { Code: '299', Name: 'Old sales', Type: 'REVENUE', Status: 'ARCHIVED' },
    { Name: 'No code', Type: 'CURRENT' },
  ],
  taxRates: [rate('20% (VAT on Income)', 'OUTPUT2', '20.0000'), rate('5% (VAT on Income)', 'RROUTPUT', '5.0000'), rate('Zero Rated Income', 'ZERORATEDOUTPUT', '0.0000'), rate('No VAT', 'NONE', '0.0000'), rate('20% (VAT on Expenses)', 'INPUT2', '20.0000', false), rate('17.5% (VAT on Income)', 'SROUTPUT', '17.5000', true, 'ARCHIVED')],
});
export const DEMO: FakeOrganisation = { tenantId: 'c3d5e782-2153-4cda-bdb4-cec791ceb90d', tenantType: 'ORGANISATION', Name: 'Demo Company (UK)', CountryCode: 'GB', BaseCurrency: 'GBP', Version: 'UK', IsDemoCompany: true, ShortCode: '!23eYt', ...british() };
export const REAL: FakeOrganisation = { tenantId: '70784a63-d24b-46a9-a4db-0e70a274b056', tenantType: 'ORGANISATION', Name: 'Harbour Studio Ltd', CountryCode: 'GB', BaseCurrency: 'GBP', Version: 'UK', IsDemoCompany: false, ShortCode: '!9kPq1', PeriodLockDate: dateOf('2026-03-31'), ...british() };

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });
/** The page of the firewall before Xero, for a text that looks like an attack. */
const DENIED = '<HTML><HEAD>\n<TITLE>Access Denied</TITLE>\n</HEAD><BODY>\n<H1>Access Denied</H1></BODY></HTML>';
const stopped = (request: FakeRequest): boolean => /<script|\.\.\/|drop table|' or '[^']*'='/i.test(`${decodeURIComponent(request.url.search)}${request.body}`);
const forbidden = (): Response => json(403, { Type: null, Title: 'Forbidden', Status: 403, Detail: 'AuthenticationUnsuccessful', Instance: 'c0d9c2b1-0f5c-4a0e-8f0a-2b1f3f4b1c11', Extensions: {} });
const inBase64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/** What somebody allowed on the stand-in's page. The page hands it over as the code itself, so page and service share nothing else. */
export interface Allowed {
  tenants: string[];
  challenge: string;
  redirectUri: string;
  clientId: string;
}
export const codeOf = (allowed: Allowed): string => inBase64(allowed);

export interface FakeXero {
  http: (input: string | URL, init?: RequestInit) => Promise<Response>;
  organisations: FakeOrganisation[];
  requests: FakeRequest[];
  /** Answers the next matching call with this instead. */
  failNext(match: (request: FakeRequest) => boolean, answer: () => Response | Promise<Response>): void;
  /** What an organisation holds, for a test that plays the person there. */
  books(tenantId: string): FakeBooks;
  /** The organisations the sign-in reaches. */
  connected: Set<string>;
}

/** `pair`: the app's own ID and secret; then a sign-in and its token are asked for as well. */
export function createFakeXero(options: { organisations?: FakeOrganisation[]; pair?: { clientId: string; clientSecret: string } } = {}): FakeXero {
  const { pair } = options;
  const organisations = structuredClone(options.organisations ?? [DEMO, REAL]);
  const connected = new Set(pair === undefined ? organisations.map((one) => one.tenantId) : []);
  const requests: FakeRequest[] = [];
  const failures: { match: (request: FakeRequest) => boolean; answer: () => Response | Promise<Response> }[] = [];
  const access = new Set<string>();
  const refresh = new Set<string>();
  let serial = 0;
  const held = new Map<string, FakeBooks>();
  const books = (tenantId: string): FakeBooks => {
    const mine = held.get(tenantId) ?? new FakeBooks(organisations.find((one) => one.tenantId === tenantId)!);
    held.set(tenantId, mine);
    return mine;
  };
  /** An answer kept under its key: the same request again gets it again, a refusal too. */
  const answers = new Map<string, { body: string; status: number; answer: string }>();
  function repeated(request: FakeRequest, make: () => Response): Response | Promise<Response> {
    const key = request.headers.get('idempotency-key');
    if (key === null) return make();
    const before = answers.get(key);
    if (before !== undefined) return before.body === request.body ? new Response(before.answer, { status: before.status, headers: { 'content-type': 'application/json' } }) : json(400, { Type: null, Title: 'BadRequest', Status: 400, Detail: `Idempotency Key: ${key} is used with a different request.`, Instance: 'c0d9c2b1-0f5c-4a0e-8f0a-2b1f3f4b1c11', Extensions: {} });
    const response = make();
    return response.clone().text().then((answer) => { answers.set(key, { body: request.body, status: response.status, answer }); return response; });
  }
  const invalid = (sentence: string): Response => json(400, { ErrorNumber: 10, Type: 'ValidationException', Message: 'A validation exception occurred', Elements: [{ ValidationErrors: [{ Message: sentence }] }] });

  function papers(request: FakeRequest, mine: FakeBooks, rest: string): Response | Promise<Response> | null {
    const [name = '', one, more] = rest.split('/').map(decodeURIComponent);
    const lists: Record<string, { rows: Record<string, unknown>[]; ids: string[]; make: (body: Record<string, unknown>) => Record<string, unknown> }> = {
      Invoices: { rows: mine.invoices, ids: ['InvoiceID', 'InvoiceNumber'], make: (body) => mine.invoice(body) },
      CreditNotes: { rows: mine.notes, ids: ['CreditNoteID', 'CreditNoteNumber'], make: (body) => mine.note(body) },
      Payments: { rows: mine.payments, ids: ['PaymentID'], make: (body) => mine.payment(body) },
      Contacts: { rows: mine.contacts, ids: ['ContactID', 'ContactNumber'], make: (body) => mine.contact(body) },
    };
    const list = lists[name];
    if (list === undefined) return null;
    const said = (rows: readonly Record<string, unknown>[]) => rows.map(({ at: _at, ...row }) => row);
    if (request.method === 'PUT' || (request.method === 'POST' && name === 'Invoices' && one !== undefined)) {
      return repeated(request, () => {
        try {
          const body = JSON.parse(request.body) as Record<string, unknown>;
          if (request.method === 'POST') return json(200, { [name]: said([mine.end(one ?? '', body['Status'])]) });
          return more === 'Allocations' ? json(200, { Allocations: [mine.allocate(one ?? '', body)] }) : json(200, { [name]: said([list.make(body)]) });
        } catch (error) {
          if (error instanceof Turned) return invalid(error.message);
          throw error;
        }
      });
    }
    if (request.method !== 'GET') return new Response(null, { status: 405 });
    if (one !== undefined) {
      const row = list.rows.find((other) => list.ids.some((key) => String(other[key] ?? '') === one));
      return row === undefined ? new Response('The resource you\'re looking for cannot be found', { status: 404 }) : json(200, { [name]: said([row]) });
    }
    const query = request.url.searchParams;
    const among = (key: string, field: (row: Record<string, unknown>) => unknown) => { const asked = query.get(key)?.split(','); return (row: Record<string, unknown>) => asked === undefined || asked.includes(String(field(row))); };
    const since = request.headers.get('if-modified-since');
    // An address that is too long is one Xero does not know.
    if (request.url.href.length > 2_048) return new Response('The resource you\'re looking for cannot be found', { status: 404 });
    let some: Record<string, unknown>[];
    try {
      some = filtered(list.rows, query.get('where'));
    } catch (error) {
      if (error instanceof Turned) return json(400, { ErrorNumber: 16, Type: 'QueryParseException', Message: error.message });
      throw error;
    }
    const rows = some
      .filter(among('IDs', (row) => row[list.ids[0]!]))
      .filter(among('InvoiceNumbers', (row) => row['InvoiceNumber']))
      .filter(among('ContactIDs', (row) => (row['Contact'] as Record<string, unknown>)['ContactID']))
      .filter(among('Statuses', (row) => row['Status']))
      .filter((row) => since === null || Number(row['at']) >= Date.parse(`${since}Z`));
    if (!query.has('page')) return json(200, { [name]: said(rows).map(({ LineItems: _lines, ...row }) => row) });
    const [page, pageSize] = [Number(query.get('page')), Number(query.get('pageSize') ?? 100)];
    return json(200, { pagination: { page, pageSize, pageCount: Math.ceil(rows.length / pageSize), itemCount: rows.length }, [name]: said(rows.slice((page - 1) * pageSize, page * pageSize)) });
  }

  const tokens = (clientId: string): Response => {
    serial += 1;
    const [access_token, refresh_token] = [`stand-in-access-${String(serial)}`, `stand-in-refresh-${String(serial)}`];
    access.add(access_token);
    refresh.add(refresh_token);
    const id_token = `${inBase64({ alg: 'none' })}.${inBase64({ iss: 'https://identity.xero.com', aud: clientId, sub: 'db0afd1e4a6c5b5d9a6d1e2f3a4b5c6d', email: 'maya@corner-cafe.test', xero_userid: '1945393b-6eb7-4143-b083-7ab26cd7690b' })}.`;
    return json(200, { id_token, access_token, expires_in: 1800, token_type: 'Bearer', refresh_token, scope: 'openid email accounting.invoices accounting.payments accounting.contacts accounting.settings.read offline_access' });
  };
  function identity(request: FakeRequest): Response {
    if (request.url.pathname === '/connect/revocation') return new Response(null, { status: 200 });
    const form = new URLSearchParams(request.body);
    if (form.get('client_id') !== pair?.clientId || form.get('client_secret') !== pair?.clientSecret) return json(400, { error: 'invalid_client' });
    if (form.get('grant_type') === 'refresh_token') {
      const held = form.get('refresh_token') ?? '';
      if (!refresh.delete(held)) return json(400, { error: 'invalid_grant' });
      return tokens(form.get('client_id')!);
    }
    let allowed: Allowed;
    try {
      allowed = JSON.parse(Buffer.from(form.get('code') ?? '', 'base64url').toString()) as Allowed;
    } catch {
      return json(400, { error: 'invalid_grant' });
    }
    const challenge = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
    if (allowed.challenge !== challenge || allowed.redirectUri !== form.get('redirect_uri') || allowed.clientId !== form.get('client_id')) return json(400, { error: 'invalid_grant' });
    for (const one of allowed.tenants) connected.add(one);
    return tokens(allowed.clientId);
  }

  function api(request: FakeRequest): Response | Promise<Response> {
    if (pair !== undefined && !access.has((request.headers.get('authorization') ?? '').replace(/^Bearer /, ''))) return json(401, { Title: 'Unauthorized', Status: 401, Detail: 'TokenInvalidSignature' });
    if (request.url.pathname === '/connections')
      return json(200, organisations.filter((one) => connected.has(one.tenantId)).map((one, at) => ({ id: `e1eede29-f875-4a5d-8470-17f6a29a88b${String(at)}`, authEventId: 'd99ecdfe-391d-43d2-b834-17636ba90e8d', tenantId: one.tenantId, tenantType: one.tenantType, tenantName: one.Name, createdDateUtc: '2026-12-27T21:40:30.1833130', updatedDateUtc: '2026-12-27T21:40:30.1833130' })));
    const mine = organisations.find((one) => one.tenantId === request.headers.get('xero-tenant-id'));
    if (mine === undefined || !connected.has(mine.tenantId)) return forbidden();
    const { accounts, taxRates, tenantId, tenantType: _type, ...organisation } = mine;
    const rest = request.url.pathname.replace('/api.xro/2.0/', '');
    if (rest === 'Organisation') return json(200, { Id: '1', Status: 'OK', Organisations: [{ ...organisation, OrganisationID: tenantId, OrganisationStatus: 'ACTIVE' }] });
    if (rest === 'Accounts') return json(200, { Accounts: accounts.map((one, at) => ({ AccountID: `ebd06280-af70-4bed-97c6-7451a454ad${String(10 + at)}`, Status: 'ACTIVE', EnablePaymentsToAccount: false, ...one })) });
    if (rest === 'TaxRates') return json(200, { TaxRates: taxRates });
    return papers(request, books(tenantId), rest) ?? new Response('The resource you\'re looking for cannot be found', { status: 404 });
  }

  return {
    books,
    organisations,
    requests,
    connected,
    failNext: (match, answer) => void failures.push({ match, answer }),
    async http(input, init = {}) {
      const request: FakeRequest = { method: init.method ?? 'GET', url: new URL(input), headers: new Headers(init.headers), body: typeof init.body === 'string' ? init.body : '' };
      requests.push(request);
      const at = failures.findIndex((one) => one.match(request));
      if (at >= 0) return failures.splice(at, 1)[0]!.answer();
      if (request.url.host === 'api.xero.com' && stopped(request)) return new Response(DENIED, { status: 403, headers: { 'content-type': 'text/html' } });
      return request.url.host === 'identity.xero.com' ? identity(request) : request.url.host === 'api.xero.com' ? api(request) : new Response(null, { status: 404 });
    },
  };
}
