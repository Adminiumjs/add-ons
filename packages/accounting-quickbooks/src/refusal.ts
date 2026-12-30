/**
 * WHAT A REFUSAL OF QUICKBOOKS MEANS. Intuit publishes a number for each, and
 * only that number is read; its sentences can hold a customer's name and are
 * never looked at.
 */
import type { Refused } from './contract.ts';
import { isJson, rowsOf } from './wire.ts';

export const refuse = (accountingError: Refused['accountingError'], more: Omit<Refused, 'accountingError'> = {}): Refused => ({ accountingError, ...more });
export const refused = (value: unknown): value is Refused => typeof value === 'object' && value !== null && 'accountingError' in value;

/** Intuit asks to wait this long after too many calls. */
const WAIT_MS = 60_000;

/** The numbers of a refusal. Null: the answer is none. One may also come with the status 200. */
export function faultsOf(body: unknown): string[] | null {
  if (!isJson(body)) return null;
  // A sign-in that is refused is written in small letters.
  const fault = body['Fault'] ?? body['fault'] ?? (isJson(body['QueryResponse']) ? body['QueryResponse']['Fault'] : undefined);
  if (!isJson(fault)) return null;
  return (rowsOf(fault['Error'] ?? fault['error']) ?? []).map((one) => String(one['code'] ?? '').trim());
}

/** What is about the sign-in or the company and not about a document. Null: it is about what was asked. */
const COMMON: Readonly<Record<string, Refused['accountingError']>> = {
  '100': 'UNAUTHORIZED',
  '110': 'UNAUTHORIZED',
  '3200': 'UNAUTHORIZED',
  // Who connected it is no administrator there any more; a right is missing; the subscription ended and nothing can be added.
  '120': 'PERMISSION_MISSING',
  '3100': 'PERMISSION_MISSING',
  '5020': 'PERMISSION_MISSING',
  '6190': 'PERMISSION_MISSING',
  // "Usage Limit Exceeded": the subscription allows no more of these.
  '6570': 'PLAN_LIMIT',
  '130': 'UNAVAILABLE',
  '140': 'UNAVAILABLE',
  '150': 'UNAVAILABLE',
  // The same request was there before: what became of it is to be looked for.
  '600': 'UNAVAILABLE',
  '10000': 'UNAVAILABLE',
  '10200': 'UNAVAILABLE',
};
export const commonOf = (codes: readonly string[]): Refused | null => {
  const word = codes.map((one) => COMMON[one]).find((one) => one !== undefined);
  return word === undefined ? null : refuse(word);
};

/** A failed answer that is about the call. A 400 is the caller's to read. */
export function failure(response: Response, body: unknown): Refused {
  const { status } = response;
  if (status === 429) {
    const said = response.headers.get('retry-after')?.trim() ?? '';
    return refuse('RATE_LIMITED', { retryAfterMs: /^\d{1,5}$/.test(said) ? Math.max(Number(said) * 1000, 1000) : WAIT_MS });
  }
  if (status >= 500 || status === 408) return refuse('UNAVAILABLE');
  const common = commonOf(faultsOf(body) ?? []);
  // A page and no answer of Intuit's: something in front of it did not like the text. That is no missing right.
  if (status === 403 && !isJson(body)) return refuse('REFUSED');
  if (status === 401) return common?.accountingError === 'PERMISSION_MISSING' ? common : refuse('UNAUTHORIZED');
  return common ?? refuse(status === 403 ? 'PERMISSION_MISSING' : 'REFUSED');
}

const has = (codes: readonly string[], ...ours: readonly string[]): boolean => codes.some((one) => ours.includes(one));
/** Somebody has that name: a customer, a supplier or an employee, or an item. */
export const nameTaken = (codes: readonly string[]): boolean => has(codes, '6240', '630');
/** A document that was refused. Nothing was made. */
export function meaningOf(codes: readonly string[], kind: 'document' | 'moves money'): Refused {
  if (has(codes, '6140')) return refuse('NUMBER_TAKEN');
  if (has(codes, '6200', '6210')) return refuse('CLOSED');
  if (has(codes, '2220')) return refuse('NOT_MATCHED', { part: 'currency' });
  if (has(codes, '6100', '6160', '6170', '6230', '6470', '2280')) return refuse('NOT_MATCHED', { part: 'tax' });
  if (has(codes, '6010', '6430', '6440')) return refuse('NOT_MATCHED', { part: 'account' });
  if (has(codes, '6250', '6310')) return refuse('NOT_MATCHED', { part: 'party' });
  // "Something you're trying to use has been made inactive": the accounts and codes were looked at just before, so it is the customer.
  if (kind === 'document' && has(codes, '610')) return refuse('NOT_MATCHED', { part: 'party' });
  if (kind === 'moves money' && has(codes, '610', '620', '2500')) return refuse('TARGET_MISSING');
  return refuse('REFUSED');
}
