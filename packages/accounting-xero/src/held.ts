/**
 * WHAT XERO HOLDS, IN THE WORDS OF THE CONTRACT. Null: a row that cannot be
 * read for what it is.
 */
import { decimalsOf, minorOf } from './amounts.ts';
import type { DocumentKind, Held } from './contract.ts';
import { RECEIVED, kindOfInvoice, paymentSaidBy, saidBy } from './reference.ts';
import { dayOf, isGuid, isJson, rowsOf, textOf, type Json } from './wire.ts';

const NUMBER_MAX = 64;
export const inside = (row: Json, name: string): Json => (isJson(row[name]) ? row[name] : {});
const currencyOf = (row: Json): string | null => {
  const said = textOf(row['CurrencyCode'], 3);
  return said !== null && /^[A-Z]{3}$/.test(said) ? said : null;
};
const gone = (row: Json): boolean => ['VOIDED', 'DELETED'].includes(textOf(row['Status'], 20) ?? '');

/** A day holds both its sides and comes to zero: what was sold is what its other lines come to. */
function soldOn(row: Json, decimals: number): { total: number; tax: number } | null {
  const lines = rowsOf(row['LineItems']);
  if (lines === null) return null;
  const [inclusive, untaxed] = [row['LineAmountTypes'] === 'Inclusive', row['LineAmountTypes'] === 'NoTax'];
  let [total, tax] = [0, 0];
  for (const line of lines) {
    if ((textOf(line['Description'], 4000) ?? '').startsWith(RECEIVED.trim())) continue;
    const amount = minorOf(line['LineAmount'], decimals);
    const taxed = untaxed ? 0 : minorOf(line['TaxAmount'] ?? 0, decimals);
    if (amount === null || taxed === null) return null;
    total += inclusive ? amount : amount + taxed;
    tax += taxed;
  }
  return { total, tax };
}

/** `kind`: what it was sent as, where that is known: its reference may have been rewritten there. */
export function heldInvoice(row: Json, kind: DocumentKind = kindOfInvoice(textOf(row['Reference']))): Held | null {
  const [id, number, day, currency] = [row['InvoiceID'], textOf(row['InvoiceNumber'], NUMBER_MAX + 1), dayOf(row['Date']) ?? dayOf(row['DateString']), currencyOf(row)];
  if (!isGuid(id) || number === null || number.length > NUMBER_MAX || day === null || currency === null) return null;
  const decimals = decimalsOf(currency);
  const reference = textOf(row['Reference']);
  const total = minorOf(row['Total'], decimals);
  const sums = kind === 'takings' ? soldOn(row, decimals) : total === null ? null : { total, tax: minorOf(row['TotalTax'], decimals) };
  if (sums === null) return null;
  return { id, kind, number, day, currency, total: sums.total, tax: kind === 'refund' ? null : sums.tax, state: gone(row) ? 'void' : 'live', mark: saidBy(reference).mark, party: kind === 'takings' ? null : textOf(inside(row, 'Contact')['Name'], 512), version: textOf(row['UpdatedDateUTC'], 191) };
}

export function heldCredit(row: Json): Held | null {
  const [id, number, day, currency] = [row['CreditNoteID'], textOf(row['CreditNoteNumber'], NUMBER_MAX + 1), dayOf(row['Date']) ?? dayOf(row['DateString']), currencyOf(row)];
  if (!isGuid(id) || number === null || number.length > NUMBER_MAX || day === null || currency === null) return null;
  const total = minorOf(row['Total'], decimalsOf(currency));
  if (total === null) return null;
  return { id, kind: 'credit', number, day, currency, total, tax: minorOf(row['TotalTax'], decimalsOf(currency)), state: gone(row) ? 'void' : 'live', mark: saidBy(textOf(row['Reference'])).mark, party: textOf(inside(row, 'Contact')['Name'], 512), version: textOf(row['UpdatedDateUTC'], 191) };
}

const KINDS: Readonly<Record<string, 'payment' | 'refund'>> = { ACCRECPAYMENT: 'payment', ARCREDITPAYMENT: 'refund' };
export const kindOfPayment = (row: Json): 'payment' | 'refund' | null => KINDS[textOf(row['PaymentType'], 40) ?? ''] ?? null;
/** `base`: the organisation's own currency, for an answer that names none. */
export function heldPayment(row: Json, base: string | null): Held | null {
  const [id, kind, day, currency] = [row['PaymentID'], kindOfPayment(row), dayOf(row['Date']), currencyOf(inside(row, 'Invoice')) ?? currencyOf(inside(row, 'CreditNote')) ?? base];
  if (!isGuid(id) || kind === null || day === null || currency === null) return null;
  const total = minorOf(row['Amount'], decimalsOf(currency));
  if (total === null) return null;
  const reference = textOf(row['Reference']);
  const said = paymentSaidBy(reference);
  const contact = isJson(inside(row, 'Invoice')['Contact']) ? inside(row, 'Invoice') : inside(row, 'CreditNote');
  return { id, kind, number: said?.number ?? reference?.slice(0, NUMBER_MAX).trim() ?? id, day, currency, total, tax: null, state: gone(row) ? 'void' : 'live', mark: said?.mark ?? null, party: textOf(inside(contact, 'Contact')['Name'], 512), version: textOf(row['UpdatedDateUTC'], 191) };
}
