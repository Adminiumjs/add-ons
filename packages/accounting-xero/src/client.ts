/**
 * TALKING TO XERO. One call at a time or a few beside each other, never more
 * than Xero allows an app; every failure comes back as a word of the contract.
 */
import type { Answer, ProviderInput } from './contract.ts';
import { STOPPED, failure, refuse, refused, sentencesOf } from './refusal.ts';
import { API, TENANT, isGuid, isJson, organisationOf, rowsOf, type Json, type Organisation } from './wire.ts';

/** Xero answers no more than five calls of one app at a time. */
export const AT_ONCE = 4;
const PAGE = 200;
/** More than this is not read: an answer cut short would pass for a whole one. */
const PAGES = 25;

/** What Xero refused, in its own words, for `why.ts` alone. Nothing was made. */
export interface Turned {
  sentences: string[];
}
export const turned = (value: unknown): value is Turned => isJson(value) && 'sentences' in value;

/**
 * What does not change about an organisation, kept while the server runs: a
 * page of a document is named from it without a call. Whether it may still be
 * reached is said by each call itself.
 */
const known = new Map<string, Organisation>();
export const knownOf = (tenant: string): Organisation | undefined => known.get(tenant);

export type List = 'Accounts' | 'TaxRates' | 'Invoices' | 'CreditNotes' | 'Payments' | 'Contacts';

export function createClient({ http, signal }: Pick<ProviderInput, 'http' | 'signal'>) {
  async function send(url: string, init: RequestInit): Promise<Response | null> {
    try {
      return await http(url, { ...init, signal });
    } catch {
      return null;
    }
  }
  const bodyOf = async (response: Response): Promise<Answer<{ body: unknown }>> => {
    try {
      return { body: await response.json() };
    } catch {
      return refuse('UNAVAILABLE');
    }
  };
  const headers = (tenant: string | null, more: Record<string, string> = {}) => ({ accept: 'application/json', ...(tenant === null ? {} : { [TENANT]: tenant }), ...more });

  async function ask(url: string, tenant: string | null, more?: Record<string, string>): Promise<Answer<{ body: unknown }>> {
    const response = await send(url, { method: 'GET', headers: headers(tenant, more) });
    if (response === null) return refuse('UNAVAILABLE');
    return response.ok ? bodyOf(response) : failure(response);
  }
  /** The rows of one list. An answer without that list is none that can be believed. */
  async function list(name: List, tenant: string, query = '', more?: Record<string, string>): Promise<Answer<{ rows: Json[]; pages: number }>> {
    if (!isGuid(tenant)) return refuse('COMPANY_MISSING');
    const said = await ask(`${API}/${name}${query}`, tenant, more);
    if (refused(said)) return said;
    const rows = isJson(said.body) ? rowsOf(said.body[name]) : null;
    if (rows === null) return refuse('UNAVAILABLE');
    const paging = (said.body as Json)['pagination'];
    return { rows, pages: isJson(paging) ? Number(paging['pageCount'] ?? 0) : rows.length < PAGE ? 1 : Number.POSITIVE_INFINITY };
  }
  /** A list to its end. */
  async function all(name: List, tenant: string, query: Record<string, string>, more?: Record<string, string>): Promise<Answer<{ rows: Json[] }>> {
    const rows: Json[] = [];
    for (let page = 1; page <= PAGES; page += 1) {
      const asked = Object.entries({ ...query, page: String(page), pageSize: String(PAGE) }).map(([key, value]) => `${key}=${encodeURIComponent(value)}`);
      const said = await list(name, tenant, `?${asked.join('&')}`, more);
      if (refused(said)) return said;
      rows.push(...said.rows);
      // Where Xero does not count its pages, a page that is not full is the last.
      if (page >= said.pages || said.rows.length === 0 || (said.pages === Number.POSITIVE_INFINITY && said.rows.length < PAGE)) return { rows };
    }
    return refuse('UNAVAILABLE');
  }
  /** One of them by its id, or null where there is none. */
  async function one(name: List, tenant: string, id: string): Promise<Answer<{ row: Json | null }>> {
    if (!isGuid(tenant)) return refuse('COMPANY_MISSING');
    const response = await send(`${API}/${name}/${encodeURIComponent(id)}`, { method: 'GET', headers: headers(tenant) });
    if (response === null) return refuse('UNAVAILABLE');
    if (response.status === 404) return { row: null };
    if (!response.ok) return failure(response);
    const said = await bodyOf(response);
    if (refused(said)) return said;
    const row = isJson(said.body) ? rowsOf(said.body[name])?.[0] : undefined;
    return row === undefined ? refuse('UNAVAILABLE') : { row };
  }
  /** Creates one. PUT never changes what is there. */
  async function create(path: string, name: string, tenant: string, body: Json, repeatKey: string): Promise<Answer<{ row: Json }> | Turned> {
    if (!isGuid(tenant)) return refuse('COMPANY_MISSING');
    const response = await send(`${API}/${path}`, { method: 'PUT', headers: headers(tenant, { 'content-type': 'application/json', 'idempotency-key': repeatKey }), body: JSON.stringify(body) });
    if (response === null) return refuse('UNAVAILABLE');
    if (response.status === 400) {
      const said = await bodyOf(response);
      return { sentences: refused(said) ? [] : sentencesOf(said.body) };
    }
    if (!response.ok) {
      const said = await failure(response);
      // Where another call goes through, it is a text in this document that is stopped, today and tomorrow.
      return said === STOPPED && !refused(await organisation(tenant)) ? refuse('REFUSED') : said;
    }
    const said = await bodyOf(response);
    if (refused(said)) return said;
    const row = isJson(said.body) ? rowsOf(said.body[name])?.[0] : undefined;
    // It was taken, and what came back cannot be read: perhaps it is there.
    return row === undefined ? refuse('UNAVAILABLE') : { row };
  }
  async function organisation(tenant: string): Promise<Answer<{ organisation: Organisation }>> {
    if (!isGuid(tenant)) return refuse('COMPANY_MISSING');
    const said = await ask(`${API}/Organisation`, tenant);
    if (refused(said)) return said;
    const row = isJson(said.body) ? rowsOf(said.body['Organisations'])?.[0] : undefined;
    const found = row === undefined ? null : organisationOf(tenant, row);
    if (found === null) return refuse('UNAVAILABLE');
    known.set(tenant, found);
    return { organisation: found };
  }
  /** Its country's rules and its currency, asked once. */
  async function about(tenant: string): Promise<Answer<{ organisation: Organisation }>> {
    const held = known.get(tenant);
    return held === undefined ? organisation(tenant) : { organisation: held };
  }
  return { ask, list, all, one, create, organisation, about };
}
export type Client = ReturnType<typeof createClient>;

/** Xero keeps a key of at most 128 characters; ours are shorter, and one document may need several. */
export async function keyFrom(...parts: readonly string[]): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\n')));
  return [...new Uint8Array(digest)].map((one) => one.toString(16).padStart(2, '0')).join('');
}
