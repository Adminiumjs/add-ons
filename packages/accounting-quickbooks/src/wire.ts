/**
 * HOW THE ANSWERS OF QUICKBOOKS ARE READ. Pure: no call and no clock;
 * `client.ts` does the talking. Every field is taken for text until it has
 * been looked at.
 */
import { minorOf } from './amounts.ts';
import type { Account, AccountUse, Company } from './contract.ts';

/**
 * Set by the build that tries things in Intuit's own practice companies. The
 * one that is released does not hold that address, and the practice one does
 * not hold the real one, so neither can reach the other's books.
 */
declare const __PRACTICE_COMPANIES__: boolean | undefined;
const PRACTICE = typeof __PRACTICE_COMPANIES__ === 'boolean' && __PRACTICE_COMPANIES__;

export const QUICKBOOKS_KEY = 'accounting-quickbooks';
export const API = PRACTICE ? 'https://sandbox-quickbooks.api.intuit.com' : 'https://quickbooks.api.intuit.com';
const SCREENS = PRACTICE ? 'https://app.sandbox.qbo.intuit.com/app' : 'https://app.qbo.intuit.com/app';
/** The oldest shape of the answers Intuit still gives, asked for by its number. */
export const SHAPE = '75';

export type Json = Readonly<Record<string, unknown>>;
export const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
export const rowsOf = (value: unknown): Json[] | null => (Array.isArray(value) ? value.filter(isJson) : null);
export const inside = (row: Json, name: string): Json => (isJson(row[name]) ? row[name] : {});
/** What a reference points at: `{ "value": "20", "name": "…" }`. */
export const refOf = (row: Json, name: string): string | null => textOf(inside(row, name)['value'], 64);
/** One line of text without control characters. Null: there is none. */
export function textOf(value: unknown, max = 256): string | null {
  const text = typeof value === 'string' ? value.replace(/\p{Cc}+/gu, ' ').trim().slice(0, max).trim() : '';
  return text === '' ? null : text;
}
const yes = (value: unknown): boolean => value === true || value === 'true';
export const isId = (value: unknown): value is string => typeof value === 'string' && /^\d{1,20}$/.test(value);
export const dayOf = (value: unknown): string | null => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(value) ? value.slice(0, 10) : null);

/** What a document of ours is there. An id is a short number that is not said to differ from one sort to the next, so ours carries both. */
export const ENTITIES = ['Invoice', 'SalesReceipt', 'CreditMemo', 'Payment'] as const;
export type Entity = (typeof ENTITIES)[number];
export const idOf = (entity: Entity, id: string): string => `${entity}-${id}`;
export function entityOf(id: string | null): { entity: Entity; id: string } | null {
  const [name, number, ...more] = (id ?? '').split('-');
  const entity = ENTITIES.find((one) => one === name);
  return entity === undefined || !isId(number) || more.length > 0 ? null : { entity, id: number };
}
const PAGES: Readonly<Record<Entity, string>> = { Invoice: 'invoice', SalesReceipt: 'salesreceipt', CreditMemo: 'creditmemo', Payment: 'recvpayment' };
/** The page of a document, in the company somebody has open there. */
export function linkOf(id: string): string | null {
  const one = entityOf(id);
  return one === null ? null : `${SCREENS}/${PAGES[one.entity]}?txnId=${one.id}`;
}

const COUNTRIES: Readonly<Record<string, string>> = { USA: 'US', UK: 'GB', GBR: 'GB', CAN: 'CA', AUS: 'AU', IND: 'IN', FRA: 'FR', IRL: 'IE' };
export function countryOf(value: unknown): string | null {
  const said = textOf(value, 60)?.toUpperCase() ?? '';
  return COUNTRIES[said] ?? (/^[A-Z]{2}$/.test(said) ? said : null);
}

/** What the company has set, as far as it decides how a document is written. */
export interface Rules {
  /** `US`: taxed the American way, by document; elsewhere line by line. */
  country: string | null;
  home: string | null;
  /** Other currencies are switched on. */
  currencies: boolean;
  /** Documents may carry a number of ours. */
  ownNumbers: boolean;
  /** Tax is set up. */
  taxes: boolean;
  closedUntil: string | null;
}
export function rulesOf(company: Json, preferences: Json): Rules {
  const [sales, tax, currency, accounting] = ['SalesFormsPrefs', 'TaxPrefs', 'CurrencyPrefs', 'AccountingInfoPrefs'].map((name) => inside(preferences, name));
  const home = refOf(currency!, 'HomeCurrency');
  return {
    country: countryOf(company['Country']),
    home: home !== null && /^[A-Z]{3}$/.test(home) ? home : null,
    currencies: yes(currency!['MultiCurrencyEnabled']),
    ownNumbers: yes(sales!['CustomTxnNumbers']),
    taxes: yes(tax!['UsingSalesTax']),
    closedUntil: dayOf(accounting!['BookCloseDate']),
  };
}
export const companyOf = (id: string, row: Json, rules: Rules): Company | null => {
  const name = textOf(row['CompanyName']) ?? textOf(row['LegalName']);
  return name === null ? null : { id, name, country: rules.country, currency: rules.home };
};

const USES: Readonly<Record<string, AccountUse>> = {
  INCOME: 'sales',
  OTHERINCOME: 'income',
  OTHERCURRENTASSET: 'money',
  OTHERCURRENTLIABILITY: 'debt',
  LONGTERMLIABILITY: 'debt',
  COSTOFGOODSSOLD: 'cost',
  EXPENSE: 'cost',
  OTHEREXPENSE: 'cost',
  EQUITY: 'other',
  FIXEDASSET: 'other',
  OTHERASSET: 'other',
};
const flat = (value: unknown): string => (textOf(value, 60) ?? '').replace(/[^A-Za-z]/g, '').toUpperCase();
/** The tax office's own accounts, and stock: QuickBooks books on them by itself. */
const ITS_OWN = /^(?:GLOBALTAX|SALESTAX|INVENTORY$)/;
/**
 * An account that may stand behind a line. Null: it may not. That is the
 * customers' and suppliers' account, which every invoice moves by itself, and
 * a bank account: money goes to an account in between, and what the bank then
 * shows is booked from there. A till is a bank account of the sort "cash on
 * hand" there.
 */
export function accountOf(row: Json): Account | null {
  const [id, type, sort] = [row['Id'], flat(row['AccountType']), flat(row['AccountSubType'])];
  if (!isId(id) || ITS_OWN.test(sort)) return null;
  const use = type === 'BANK' && sort === 'CASHONHAND' ? 'money' : USES[type];
  if (use === undefined) return null;
  return { id, code: textOf(row['AcctNum'], 20), name: textOf(row['FullyQualifiedName']) ?? textOf(row['Name']) ?? id, use, active: row['Active'] !== false };
}
export const amountOf = (row: Json, name: string, decimals: number): number | null => minorOf(row[name], decimals);
