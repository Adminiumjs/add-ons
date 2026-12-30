/**
 * TALKING TO QUICKBOOKS. One company, one call after the other; every failure
 * comes back as a word of the contract. Nothing is ever changed there: the only
 * thing sent is a new document, customer or item.
 */
import type { Answer, ProviderInput } from './contract.ts';
import { commonOf, failure, faultsOf, refuse, refused } from './refusal.ts';
import { API, SHAPE, isId, isJson, rowsOf, rulesOf, type Entity, type Json, type Rules } from './wire.ts';

const PAGE = 1000;
/** More than this is not read: an answer cut short would pass for a whole one. */
const PAGES = 20;
/** Intuit does not say how long an address may be, and others stop at 2,000 signs. This is the part that varies. */
const ADDRESS_MAX = 1_500;

/** What was refused, by Intuit's numbers. Nothing was made. */
export interface Turned {
  codes: string[];
}
export const turned = (value: unknown): value is Turned => isJson(value) && 'codes' in value;

export type List = Entity | 'Account' | 'TaxCode' | 'TaxRate' | 'Customer' | 'Item' | 'ExchangeRate';

/** Text inside a question. Null: it holds a sign that could end it early. */
export const quoted = (text: string): string | null => (/[\\\p{Cc}]/u.test(text) ? null : `'${text.replaceAll('\'', String.raw`\'`)}'`);

export function createClient({ http, signal, subject }: ProviderInput) {
  /** The sign-in names one company, and only that one can be reached with it. */
  const ours = (company: string): boolean => isId(company) && company === subject;

  async function call(company: string, path: string, query: Record<string, string>, init: RequestInit): Promise<Answer<{ body: Json }> | Turned> {
    if (!ours(company)) return refuse('COMPANY_MISSING');
    const asked = Object.entries({ ...query, minorversion: SHAPE }).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
    let response: Response;
    try {
      response = await http(`${API}/v3/company/${company}/${path}?${asked.join('&')}`, { ...init, headers: { accept: 'application/json', ...(init.body === undefined ? {} : { 'content-type': 'application/json' }) }, signal });
    } catch {
      return refuse('UNAVAILABLE');
    }
    const body: unknown = await response.json().catch(() => null);
    const codes = faultsOf(body);
    if (response.status === 400 || (response.ok && codes !== null)) return commonOf(codes ?? []) ?? { codes: codes ?? [] };
    if (!response.ok) return failure(response, body);
    // It was taken, and what came back cannot be read: perhaps something is there.
    return isJson(body) ? { body } : refuse('UNAVAILABLE');
  }
  async function ask(company: string, path: string, query: Record<string, string> = {}): Promise<Answer<{ body: Json }>> {
    const said = await call(company, path, query, { method: 'GET' });
    return turned(said) ? refuse('REFUSED') : said;
  }

  /** A list to its end, oldest first, so that one changed meanwhile does not push another out of sight. */
  async function all(company: string, list: List, where = '', order = ' ORDERBY MetaData.CreateTime'): Promise<Answer<{ rows: Json[] }>> {
    const rows: Json[] = [];
    for (let page = 0; page < PAGES; page += 1) {
      const said = await ask(company, 'query', { query: `SELECT * FROM ${list}${where === '' ? '' : ` WHERE ${where}`}${order} STARTPOSITION ${String(page * PAGE + 1)} MAXRESULTS ${String(PAGE)}` });
      if (refused(said)) return said;
      const answer = said.body['QueryResponse'];
      if (!isJson(answer)) return refuse('UNAVAILABLE');
      // Where nothing is found the list is not named at all.
      const found = answer[list] === undefined ? [] : rowsOf(answer[list]);
      if (found === null) return refuse('UNAVAILABLE');
      rows.push(...found);
      if (found.length < PAGE) return { rows };
    }
    return refuse('UNAVAILABLE');
  }
  /** Those with one of these values, in as many questions as the address allows. `more`: what else is asked of each. */
  async function among(company: string, list: List, field: string, values: readonly string[], more = '', order?: string): Promise<Answer<{ rows: Json[] }>> {
    const terms = [...new Set(values)].flatMap((one) => quoted(one) ?? []);
    const rows = new Map<unknown, Json>();
    for (let from = 0; from < terms.length;) {
      let to = from + 1;
      while (to < terms.length && encodeURIComponent(terms.slice(from, to + 1).join(', ')).length <= ADDRESS_MAX) to += 1;
      const said = await all(company, list, `${field} IN (${terms.slice(from, to).join(', ')})${more}`, order);
      if (refused(said)) return said;
      // Capitals and small letters are the same to it, so two questions may find the same one.
      for (const row of said.rows) rows.set(row['Id'], row);
      from = to;
    }
    return { rows: [...rows.values()] };
  }
  /** Some of them by their ids. Those that are not there are left out. */
  const some = (company: string, list: List, ids: readonly string[]): Promise<Answer<{ rows: Json[] }>> => among(company, list, 'Id', ids.filter(isId));
  /** Creates one. The key keeps a repeated call from making a second. */
  async function create(company: string, list: Entity | 'Customer' | 'Item', body: Json, key: string): Promise<Answer<{ row: Json }> | Turned> {
    const said = await call(company, list.toLowerCase(), { requestid: key }, { method: 'POST', body: JSON.stringify(body) });
    if (turned(said) || refused(said)) return said;
    const row = said.body[list];
    return isJson(row) && isId(row['Id']) ? { row } : refuse('UNAVAILABLE');
  }
  /** What the company is and what it has set, asked anew each time: somebody may have changed it since. */
  async function about(company: string): Promise<Answer<{ company: Json; rules: Rules }>> {
    const said = await ask(company, `companyinfo/${company}`);
    if (refused(said)) return said;
    const set = await ask(company, 'preferences');
    if (refused(set)) return set;
    const [row, preferences] = [said.body['CompanyInfo'], set.body['Preferences']];
    return isJson(row) && isJson(preferences) ? { company: row, rules: rulesOf(row, preferences) } : refuse('UNAVAILABLE');
  }
  return { ask, all, among, some, create, about };
}
export type Client = ReturnType<typeof createClient>;

/** Intuit keeps a key of at most 50 characters, and one document may need several. */
export async function keyFrom(...parts: readonly string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\n')));
  return [...new Uint8Array(digest)].map((one) => one.toString(16).padStart(2, '0')).join('').slice(0, 50);
}
