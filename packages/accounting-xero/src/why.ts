/**
 * WHY XERO DID NOT TAKE A DOCUMENT. Its words are not a published list, so what
 * can be looked up is looked up: the closed month, an account, a tax rate, what
 * a payment belongs to. Its words decide what is left.
 */
import type { Client } from './client.ts';
import type { BooksDocument, Refused } from './contract.ts';
import { minorOf } from './amounts.ts';
import { meaningOf, namedIn, refuse, refused } from './refusal.ts';
import { isGuid, taxCodeOf, textOf, type Json } from './wire.ts';

const live = (row: Json): boolean => (textOf(row['Status'], 20) ?? 'ACTIVE') === 'ACTIVE';

export async function why(client: Client, tenant: string, document: BooksDocument, sentences: readonly string[]): Promise<Refused> {
  const meaning = meaningOf(sentences);
  // The first try may have gone through: to be looked for, and Xero forgets a key after a quarter of an hour.
  if (meaning === 'key') return refuse('UNAVAILABLE');
  if (meaning === 'number') return refuse('NUMBER_TAKEN');
  if (meaning === 'closed') return refuse('CLOSED');
  if (meaning === 'limit') return refuse('PLAN_LIMIT');

  const organisation = await client.organisation(tenant);
  if (!refused(organisation) && organisation.organisation.closedUntil !== null && document.day <= organisation.organisation.closedUntil) return refuse('CLOSED');

  const accounts = await client.list('Accounts', tenant);
  if (!refused(accounts)) {
    const rows = new Map(accounts.rows.flatMap((row) => [[textOf(row['Code'], 10), row] as const, [textOf(row['AccountID']), row] as const]));
    const pays = document.kind === 'payment';
    for (const ref of [...document.lines, ...document.money].map((one) => one.account)) {
      const row = rows.get(ref);
      const takes = row !== undefined && live(row) && (pays ? row['Type'] === 'BANK' || String(row['EnablePaymentsToAccount']) === 'true' : row['Type'] !== 'BANK');
      if (!takes) return refuse('NOT_MATCHED', { part: 'account', ref });
    }
  }
  const codes = document.lines.flatMap((one) => one.taxCode ?? []);
  if (codes.length > 0) {
    const rates = await client.list('TaxRates', tenant);
    if (!refused(rates)) {
      const active = new Set(rates.rows.flatMap((row) => { const code = taxCodeOf(row); return code?.active === true ? [code.id] : []; }));
      const ref = codes.find((one) => !active.has(one));
      if (ref !== undefined) return refuse('NOT_MATCHED', { part: 'tax', ref });
    }
  }
  if (document.kind === 'payment') {
    const target = isGuid(document.on) ? await client.one('Invoices', tenant, document.on) : { row: null };
    if (!refused(target) && (target.row === null || target.row['Status'] !== 'AUTHORISED' || (minorOf(target.row['AmountDue'], document.decimals) ?? 0) < document.total)) return refuse('TARGET_MISSING');
  }
  switch (meaning) {
    case 'tax':
    case 'account': {
      const ref = namedIn(sentences, meaning === 'tax' ? codes : [...document.lines, ...document.money].map((one) => one.account));
      return refuse('NOT_MATCHED', { part: meaning, ...(ref === undefined ? {} : { ref }) });
    }
    case 'currency':
    case 'party':
      return refuse('NOT_MATCHED', { part: meaning });
    case 'target':
      return refuse(document.on === null ? 'REFUSED' : 'TARGET_MISSING');
    default:
      return refuse('REFUSED');
  }
}
