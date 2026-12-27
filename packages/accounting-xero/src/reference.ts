/**
 * WHAT STANDS IN XERO'S REFERENCE FIELD, the one place every document has for
 * a word of ours: the mark first, then what sort of document it is where
 * Xero's own type does not say it.
 *
 *   an invoice    `MARK`
 *   a day         `MARK day`
 *   a credit note `MARK credit CC-1041`   the invoice it belongs to
 *   money back    `MARK refund CC-1041`   as an invoice (`money.ts`)
 *   a payment     `NUMBER MARK`           Xero gives payments no number
 */
import type { DocumentKind } from './contract.ts';

const REFERENCE_MAX = 255;
const MARKED = /^([A-Z0-9]{8,32})(?: (day|credit|refund)(?: (.*))?)?$/;

export const referenceOf = (mark: string, sort: 'invoice' | 'day' | 'credit' | 'refund', about = ''): string => (sort === 'invoice' ? mark : `${mark} ${sort}${about === '' ? '' : ` ${about}`}`).slice(0, REFERENCE_MAX);

export interface Said {
  mark: string | null;
  sort: 'invoice' | 'day' | 'credit' | 'refund';
  about: string;
}
/** A person's own reference has no mark, and is an ordinary invoice. */
export function saidBy(reference: string | null): Said {
  const read = MARKED.exec(reference ?? '');
  return read === null ? { mark: null, sort: 'invoice', about: '' } : { mark: read[1]!, sort: (read[2] ?? 'invoice') as Said['sort'], about: read[3] ?? '' };
}
export const kindOfInvoice = (reference: string | null): DocumentKind => {
  const { sort } = saidBy(reference);
  return sort === 'day' ? 'takings' : sort === 'refund' ? 'refund' : 'invoice';
};

export const paymentReferenceOf = (number: string, mark: string): string => `${number} ${mark}`;
/** Null: a payment somebody typed in, which carries no number of ours. */
export function paymentSaidBy(reference: string | null): { number: string; mark: string } | null {
  const read = /^(.{1,64}) ([A-Z0-9]{8,32})$/.exec(reference ?? '');
  return read === null ? null : { number: read[1]!, mark: read[2]! };
}

/** How a line of a day begins that says how it was paid, so that it is told from what was sold when it is read back. */
export const RECEIVED = 'Received: ';
const WAYS: Readonly<Record<string, string>> = { cards: 'gift cards', open: 'paid ahead', over: 'difference' };
/** The server's word for a way of paying (`cash`, `online.stripe`), as a person reads it. */
export const wayOf = (line: string | undefined): string => {
  const word = line?.split(':').at(-1)?.split('.')[0] ?? '';
  return WAYS[word] ?? (word.replace(/[-_]+/g, ' ').trim() || 'money');
};
