/**
 * WHAT A REFUSAL OF XERO MEANS. Its words are looked at and never handed on:
 * they can hold a customer's name. Xero publishes no list of them, so where
 * the words do not settle it, `why.ts` asks Xero what is really so.
 */
import type { Refused } from './contract.ts';
import { isJson, rowsOf, textOf, type Json } from './wire.ts';

export const refuse = (accountingError: Refused['accountingError'], more: Omit<Refused, 'accountingError'> = {}): Refused => ({ accountingError, ...more });
export const refused = (value: unknown): value is Refused => typeof value === 'object' && value !== null && 'accountingError' in value;

/**
 * A page of the firewall before Xero, instead of an answer of Xero: it stops
 * some texts, such as a customer called "../../x" or "<b>". It says nothing
 * about a permission, and Xero never saw the call.
 */
export const STOPPED: Refused = refuse('UNAVAILABLE');

const DAY_MS = 86_400_000;
/** Xero says how many seconds to wait: until the next minute, or until tomorrow. */
function waitOf(response: Response): number | undefined {
  const said = response.headers.get('retry-after')?.trim() ?? '';
  return /^\d{1,9}$/.test(said) ? Math.min(Number(said) * 1000, DAY_MS) : undefined;
}

/** A failed answer that is about the call and not about a document. A 400 is the caller's to read. */
export async function failure(response: Response): Promise<Refused> {
  const { status } = response;
  if (status === 429) {
    const retryAfterMs = waitOf(response);
    return refuse('RATE_LIMITED', retryAfterMs === undefined ? {} : { retryAfterMs });
  }
  if (status === 401) return refuse(/insufficient_scope/i.test(response.headers.get('www-authenticate') ?? '') ? 'PERMISSION_MISSING' : 'UNAUTHORIZED');
  if (status === 403) {
    const said: unknown = await response.json().catch(() => null);
    if (!isJson(said)) return STOPPED;
    return refuse(textOf(said['Detail'] ?? said['detail']) === 'AuthenticationUnsuccessful' ? 'COMPANY_MISSING' : 'PERMISSION_MISSING');
  }
  return refuse(status >= 500 || status === 408 ? 'UNAVAILABLE' : 'REFUSED');
}

/** Every sentence of a 400, for this file's own eyes. */
export function sentencesOf(body: unknown): string[] {
  if (!isJson(body)) return [];
  const of = (row: Json): string[] => (rowsOf(row['ValidationErrors']) ?? []).flatMap((one) => textOf(one['Message'], 500) ?? []);
  const inside = (row: Json): string[] => [...of(row), ...['LineItems', 'Contact', 'Invoice', 'CreditNote', 'Account'].flatMap((name) => { const part = row[name]; return Array.isArray(part) ? (rowsOf(part) ?? []).flatMap(of) : isJson(part) ? of(part) : []; })];
  // What is wrong with the call and not with a document, a key that was used, stands in a field of its own.
  const own = textOf(body['Message'] ?? body['Detail'] ?? body['detail'], 500);
  return [...(rowsOf(body['Elements']) ?? []).flatMap(inside), ...(own === null ? [] : [own])];
}

export type Meaning = 'key' | 'number' | 'closed' | 'tax' | 'account' | 'currency' | 'party' | 'target' | 'limit' | null;
const MEANINGS: readonly (readonly [RegExp, Exclude<Meaning, null>])[] = [
  // "Idempotency Key: … is used with a different request."
  [/idempotency key/i, 'key'],
  // "You have reached the limit of invoices you can approve": the smallest subscription, as other programs' help pages quote it.
  [/reached (?:the|your) .*limit/i, 'limit'],
  [/must be unique|number .*already (?:been used|exists|in use)/i, 'number'],
  [/lock date|locked period|period .*(?:closed|locked)/i, 'closed'],
  [/currency/i, 'currency'],
  [/tax ?type|tax code|tax rate/i, 'tax'],
  [/account could not be found/i, 'account'],
  [/outstanding|not of valid status|exceeds? the|greater than the (?:amount|total|remaining)|cannot be (?:paid|allocated)|could not be found/i, 'target'],
  [/account (?:code|id)\b|account .*(?:not valid|invalid|archived|does not exist)|valid payment account/i, 'account'],
  [/contact|e-?mail address|tax number/i, 'party'],
];
export function meaningOf(sentences: readonly string[]): Meaning {
  for (const [words, meaning] of MEANINGS) if (sentences.some((one) => words.test(one))) return meaning;
  return null;
}
/** Which of our own words the sentence names: an account or a tax code that was sent. */
export const namedIn = (sentences: readonly string[], ours: readonly string[]): string | undefined => ours.find((one) => sentences.some((sentence) => sentence.includes(`'${one}'`) || sentence.includes(`"${one}"`)));
