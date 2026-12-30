/**
 * A STAND-IN FOR QUICKBOOKS ONLINE, shaped from the answers on Intuit's own
 * reference pages (read on 27 December 2026). It is not a recording of a real
 * company: what only the real service can prove is on a list of its own.
 */
import { createHash } from 'node:crypto';

import { FakeBooks, Turned, answered, type Form, type Row } from './fake-books.ts';

export interface FakeCompany {
  realm: string;
  name: string;
  country: string;
  home: string;
  accounts: Row[];
  codes: Row[];
  rates: Row[];
  ownNumbers: boolean;
  warns: boolean;
  taxes: boolean;
  /** `stubborn`: tax is worked out there whatever the document says. */
  automatic?: 'honours' | 'stubborn';
  currencies?: boolean;
  exchange?: Row[];
  closed?: string;
  /** Names a customer cannot have any more. */
  suppliers?: string[];
}
export interface FakeRequest {
  method: string;
  url: URL;
  headers: Headers;
  body: string;
}

const account = (Id: string, Name: string, AccountType: string, AccountSubType: string, more: Row = {}): Row => ({ Id, Name, FullyQualifiedName: Name, AccountType, AccountSubType, Active: true, SubAccount: false, CurrentBalance: 0, domain: 'QBO', sparse: false, SyncToken: '0', MetaData: { CreateTime: '2026-01-02T09:00:00-00:00', LastUpdatedTime: '2026-01-02T09:00:00-00:00' }, ...more });
const accounts = (): Row[] => [
  account('35', 'Current account', 'Bank', 'Checking'),
  account('79', 'Sales', 'Income', 'SalesOfProductIncome', { AcctNum: '200' }),
  account('80', 'Workshops', 'Income', 'ServiceFeeIncome', { FullyQualifiedName: 'Sales:Workshops', SubAccount: true }),
  account('82', 'Interest earned', 'Other Income', 'InterestEarned'),
  account('4', 'Undeposited Funds', 'Other Current Asset', 'UndepositedFunds'),
  account('91', 'Cash in the till', 'Other Current Asset', 'OtherCurrentAssets'),
  account('92', 'Cards on their way', 'Other Current Asset', 'OtherCurrentAssets'),
  account('93', 'Petty cash', 'Bank', 'CashOnHand'),
  account('94', 'Gift cards out there', 'Other Current Liability', 'OtherCurrentLiabilities'),
  account('95', 'Accounts Receivable (A/R)', 'Accounts Receivable', 'AccountsReceivable'),
  account('96', 'VAT Control', 'Other Current Liability', 'GlobalTaxPayable'),
  account('97', 'Stock', 'Other Current Asset', 'Inventory'),
  account('98', 'Till differences', 'Expense', 'OtherMiscellaneousServiceCost'),
  account('99', 'Old sales', 'Income', 'SalesOfProductIncome', { Active: false }),
];
const rate = (Id: string, Name: string, RateValue: number, DisplayType = 'NeverDisplay'): Row => ({ Id, Name, RateValue, DisplayType, Active: true, SpecialTaxType: 'NONE' });
const code = (Id: string, Name: string, sale: string[], bought: string[] = [], more: Row = {}): Row => {
  const list = (ids: string[]) => ({ TaxRateDetail: ids.map((value, TaxOrder) => ({ TaxRateRef: { value }, TaxTypeApplicable: 'TaxOnAmount', TaxOrder })) });
  return { Id, Name, Description: Name, Active: true, Hidden: false, Taxable: true, TaxGroup: true, SalesTaxRateList: list(sale), PurchaseTaxRateList: list(bought), ...more };
};
export const BRITISH: FakeCompany = {
  realm: '9130347957983546',
  name: 'Sandbox Company_GB_1',
  country: 'GB',
  home: 'GBP',
  accounts: accounts(),
  rates: [rate('2', 'Exempt (Sales)', 0), rate('4', 'Standard (Sales)', 20), rate('6', 'Reduced (Sales)', 5), rate('8', 'Zero (Sales)', 0), rate('10', 'No VAT (Sales)', 0), rate('5', 'Standard (Purchases)', 20)],
  codes: [code('2', 'Exempt', ['2']), code('3', '20.0% S', ['4'], ['5']), code('4', '5.0% R', ['6']), code('5', '0.0% Z', ['8']), code('9', 'No VAT', ['10']), code('11', '20.0% RC', [], ['5']), code('12', '17.5% S', ['4'], [], { Active: false })],
  ownNumbers: true,
  warns: true,
  taxes: true,
};
export const AMERICAN: FakeCompany = {
  ...BRITISH,
  realm: '4620816365291273940',
  name: 'Sandbox Company_US_1',
  country: 'US',
  home: 'USD',
  rates: [rate('1', 'AZ State tax', 7.1, 'ReadOnly'), rate('2', 'Tucson City', 2, 'ReadOnly'), rate('3', 'California', 8, 'ReadOnly')],
  codes: [{ Id: 'TAX', Name: 'TAX', TaxGroup: false, Taxable: true }, { Id: 'NON', Name: 'NON', TaxGroup: false, Taxable: false }, { Id: 'CustomSalesTax', Name: 'CustomSalesTax', TaxGroup: true, Taxable: true }, code('3', 'Tucson', ['1', '2']), code('2', 'California', ['3'])],
  automatic: 'honours',
};
/** A city whose sales tax is finer than hundredths of a percent. */
export const NEW_YORK: FakeCompany = { ...AMERICAN, rates: [rate('7', 'New York City', 8.875, 'ReadOnly')], codes: [...AMERICAN.codes.slice(0, 3), code('7', 'New York City', ['7'])] };

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json;charset=UTF-8', intuit_tid: '1-68a5-stand-in', ...headers } });
export const fault = (status: number, code: string, Message: string, type = 'ValidationFault'): Response => json(status, { Fault: { Error: [{ Message, Detail: `${Message} : Maya Lind`, code, element: '' }], type }, time: '2026-12-27T10:00:00.000-08:00' });
const inBase64 = (value: unknown): string => Buffer.from(JSON.stringify(value)).toString('base64url');

