/**
 * `accounting-provider@1`, AS THIS ADD-ON IS ASKED AND ANSWERS IT. The server
 * holds every answer to its own strict shape; these are the same words for the
 * compiler, until the published contract package has them.
 */
export type ErrorCode = 'UNAUTHORIZED' | 'PERMISSION_MISSING' | 'SETTING_NEEDED' | 'COMPANY_MISSING' | 'RATE_LIMITED' | 'UNAVAILABLE' | 'CLOSED' | 'NOT_MATCHED' | 'NUMBER_TAKEN' | 'TARGET_MISSING' | 'PLAN_LIMIT' | 'REFUSED';
export type ErrorPart = 'account' | 'tax' | 'party' | 'currency';
/** Only `UNAVAILABLE` may mean "perhaps it was saved". Every other word promises that nothing was. */
export interface Refused {
  accountingError: ErrorCode;
  retryAfterMs?: number;
  part?: ErrorPart;
  ref?: string;
}
export type Answer<T> = T | Refused;

export type DocumentKind = 'invoice' | 'takings' | 'credit' | 'payment' | 'refund';
export interface Company {
  id: string;
  name: string;
  country: string | null;
  currency: string | null;
}
export type AccountUse = 'sales' | 'income' | 'money' | 'debt' | 'cost' | 'other';
export interface Account {
  id: string;
  code: string | null;
  name: string;
  use: AccountUse;
  active: boolean;
}
export interface TaxCode {
  id: string;
  name: string;
  rateBp: number | null;
  active: boolean;
}
export interface Party {
  name: string;
  email: string | null;
  taxNumber: string | null;
  address: readonly string[];
  country: string | null;
}
export interface Line {
  line?: string | undefined;
  text: string;
  account: string;
  taxCode: string | null;
  net: number;
  tax: number;
}
export interface Money {
  line?: string | undefined;
  account: string;
  amount: number;
}
/** Amounts are whole minor units. */
export interface BooksDocument {
  kind: DocumentKind;
  number: string;
  day: string;
  due: string | null;
  currency: string;
  decimals: number;
  party: Party | null;
  on: string | null;
  lines: readonly Line[];
  money: readonly Money[];
  net: number;
  tax: number;
  total: number;
}
/** A document as the books hold it. */
export interface Held {
  id: string;
  kind: DocumentKind;
  number: string;
  day: string;
  currency: string;
  total: number;
  tax: number | null;
  state: 'live' | 'void';
  mark: string | null;
  party: string | null;
  version: string | null;
}
export interface Traits {
  numberMax: number;
  batch: number;
  readsClosed: boolean;
  settleMs: number;
  zeroTakings: boolean;
  findsMarked: boolean;
}
export interface PutInput {
  company: string;
  mark: string;
  repeatKey: string;
  document: BooksDocument;
}
export interface Provider {
  readonly key: string;
  readonly traits: Traits;
  companies(): Promise<Answer<{ companies: Company[] }>>;
  accounts(input: { company: string }): Promise<Answer<{ accounts: Account[] }>>;
  taxCodes(input: { company: string }): Promise<Answer<{ taxCodes: TaxCode[] }>>;
  closedUntil(input: { company: string }): Promise<Answer<{ known: boolean; day: string | null }>>;
  /** `afterPut`: the sender asks, because an answer to its `put` was lost. Then what belongs to that `put` is finished; else a look writes nothing. From Adminium 0.4.24 on: an older one never says it, and would take half a credit note for a whole one. */
  find(input: { company: string; kind: DocumentKind; numbers: readonly string[]; afterPut?: boolean }): Promise<Answer<{ found: Held[] }>>;
  put(input: PutInput): Promise<Answer<{ saved: Held }>>;
  read(input: { company: string; documents: readonly { kind: DocumentKind; id: string }[] }): Promise<Answer<{ documents: Held[] }>>;
  marked(input: { company: string; mark: string; since: string }): Promise<Answer<{ documents: Held[] }>>;
  link(input: { company: string; kind: DocumentKind; id: string }): string | null;
}
export interface ProviderInput {
  http: (input: string | URL, init?: RequestInit) => Promise<Response>;
  subject: string;
  signal: AbortSignal;
}
