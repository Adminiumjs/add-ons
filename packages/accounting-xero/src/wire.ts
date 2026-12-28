/**
 * HOW XERO'S ANSWERS ARE READ. Pure: no call and no clock; `provider.ts` does
 * the talking. Every field is taken for text until it has been looked at:
 * Xero writes an amount as a number or as text, a yes as `true` or `"true"`,
 * and a day as `/Date(…)/`.
 */
import type { Account, AccountUse, Company, DocumentKind, TaxCode } from './contract.ts';

export const XERO_KEY = 'accounting-xero';
export const CONNECTIONS = 'https://api.xero.com/connections';
export const API = 'https://api.xero.com/api.xro/2.0';
/** Which organisation a call is about. */
export const TENANT = 'xero-tenant-id';

export type Json = Readonly<Record<string, unknown>>;
export const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
export const rowsOf = (value: unknown): Json[] | null => (Array.isArray(value) ? value.filter(isJson) : null);
/** One line of text without control characters. Null: there is none. */
export function textOf(value: unknown, max = 256): string | null {
  const text = typeof value === 'string' ? value.replace(/\p{Cc}+/gu, ' ').trim().slice(0, max).trim() : '';
  return text === '' ? null : text;
}
const yes = (value: unknown): boolean => value === true || value === 'true';
const GUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isGuid = (value: unknown): value is string => typeof value === 'string' && GUID.test(value);

/** `/Date(1254268800000+0000)/`, or a plain ISO day. A lock date and a document's date are days, kept at midnight UTC. */
export function dayOf(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const ms = /^\/Date\((-?\d{1,15})(?:[+-]\d{4})?\)\/$/.exec(value)?.[1];
  if (ms !== undefined) return new Date(Number(ms)).toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) ? value.slice(0, 10) : null;
}

/** An organisation, as far as it is needed: its page's short code, its closed months, and whether it is the one to try things in. */
export interface Organisation extends Company {
  shortCode: string | null;
  demo: boolean;
  /** `AU`, `NZ`, `UK`, `US`, `GLOBAL` …: which tax codes there are. */
  version: string | null;
  closedUntil: string | null;
}
export function organisationOf(tenant: string, row: Json): Organisation | null {
  const name = textOf(row['Name']) ?? textOf(row['LegalName']);
  if (name === null) return null;
  const country = textOf(row['CountryCode']);
  const currency = textOf(row['BaseCurrency']);
  // Two dates may close the books; one of them keeps out only some people. What is sent stays behind both.
  const locks = [dayOf(row['PeriodLockDate']), dayOf(row['EndOfYearLockDate'])].filter((one) => one !== null).sort();
  return {
    id: tenant,
    name,
    country: country !== null && /^[A-Z]{2}$/.test(country) ? country : null,
    currency: currency !== null && /^[A-Z]{3}$/.test(currency) ? currency : null,
    shortCode: textOf(row['ShortCode'], 20),
    demo: yes(row['IsDemoCompany']),
    version: textOf(row['Version'], 20),
    closedUntil: locks.at(-1) ?? null,
  };
}

const USES: Readonly<Record<string, AccountUse>> = {
  SALES: 'sales',
  REVENUE: 'sales',
  OTHERINCOME: 'income',
  CURRLIAB: 'debt',
  LIABILITY: 'debt',
  TERMLIAB: 'debt',
  DIRECTCOSTS: 'cost',
  EXPENSE: 'cost',
  OVERHEADS: 'cost',
  DEPRECIATN: 'cost',
};
/**
 * An account under its code, which is what a line of an invoice names. Null: it
 * has none, or it is a bank account, which no line of an invoice may name:
 * money goes to an account in between that takes payments.
 */
export function accountOf(row: Json): Account | null {
  const code = textOf(row['Code'], 10);
  const type = textOf(row['Type'], 40);
  if (code === null || type === null || type === 'BANK') return null;
  const use = USES[type] ?? (yes(row['EnablePaymentsToAccount']) ? 'money' : 'other');
  // Its own id, and not its code: somebody may give the code to another account.
  const id = row['AccountID'];
  return { id: isGuid(id) ? id : code, code, name: textOf(row['Name']) ?? code, use, active: (textOf(row['Status'], 20) ?? 'ACTIVE') === 'ACTIVE' };
}

/** A tax rate that sales can have. Its rate is what it comes to when it is made of several. */
export function taxCodeOf(row: Json): TaxCode | null {
  const id = textOf(row['TaxType'], 50);
  if (id === null || !yes(row['CanApplyToRevenue'])) return null;
  const said = row['EffectiveRate'] ?? row['DisplayTaxRate'];
  const percent = typeof said === 'number' ? said : typeof said === 'string' && said.trim() !== '' ? Number(said) : Number.NaN;
  const rateBp = Math.round(percent * 100);
  // A rate finer than a hundredth of a percent is none that can be compared.
  const whole = Math.abs(percent * 100 - rateBp) < 1e-6 && rateBp >= 0 && rateBp <= 100_000;
  return { id, name: textOf(row['Name']) ?? id, rateBp: whole ? rateBp : null, active: (textOf(row['Status'], 20) ?? 'ACTIVE') === 'ACTIVE' };
}

/**
 * A document's own page at Xero, which first opens the right organisation. Null
 * for money back, which may be a payment or an invoice: its id does not say.
 */
export function linkOf(shortCode: string | null, kind: DocumentKind, id: string): string | null {
  if (shortCode === null || kind === 'refund') return null;
  const page = kind === 'credit' ? 'AccountsPayable/ViewCreditNote.aspx?creditNoteID' : kind === 'payment' ? 'Bank/ViewTransaction.aspx?bankTransactionID' : 'AccountsReceivable/View.aspx?InvoiceID';
  return `https://go.xero.com/organisationlogin/default.aspx?shortcode=${encodeURIComponent(shortCode)}&redirecturl=${encodeURIComponent(`/${page}=${id}`)}`;
}
