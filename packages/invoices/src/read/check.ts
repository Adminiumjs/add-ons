/**
 * Our own short look at an invoice somebody was sent: do its sums come out, is
 * there what German law asks for, do its numbers have the right form.
 *
 * It is not the official check and never says so: that one has some two
 * hundred rules and lists of codes. What it can say is worth having anyway,
 * because these are the points for which one writes back to the sender.
 *
 * Sums are held exactly, as the standard holds them, with its two exceptions:
 * the tax of a rate may be off by less than one whole unit (it may be the sum
 * of taxes rounded line by line), and a line by its rounding.
 */
import { compactVatId, isEu, isIban, isVatId } from '../einvoice/codes.ts';
import { currencyDigits, isCurrencyCode } from '../render/format.ts';
import { differenceText, isPositive, isZero, ratioOf, roundedText, sumText } from '../shape-money.ts';
import { isDay, type ReadInvoice, type ReadLine, type ReadParty } from './model.ts';

/** `wrong` doesn't fit; `look` may be right and wants a look. */
export type Tone = 'wrong' | 'look';

export type FindingCode =
  | 'no-number' | 'no-issued' | 'no-currency' | 'no-lines' | 'no-total'
  | 'no-seller' | 'no-seller-address' | 'no-seller-tax' | 'no-buyer' | 'no-buyer-address'
  | 'no-service' | 'no-line-text' | 'no-reason'
  | 'sum-line' | 'sum-lines' | 'sum-net' | 'sum-bases' | 'sum-tax' | 'sum-taxes' | 'sum-gross' | 'sum-due'
  | 'vat-form' | 'iban-form' | 'both-vat' | 'currency-mix' | 'type' | 'short-profile' | 'due-before'
  | 'figure' | 'day' | 'twice' | 'hidden' | 'long' | 'account';

export interface Finding {
  readonly code: FindingCode;
  readonly tone: Tone;
  /** What the sentence names: figures as decimal text, a name in the file, the lines it is about. */
  readonly values: Readonly<Record<string, string>>;
}

/** The kinds of document that ask for money or give it back; others (an order, a quote) are none of them. */
export const TYPES: ReadonlyMap<string, 'invoice' | 'credit' | 'corrected' | 'part' | 'deposit' | 'self'> = new Map(Object.entries({
  '380': 'invoice', '381': 'credit', '384': 'corrected', '326': 'part', '386': 'deposit', '389': 'self', '261': 'self',
  '875': 'part', '876': 'part', '877': 'invoice', '396': 'credit', '383': 'invoice', '388': 'invoice', '390': 'invoice', '393': 'invoice', '751': 'invoice', '80': 'invoice', '82': 'invoice', '84': 'invoice', '81': 'credit', '83': 'credit', '325': 'invoice', '395': 'invoice', '575': 'invoice', '623': 'invoice', '780': 'invoice',
} as const));

export type Profile = 'xrechnung' | 'peppol' | 'en16931' | 'extended' | 'basic' | 'basic-wl' | 'minimum' | 'other';

/** What the file says it follows, by the names in use. */
export function profileOf(guideline: string): Profile {
  const said = guideline.toLowerCase();
  if (said.includes('xrechnung') || said.includes('xeinkauf')) return 'xrechnung';
  if (said.includes('peppol')) return 'peppol';
  if (said.includes('basicwl')) return 'basic-wl';
  if (said.includes('minimum')) return 'minimum';
  if (said.includes('extended')) return 'extended';
  if (/basic\b/.test(said)) return 'basic';
  return /^urn:cen\.eu:en16931:2017$/.test(said) || said.includes('comfort') ? 'en16931' : 'other';
}

/** Whether two figures differ by less than `room`. */
function within(a: string, b: string, room: string): boolean {
  const off = differenceText(a, b, 12);
  return isPositive(differenceText(room, off.startsWith('-') ? off.slice(1) : off, 12));
}