/** What somebody allowed on the stand-in's page. The page hands it over as the code itself, so page and service share nothing else. */
export interface Allowed {
  realm: string;
  challenge: string;
  redirectUri: string;
  clientId: string;
}
export const codeOf = (allowed: Allowed): string => inBase64(allowed);

export interface FakeQuickBooks {
  http: (input: string | URL, init?: RequestInit) => Promise<Response>;
  companies: FakeCompany[];
  requests: FakeRequest[];
  /** Answers the next matching call with this instead. */
  failNext(match: (request: FakeRequest) => boolean, answer: () => Response | Promise<Response>): void;
  /** What a company holds, for a test that plays the person there. */
  books(realm: string): FakeBooks;
}
export const API_HOSTS: readonly string[] = ['quickbooks.api.intuit.com', 'sandbox-quickbooks.api.intuit.com'];
const TOKENS = 'oauth.platform.intuit.com';

/** `pair`: the app's own ID and secret; then a sign-in and its token are asked for as well. */
export function createFakeQuickBooks(options: { companies?: FakeCompany[]; pair?: { clientId: string; clientSecret: string } } = {}): FakeQuickBooks {
  const { pair } = options;
  const companies = structuredClone(options.companies ?? [BRITISH, AMERICAN]);
  const requests: FakeRequest[] = [];
  const failures: { match: (request: FakeRequest) => boolean; answer: () => Response | Promise<Response> }[] = [];
  /** Which company a token opens. */
  const access = new Map<string, string>();
  const refresh = new Map<string, string>();
  let serial = 0;
  const held = new Map<string, FakeBooks>();
  const books = (realm: string): FakeBooks => {
    const mine = held.get(realm) ?? new FakeBooks(companies.find((one) => one.realm === realm)!);
    held.set(realm, mine);
    return mine;
  };
  /** An answer kept under its key: the same request again gets it again. */
  const answers = new Map<string, { status: number; answer: string }>();

  /** What a person, or a script that plays one, does there and this add-on never does. */
  function changed(realm: string, entity: Form, request: FakeRequest): Response {
    const mine = books(realm);
    const { Id, SyncToken } = JSON.parse(request.body) as Row;
    const row = mine.row(entity, String(Id));
    if (row === undefined) return fault(400, '610', 'Object Not Found');
    if (row['SyncToken'] !== SyncToken) return fault(400, '5010', 'Stale Object Error');
    const operation = request.url.searchParams.get('operation');
    if (operation === 'update' && !request.url.searchParams.has('include')) {
      try {
        return json(200, { [entity]: mine.update(entity, row, JSON.parse(request.body) as Row), time: '2026-12-27T10:00:00.000-08:00' });
      } catch (error) {
        if (error instanceof Turned) return fault(400, error.code, error.message);
        throw error;
      }
    }
    const deletes = operation === 'delete';
    if (deletes && entity in { Customer: 1 }) return fault(400, '500', 'Unsupported Operation');
    if (deletes) mine.remove(entity, String(Id));
    else mine.void(entity, String(Id));
    return json(200, { [entity]: deletes ? { Id, status: 'Deleted', domain: 'QBO' } : row, time: '2026-12-27T10:00:00.000-08:00' });
  }
  function create(realm: string, name: string, request: FakeRequest): Response | Promise<Response> {
    const entity = { invoice: 'Invoice', salesreceipt: 'SalesReceipt', creditmemo: 'CreditMemo', payment: 'Payment', customer: 'Customer', item: 'Item', vendor: 'Vendor' }[name];
    if (request.url.searchParams.has('operation')) return changed(realm, entity as Form, request);
    const key = request.url.searchParams.get('requestid');
    if (key === null || key.length > 50) return fault(400, '2130', 'Invalid Request Id Format');
    const before = answers.get(`${realm} ${key}`);
    if (before !== undefined) return new Response(before.answer, { status: before.status, headers: { 'content-type': 'application/json' } });
    const mine = books(realm);
    const body = JSON.parse(request.body) as Row;
    let response: Response;
    try {
      if (entity === undefined || body['Id'] !== undefined) return fault(400, '500', 'Unsupported Operation');
      const row = entity === 'Customer' ? mine.customer(body) : entity === 'Vendor' ? mine.supplier(body) : entity === 'Item' ? mine.item(body) : entity === 'Payment' ? mine.payment(body) : mine.form(entity as 'Invoice', body);
      response = json(200, { [entity]: row, time: '2026-12-27T10:00:00.000-08:00' });
    } catch (error) {
      if (!(error instanceof Turned)) throw error;
      response = fault(400, error.code, error.message);
    }
    return response.clone().text().then((answer) => { answers.set(`${realm} ${key}`, { status: response.status, answer }); return response; });
  }

  function api(request: FakeRequest): Response | Promise<Response> {
    const [, version, word, realm = '', name = '', id] = request.url.pathname.split('/');
    const opens = access.get((request.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
    if (pair !== undefined && opens === undefined) return json(401, { warnings: null, intuitObject: null, fault: { error: [{ message: 'message=AuthenticationFailed; errorCode=003200; statusCode=401', detail: 'Token expired', code: '3200', element: null }], type: 'AUTHENTICATION' } });
    const mine = companies.find((one) => one.realm === realm);
    if (version !== 'v3' || word !== 'company' || mine === undefined || (pair !== undefined && opens !== realm)) return json(403, { fault: { error: [{ message: 'message=ApplicationAuthorizationFailed; errorCode=003100; statusCode=403', code: '3100' }], type: 'AUTHORIZATION' } });
    if (request.url.searchParams.get('minorversion') !== '75') return fault(400, '2010', 'Request has invalid or unsupported property');
    if (request.method === 'POST') return create(realm, name, request);
    if (name === 'companyinfo' && id === realm) return json(200, { CompanyInfo: { Id: '1', CompanyName: mine.name, LegalName: mine.name, Country: mine.country, domain: 'QBO', sparse: false, SyncToken: '4', NameValue: [{ Name: 'OfferingSku', Value: 'QuickBooks Online Plus' }] }, time: '2026-12-27T10:00:00.000-08:00' });
    if (name === 'preferences')
      return json(200, { Preferences: { Id: '1', domain: 'QBO', SyncToken: '6', AccountingInfoPrefs: { UseAccountNumbers: true, ...(mine.closed === undefined ? {} : { BookCloseDate: mine.closed }) }, SalesFormsPrefs: { CustomTxnNumbers: mine.ownNumbers, AutoApplyCredit: false }, TaxPrefs: { UsingSalesTax: mine.taxes, ...(mine.country === 'US' ? { PartnerTaxEnabled: mine.automatic !== undefined } : {}) }, CurrencyPrefs: { HomeCurrency: { value: mine.home }, MultiCurrencyEnabled: mine.currencies === true } }, time: '2026-12-27T10:00:00.000-08:00' });
    const one = (Object.keys(books(realm).lists) as Form[]).find((entity) => entity.toLowerCase() === name);
    if (one !== undefined) {
      const row = books(realm).row(one, id);
      return row === undefined ? fault(400, '610', 'Object Not Found') : json(200, { [one]: row, time: '2026-12-27T10:00:00.000-08:00' });
    }
    if (name !== 'query') return json(404, {});
    const { list, rows, start } = answered({ ...books(realm).lists, Account: mine.accounts, TaxCode: mine.codes, TaxRate: mine.rates, ExchangeRate: mine.exchange ?? [] }, request.url.searchParams.get('query') ?? '');
    return json(200, { QueryResponse: rows.length === 0 ? {} : { [list]: rows, startPosition: start, maxResults: rows.length }, time: '2026-12-27T10:00:00.000-08:00' });
  }

  const tokens = (clientId: string, realm: string): Response => {
    serial += 1;
    const [access_token, refresh_token] = [`stand-in-access-${String(serial)}`, `stand-in-refresh-${String(serial)}`];
    access.set(access_token, realm);
    refresh.set(refresh_token, realm);
    const now = Math.floor(Date.now() / 1000);
    const id_token = `${inBase64({ kid: 'stand-in', alg: 'RS256' })}.${inBase64({ sub: '19e3a8d0-6a7e-4a6e-9d2f-1f4b5c6d7e8f', aud: [clientId], realmid: realm, auth_time: now, iss: 'https://oauth.platform.intuit.com/op/v1', exp: now + 3600, iat: now })}.`;
    // No list of rights comes with it.
    return json(200, { token_type: 'bearer', access_token, refresh_token, id_token, expires_in: 3600, x_refresh_token_expires_in: 8_640_000 });
  };
  function identity(request: FakeRequest): Response {
    const form = new URLSearchParams(request.body);
    if (form.get('client_id') !== pair?.clientId || form.get('client_secret') !== pair?.clientSecret) return json(401, { error: 'invalid_client' });
    if (form.get('grant_type') === 'refresh_token') {
      const old = form.get('refresh_token') ?? '';
      const realm = refresh.get(old);
      refresh.delete(old);
      return realm === undefined ? json(400, { error: 'invalid_grant', error_description: 'Incorrect or invalid refresh token' }) : tokens(form.get('client_id')!, realm);
    }
    let allowed: Allowed;
    try {
      allowed = JSON.parse(Buffer.from(form.get('code') ?? '', 'base64url').toString()) as Allowed;
    } catch {
      return json(400, { error: 'invalid_grant' });
    }
    const challenge = createHash('sha256').update(form.get('code_verifier') ?? '').digest('base64url');
    if (allowed.challenge !== challenge || allowed.redirectUri !== form.get('redirect_uri') || allowed.clientId !== form.get('client_id')) return json(400, { error: 'invalid_grant' });
    return tokens(allowed.clientId, allowed.realm);
  }

  return {
    books,
    companies,
    requests,
    failNext: (match, answer) => void failures.push({ match, answer }),
    async http(input, init = {}) {
      const request: FakeRequest = { method: init.method ?? 'GET', url: new URL(input), headers: new Headers(init.headers), body: typeof init.body === 'string' ? init.body : '' };
      requests.push(request);
      const at = failures.findIndex((one) => one.match(request));
      if (at >= 0) return failures.splice(at, 1)[0]!.answer();
      const { host } = request.url;
      // Revoking asks for the app's own pair there, and this server sends none.
      if (host === 'developer.api.intuit.com') return json(request.headers.has('authorization') ? 200 : 401, {});
      return host === TOKENS ? identity(request) : API_HOSTS.includes(host) ? api(request) : new Response(null, { status: 404 });
    },
  };
}
