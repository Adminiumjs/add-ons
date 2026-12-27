/**
 * `accounting-file@1`, AS THIS ADD-ON IS ASKED AND ANSWERS IT: a month of the
 * books as a file for somebody who reads it in by hand. The server holds every
 * answer to its own strict shape; these are the same words for the compiler,
 * until the published contract package has them.
 */
export type FileSettings = Readonly<Record<string, string | number | boolean | null>>;
export type DocumentKind = 'invoice' | 'takings' | 'credit' | 'payment' | 'refund';

export interface FileAbout {
  company: { id: string; name: string; currency: string | null } | null;
  problems: { setting: string; code: string }[];
  files: DocumentKind[][];
  customer: ('name' | 'email' | 'address' | 'taxNumber' | 'country')[];
  accounts: { id: string; code: string | null; name: string; use: 'sales' | 'income' | 'debt' | 'money' | 'other'; active: boolean }[];
  taxCodes: { id: string; name: string; rateBp: number | null; active: boolean }[];
}

/** Amounts are whole cents, each positive in its own direction; a day's may be negative. */
export interface FileDocument {
  /** The server's own key, given back and never written into the file. */
  key: string;
  kind: DocumentKind;
  number: string;
  day: string;
  due: string | null;
  currency: string;
  decimals: number;
  lines: readonly { /** The line as the server calls it: `shop:sales.1900`, `invoices:reverse-charge`. */ line?: string; text: string; account: string; taxCode: string | null; net: number; tax: number }[];
  money: readonly { line?: string; account: string; amount: number }[];
  net: number;
  tax: number;
  total: number;
  /** The number of what a credit, a payment or a refund belongs to. */
  on: string | null;
  customer: unknown;
}

export interface FileInput {
  settings: FileSettings;
  from: string;
  to: string;
  madeAt: string;
  part: number;
  documents: readonly FileDocument[];
}

export interface FileAnswer {
  name: string;
  bytes: Uint8Array;
  lines: number;
  placed: { document: string; line: number }[];
  problems: { document: string; code: string; ref?: string }[];
  /** Of the file as a whole, kept beside it. */
  notes?: { code: string; ref?: string }[];
}

/** Where a line goes, as the owner matched it. */
export interface FileMatch {
  line: string;
  account: string;
  taxCode: string | null;
}

export interface FileWriter {
  readonly key: string;
  about(settings: FileSettings): FileAbout;
  build(input: FileInput): FileAnswer;
  /** Whether the adviser looked at these accounts, and the setting that keeps it. */
  agreed(input: { settings: FileSettings; matches: readonly FileMatch[] }): { setting: string; holds: boolean };
}