const times = (a: string, b: string): string => {
  const [x, y] = [ratioOf(a) ?? { n: 0n, d: 1n }, ratioOf(b) ?? { n: 0n, d: 1n }];
  return roundedText({ n: x.n * y.n, d: x.d * y.d }, 12);
};
const over = (a: string, b: string): string => {
  const [x, y] = [ratioOf(a) ?? { n: 0n, d: 1n }, ratioOf(b) ?? { n: 1n, d: 1n }];
  return roundedText({ n: x.n * y.d, d: x.d * y.n }, 12);
};

/** `wrong` without a town or a postcode; without a street it may be a post box, or a large customer's own postcode. */
const unplaced = (one: ReadParty): Tone => (one.postcode === '' || one.city === '' ? 'wrong' : 'look');
const placed = (one: ReadParty): boolean => one.street.length > 0 && one.postcode !== '' && one.city !== '';

/** A figure worked out to twelve places, without the zeros nobody wrote; two places stay. */
const plainly = (value: string): string => value.replace(/(\.\d\d\d*?)0+$/, '$1');

/** What the line's quantity, price and changes come to. */
function lineSum(line: ReadLine): string {
  const gross = line.per === '' || isZero(line.per) ? times(line.quantity, line.price) : over(times(line.quantity, line.price), line.per);
  return line.changes.reduce((sum, one) => (one.added ? sumText([sum, one.amount], 12) : differenceText(sum, one.amount, 12)), gross);
}

export function check(invoice: ReadInvoice): readonly Finding[] {
  const out: Finding[] = [];
  const say = (holds: boolean, code: FindingCode, tone: Tone, values: Finding['values'] = {}): void => {
    if (!holds) out.push({ code, tone, values: values['should'] === undefined ? values : { ...values, should: plainly(values['should']) } });
  };
  const { seller, buyer, totals, lines, taxes } = invoice;
  const profile = profileOf(invoice.guideline);
  // The two shortest profiles have no lines at all: that is said once, not point by point.
  const short = profile === 'minimum' || profile === 'basic-wl';
  const digits = currencyDigits(invoice.currency);
  /** Two of the last decimal: what rounding the price, and then the line, can come to. */
  const cents = roundedText({ n: 21n, d: 10n ** BigInt(digits + 1) }, digits + 1);
  const least = roundedText({ n: 1n, d: 10n ** BigInt(digits) }, digits);

  // ── is it one, and whose ──────────────────────────────────────────────────
  say(!short, 'short-profile', 'wrong');
  say(TYPES.has(invoice.type), 'type', 'look', { value: invoice.type });
  say(invoice.number !== '', 'no-number', 'wrong');
  say(invoice.issued !== '', 'no-issued', 'wrong');
  say(isCurrencyCode(invoice.currency), 'no-currency', 'wrong');
  say(seller.name !== '', 'no-seller', 'wrong');
  say(placed(seller), 'no-seller-address', unplaced(seller));
  say(seller.vatId !== '' || seller.taxNumber !== '' || (invoice.agent !== null && invoice.agent.vatId !== ''), 'no-seller-tax', seller.country === '' || isEu(seller.country) ? 'wrong' : 'look');
  say(buyer.name !== '', 'no-buyer', 'wrong');
  say(placed(buyer), 'no-buyer-address', unplaced(buyer));
  const served = invoice.delivered !== '' || invoice.from !== '' || invoice.to !== '' || (lines.length > 0 && lines.every((line) => line.apart || line.from !== '' || line.to !== ''));
  say(served || short, 'no-service', 'look');
  if (!short) {
    say(lines.length > 0, 'no-lines', 'wrong');
    say(lines.every((line) => line.name !== ''), 'no-line-text', 'wrong');
  }

  // ── the sums ──────────────────────────────────────────────────────────────
  const counted = lines.filter((line) => !line.apart);
  const off = counted.filter((line) => line.quantity !== '' && line.price !== '' && line.amount !== '' && !within(lineSum(line), line.amount, cents));
  say(off.length === 0, 'sum-line', 'wrong', { lines: off.slice(0, 5).map((line) => line.id).join(', ') });
  const same = (a: string, b: string): boolean => within(a, b, least);
  const lineTotal = sumText(counted.map((line) => line.amount), 12);
  if (counted.length > 0 && totals.lines !== '') say(same(lineTotal, totals.lines), 'sum-lines', 'wrong', { is: totals.lines, should: lineTotal });
  const less = sumText(invoice.changes.filter((one) => !one.added).map((one) => one.amount), 12);
  const more = sumText(invoice.changes.filter((one) => one.added).map((one) => one.amount), 12);
  if (totals.lines !== '' && totals.net !== '') {
    const net = sumText([differenceText(totals.lines, less, 12), more], 12);
    say(same(net, totals.net), 'sum-net', 'wrong', { is: totals.net, should: net });
  }
  if (taxes.length > 0 && totals.net !== '') {
    const bases = sumText(taxes.map((one) => one.net), 12);
    say(same(bases, totals.net), 'sum-bases', 'wrong', { is: totals.net, should: bases });
  }
  for (const one of taxes) {
    if (one.rate === '' || one.net === '' || one.tax === '') continue;
    const should = over(times(one.net, one.rate), '100');
    say(within(should, one.tax, '1'), 'sum-tax', 'wrong', { is: one.tax, should, rate: one.rate });
  }
  if (taxes.length > 0 && totals.tax !== '') {
    const sum = sumText(taxes.map((one) => one.tax), 12);
    say(same(sum, totals.tax), 'sum-taxes', 'wrong', { is: totals.tax, should: sum });
  }
  if (totals.net !== '' && totals.gross !== '') {
    const gross = sumText([totals.net, totals.tax], 12);
    say(same(gross, totals.gross), 'sum-gross', 'wrong', { is: totals.gross, should: gross });
  }
  say(totals.due !== '', 'no-total', 'wrong');
  if (totals.gross !== '' && totals.due !== '') {
    const due = sumText([differenceText(totals.gross, totals.paid, 12), totals.rounding], 12);
    say(same(due, totals.due), 'sum-due', 'wrong', { is: totals.due, should: due });
  }

  // ── tax, numbers, days ────────────────────────────────────────────────────
  say(taxes.every((one) => !['E', 'AE', 'K', 'G', 'O'].includes(one.category) || one.reason !== '' || one.code !== ''), 'no-reason', 'wrong');
  if (taxes.some((one) => one.category === 'AE')) say(seller.vatId !== '' && buyer.vatId !== '', 'both-vat', 'wrong');
  for (const one of [seller, buyer]) {
    const vat = compactVatId(one.vatId);
    // Outside the EU a tax ID may look like anything.
    if (vat !== '' && (isEu(one.country) || one.country === '')) say(isVatId(vat), 'vat-form', 'look', { value: one.vatId });
  }
  for (const { iban } of invoice.payments) {
    const account = iban.replace(/\s+/g, '').toUpperCase();
    // What begins with a country and two digits means to be an IBAN; other accounts have other forms.
    if (/^[A-Z]{2}\d{2}/.test(account)) say(isIban(account), 'iban-form', 'wrong', { value: iban });
  }
  if (isDay(invoice.due) && isDay(invoice.issued)) say(invoice.due >= invoice.issued, 'due-before', 'look');
  const strangers = invoice.currencies.filter((one) => one !== invoice.currency);
  say(strangers.length === 0, 'currency-mix', 'wrong', { value: strangers.slice(0, 5).join(', ') });

  // ── what the reading itself found odd ─────────────────────────────────────
  for (const what of ['figure', 'day', 'twice', 'hidden', 'long'] as const) {
    const those = invoice.doubts.filter((one) => one.what === what);
    if (those.length === 0) continue;
    const value = [...new Set(those.map((one) => (one.value === '' ? one.where : `${one.where}: ${one.value}`)))].slice(0, 5).join(' · ');
    say(false, what, what === 'long' ? 'look' : 'wrong', { value });
  }
  // No check can see whose account it is, and that is where the money goes.
  if (invoice.payments.some((one) => one.iban !== '') && !isZero(totals.due) && isPositive(totals.due)) say(false, 'account', 'look');
  return out.sort((a, b) => (a.tone === b.tone ? 0 : a.tone === 'wrong' ? -1 : 1));
}
