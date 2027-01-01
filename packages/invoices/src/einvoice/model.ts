/**
 * An invoice as DATA: what the European standard (EN 16931) names, filled from
 * the figures and words the page prints.
 *
 * ── NOTHING HERE IS WORKED OUT AGAIN, AND NOTHING IS GUESSED ───────────────
 *
 * The subtotal, the tax, the total and each line's amount are the stored
 * ones. The standard holds the sums between them, so they are HELD against
 * each other here, and one that does not add up is a reason not to make the
 * file — never a figure put right on the quiet: the page would say one thing
 * and the data another, and the data is the invoice.
 *
 * The same goes for words. An address is taken from its parts or it is
 * missing; no line is taken apart to look for a postcode.
 *
 * `invoiceData` therefore answers with both: the data as far as it goes, and
 * every reason it is not enough. Whether a reason holds the invoice back is
 * `decide.ts`'s to say.
 */
import type { DocumentReason } from '@adminium/add-on-host/contracts';

import type { Formats } from '../render/format.ts';
import { currencyDigits, isCurrencyCode } from '../render/format.ts';
import { cancelsLine, saysNothingTaxed, saysSmallBusiness, SOLAR_RATE } from '../render/layout.ts';
import type { LayoutWords } from '../render/words.ts';
import type { SellerSettings } from '../settings.ts';
import { differenceText, isPositive, isZero, productText, ratioOf, roundedText, sumText } from '../shape-money.ts';
import type { BoundDocument, StoredLine } from '../subject.ts';
import { taxesByRate } from '../tax-parts.ts';
import { compactVatId, isCountry, isEu, isIban, isVatId, meansVatId, namesAnIban } from './codes.ts';
import { reasonOf, type ReasonCode } from './reasons.ts';
import { NO_UNIT, unitCode } from './units.ts';

/** How a line, or a whole invoice, is taxed: at a rate, at a rate of nothing, by the customer, or not at all. */
export type TaxCategory = 'S' | 'Z' | 'AE' | 'E';

export interface Party {
  readonly name: string;
  readonly contact: string;
  readonly phone: string;
  readonly email: string;
  /** Up to three lines above the postcode. */
  readonly street: readonly string[];
  readonly postcode: string;
  readonly city: string;
  readonly country: string;
  /** Compact, with the letters of its country; `''` when there is none. */
  readonly vatId: string;
  /** The tax number of the business's own office; the customer has none here. */
  readonly taxNumber: string;
}

export interface DataLine {
  readonly name: string;
  readonly note: string;
  /** The day the line is for, `YYYY-MM-DD`, or `''`. */
  readonly day: string;
  /** Decimal text; below zero for a line that takes something off. */
  readonly quantity: string;
  /** A code of the standard's list of units. */
  readonly unit: string;
  /** Never below zero: the standard gives the sign to the quantity. */
  readonly price: string;
  /** What was taken off the line, or `null`. */
  readonly off: string | null;
  readonly amount: string;
  readonly category: TaxCategory;
  /** A percentage as decimal text. */
  readonly rate: string;
}

/** What is charged beside the lines: the delivery. */
export interface DataCharge {
  readonly name: string;
  /** Below zero where it takes something off. */
  readonly amount: string;
  readonly category: TaxCategory;
  readonly rate: string;
}

export interface DataTax {
  readonly category: TaxCategory;
  readonly rate: string;
  readonly net: string;
  readonly tax: string;
  /** Why no tax is charged; `''` where one is. */
  readonly reason: string;
}

export interface InvoiceData {
  /** `380` an invoice, `381` what takes one back, or a part of it. */
  readonly type: '380' | '381';
  readonly number: string;
  readonly issued: string;
  readonly currency: string;
  readonly notes: readonly string[];
  readonly seller: Party;
  readonly buyer: Party;
  /** What the customer routes it by. */
  readonly buyerReference: string;
  /** The customer's own order number. */
  readonly order: string;
  /** The invoice this one takes back. */
  readonly takesBack: { readonly number: string; readonly issued: string } | null;
  /** The day of the work, or its first and last day. */
  readonly service: { readonly from: string; readonly to: string };
  readonly account: { readonly iban: string; readonly bic: string; readonly holder: string } | null;
  readonly due: string;
  readonly terms: string;
  readonly lines: readonly DataLine[];
  /** Not among the lines, and not in `subtotal`. */
  readonly charge: DataCharge | null;
  readonly taxes: readonly DataTax[];
  /** What the lines come to. */
  readonly subtotal: string;
  /** The same with what is charged beside them: what the tax is on. */
  readonly net: string;
  readonly tax: string;
  readonly total: string;
}

export interface InvoiceDataInput {
  readonly kind: string;
  readonly bound: BoundDocument;
  readonly seller: SellerSettings;
  readonly words: LayoutWords;
  readonly formats: Formats;
  /** A draft is looked at before it is issued: its number and its day are not asked for yet. */
  readonly draft?: boolean;
}

/** The words German law asks for where the customer owes the tax (§ 14a UStG); the data carries them in German, whatever language the page is in. */
export const REVERSE_CHARGE = 'Steuerschuldnerschaft des Leistungsempfängers';

const isDay = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
};

/** Decimal text as a figure is written once: no zeros behind it, no minus before nothing. */
function plain(value: string): string {
  const ratio = ratioOf(value);
  if (ratio === null) return '0';
  const text = roundedText(ratio, 10).replace(/\.?0+$/, '');
  return text === '-0' || text === '' ? '0' : text;
}

/** Basis points as a percentage: 1900 → `19`, 750 → `7.5`. */
const percentOf = (basisPoints: number): string => plain(roundedText({ n: BigInt(Math.round(basisPoints)), d: 100n }, 2));

const negated = (value: string): string => (value.startsWith('-') ? value.slice(1) : isZero(value) ? value : `-${value}`);

/** Whether two figures differ by less than one whole unit of the currency: what the standard allows between a sum of rounded taxes and the tax of the sum. */
function near(a: string, b: string): boolean {
  const off = differenceText(a, b, 6);
  const magnitude = off.startsWith('-') ? off.slice(1) : off;
  return isPositive(differenceText('1', magnitude, 6));
}

export function invoiceData(input: InvoiceDataInput): { readonly data: InvoiceData; readonly reasons: readonly DocumentReason[] } {
  const { kind, bound, seller, words, formats } = input;
  const { body, extras, facts } = bound;
  const draft = input.draft === true;
  const codes = new Set<ReasonCode>();
  const need = (holds: boolean, code: ReasonCode): void => {
    if (!holds) codes.add(code);
  };
  const cancels = facts.cancels;
  // What takes an invoice back, all of it or a part.
  const credits = cancels || facts.corrects;

  // ── the business ──────────────────────────────────────────────────────────
  const head = facts.letterhead;
  const sellerName = (body.logoText !== '' ? body.logoText : head.name).trim();
  const printed = (body.from.length > 0 ? body.from : head.lines).join('\n');
  need(sellerName !== '', 'seller-name');
  need(seller.street !== '', 'seller-street');
  need(seller.postcode !== '', 'seller-postcode');
  need(seller.city !== '', 'seller-city');
  if (seller.postcode !== '' && seller.city !== '') need(printed.includes(seller.postcode) && printed.includes(seller.city), 'seller-address');
  // The one tax setting of old may hold either number; one that reads as a VAT ID is used as one.
  const ownNumber = head.taxNumber.trim();
  const sellerVat = compactVatId(seller.vatId !== '' ? seller.vatId : isVatId(compactVatId(ownNumber)) ? ownNumber : '');
  const sellerTax = isVatId(compactVatId(ownNumber)) ? '' : ownNumber;
  if (sellerVat !== '') need(isVatId(sellerVat), 'seller-vat-form');
  need(sellerVat !== '' || sellerTax !== '', 'seller-tax');
  if (seller.iban !== '') {
    need(isIban(seller.iban), 'iban');
    const toPay = head.paymentInstructions;
    need(toPay.replace(/\s+/g, '').toUpperCase().includes(seller.iban) || !namesAnIban(toPay), 'iban-differs');
  }

  // ── the customer ──────────────────────────────────────────────────────────
  const { postcode, city, country } = facts.customer;
  const street = body.customer.map((line) => line.trim()).filter((line) => line !== '' && !(postcode !== '' && city !== '' && line.includes(postcode) && line.includes(city)));
  need(body.customerName.trim() !== '', 'customer-name');
  need(street.length > 0, 'customer-street');
  need(postcode !== '', 'customer-postcode');
  need(city !== '', 'customer-city');
  need(country !== '', 'customer-country');
  if (country !== '') need(isCountry(country), 'customer-country-form');
  const givenVat = compactVatId(facts.customer.vatId);
  // On what takes an invoice back it stays as that went out.
  if (givenVat !== '') need(isVatId(givenVat) || (credits && /^[A-Z]{2}[0-9A-Z]/.test(givenVat)), 'customer-vat-form');
  // One column may hold either number. What begins as a VAT ID is meant as one.
  const printedVat = compactVatId(facts.customerTaxNumber);
  if (givenVat === '' && !credits && meansVatId(printedVat)) need(isVatId(printedVat), 'customer-vat-form');
  const buyerVat = givenVat !== '' ? givenVat : isVatId(printedVat) ? printedVat : '';

  // ── the document ──────────────────────────────────────────────────────────
  if (!draft) {
    need(body.number.trim() !== '', 'number');
    need(isDay(body.issued), 'issued');
  }
  if (credits) need(extras.references.trim() !== '', 'reference');
  need(isCurrencyCode(facts.currency) && currencyDigits(facts.currency) <= 2, 'currency');

  const rows = facts.storedLines ?? [];
  const lineDays = rows.map((line) => line.date).filter(isDay).sort();
  const { from, to } = facts.servicePeriod;
  const first = isDay(from) ? from : isDay(to) ? to : '';
  const last = isDay(to) ? to : first;
  // The days the lines are for, when every line has one and the invoice names none itself.
  const byLine = first === '' && rows.length > 0 && lineDays.length === rows.length;
  const service = byLine ? { from: lineDays[0]!, to: lineDays.at(-1)! } : { from: first, to: last };
  need(service.from !== '', 'service');
  need(service.from <= service.to, 'service-order');

  const termWord = facts.terms === '' ? '' : termText(facts.terms, words);
  const terms = credits ? words.nothingToPay : isDay(body.due) ? '' : termWord;
  // Of a draft too: a day due is worked out from the terms, and one without either would go out without both.
  if (!credits) need(isDay(body.due) || terms !== '', 'due');

  // ── the figures ───────────────────────────────────────────────────────────
  const scale = facts.scale;
  const subtotal = facts.subtotal ?? '0';
  const tax = facts.tax ?? '0';
  const total = facts.total ?? '0';
  need(rows.length > 0, 'lines');
  need(!isPositive(negated(total)), 'negative');

  // What takes back an invoice without tax is one too, whatever the settings say by now.
  const nothingTaxed = saysNothingTaxed(kind, facts);
  const small = saysSmallBusiness(kind, facts) || nothingTaxed;
  const solar = facts.taxNote === SOLAR_RATE;
  // A small business is exempt, so it has no rate either, not even one of nothing.
  // What takes back tax that was charged before the business became one is right.
  if (facts.smallBusiness && !credits && (solar || !isZero(tax))) codes.add('tax-small');
  const whole: TaxCategory | null = facts.taxNote === 'reverse-charge' ? 'AE' : solar ? 'Z' : facts.taxNote === 'exempt' || small ? 'E' : null;
  // A rate of nothing has no reason in the data (the standard forbids one); the note says which rule it is.
  const wholeReason = whole === 'AE' ? REVERSE_CHARGE : solar ? '' : nothingTaxed ? words.nothingTaxedMention : small ? words.smallBusinessMention : [words.exemptMention, facts.taxNoteText].filter((line) => line !== '').join(' ');
  if (whole !== null) need(isZero(tax), 'tax');
  if (whole === 'AE') {
    need(sellerVat !== '', 'seller-vat-needed');
    need(buyerVat !== '', 'customer-vat-needed');
  }
  /*
   * A customer abroad who is charged no tax: in the EU the customer owes it
   * (`AE`), and anything else — goods sent out of the country, a service that
   * is not taxed here at all — has a category of its own that nothing on the
   * invoice says yet. The page is right; the data would have to guess. A
   * solar system's 0 % is a rate of the country it is set up in.
   */
  if (whole !== null && !small && !solar && isCountry(country) && country !== seller.country && !(whole === 'AE' && isEu(country))) codes.add('tax-abroad');

  const strangeUnits = new Set<string>();
  const untaxed = new Set<string>();
  const groups = new Map<string, { category: TaxCategory; rate: string; points: number; net: string[]; tax: string[]; reasons: string[] }>();
  // The invoice's own rate is for lines of which none has one: the page prints it for no other, and neither does the data.
  const perLine = rows.some((line) => line.taxRate !== null || line.exemptReason !== '');
  const forAll = perLine && !credits ? null : facts.taxRate;
  const taxed = (line: StoredLine, amount: string): { category: TaxCategory; rate: string } => {
    const exempt = line.exemptReason !== '';
    const points = line.taxRate ?? forAll ?? 0;
    const category: TaxCategory = whole ?? (exempt ? 'E' : 'S');
    const rate = category === 'S' ? percentOf(points) : '0';
    // Some lines have a rate and this one has not: that is not an invoice without tax.
    if (category === 'S' && points <= 0) {
      if ([...rows, ...(facts.deliveryLine === null ? [] : [facts.deliveryLine])].some((other) => (other.taxRate ?? 0) > 0)) untaxed.add(line.desc.trim());
      else codes.add('tax-reason');
    }
    const key = `${category} ${rate}`;
    const group = groups.get(key) ?? { category, rate, points, net: [], tax: [], reasons: [] };
    group.net.push(amount);
    group.tax.push(line.tax ?? '0');
    // An invoice without tax may say why line by line as well; where the customer owes the tax, that is the one reason.
    const why = category === 'S' ? [] : whole === null ? [line.exemptReason] : whole === 'E' ? [wholeReason, line.exemptReason] : [wholeReason];
    for (const one of why) if (one !== '' && !group.reasons.includes(one)) group.reasons.push(one);
    groups.set(key, group);
    return { category, rate };
  };
  const lines = rows.map((line): DataLine => {
    const drawn = lineFigures(line, scale, need);
    const { category, rate } = taxed(line, drawn.amount);
    need(line.desc.trim() !== '', 'line-text');
    // A share of a quote is one piece at its amount, whatever the quote counted in.
    const unit = line.share === null ? unitCode(line.unit) : NO_UNIT;
    if (unit === null) strangeUnits.add(line.unit.trim());
    return { name: line.desc.trim(), note: line.options.join(' · '), day: isDay(line.date) ? line.date : '', unit: unit ?? NO_UNIT, ...drawn, category, rate };
  });

  const extra = facts.deliveryLine;
  const charge: DataCharge | null = extra === null ? null : { name: extra.desc, amount: extra.amount!, ...taxed(extra, extra.amount!) };
  const net = sumText(lines.map((line) => line.amount), scale);
  if (rows.length > 0) {
    need(isZero(differenceText(net, subtotal, scale)), 'sum');
    need(isZero(differenceText(sumText([subtotal, charge?.amount ?? '0', tax], scale), total, scale)), 'total');
  }
  // Lines that keep a tax of their own are summed; one rate for the whole invoice has the stored tax.
  // Worked out once for each rate, it is that figure (`invoice@4`).
  const once = facts.taxByRate && perLine && whole === null ? taxesByRate(extra === null ? rows : [...rows, extra], tax, scale) : null;
  const taxes = [...groups.values()].map((group): DataTax => {
    const base = sumText(group.net, scale);
    const charged = group.category !== 'S' ? sumText([], scale) : once !== null ? (once.get(group.points) ?? sumText([], scale)) : perLine ? sumText(group.tax, scale) : tax;
    if (group.category === 'S') need(near(charged, taxOf(base, group.rate)), 'tax');
    return { category: group.category, rate: group.rate, net: base, tax: charged, reason: group.reasons.join('; ') };
  });
  if (whole === null && rows.length > 0) need(isZero(differenceText(sumText(taxes.map((entry) => entry.tax), scale), tax, scale)), 'tax');

  const notes = [facts.title.trim(), cancels ? cancelsLine({ extras, facts, words, formats }) : '', facts.corrects ? facts.creditNote.reason : '', solar ? words.solarRateMention : '', whole === 'AE' || solar ? facts.taxNoteText : '', body.notes.trim()].filter((line) => line !== '');

  const data: InvoiceData = {
    type: credits ? '381' : '380',
    number: body.number.trim(),
    issued: body.issued,
    currency: facts.currency,
    notes,
    seller: { name: sellerName, contact: seller.contactName, phone: seller.contactPhone, email: seller.contactEmail, street: [seller.street], postcode: seller.postcode, city: seller.city, country: seller.country, vatId: sellerVat, taxNumber: sellerTax },
    buyer: { name: body.customerName.trim(), contact: facts.customerContact.trim(), phone: '', email: extras.customerEmail.trim(), street: threeLines(street), postcode, city, country, vatId: buyerVat, taxNumber: '' },
    order: body.poNumber.trim(),
    buyerReference: facts.buyerReference,
    takesBack: credits ? { number: extras.references.trim(), issued: isDay(facts.referenceDate) ? facts.referenceDate : '' } : null,
    service,
    account: seller.iban === '' || credits ? null : { iban: seller.iban, bic: seller.bic, holder: seller.accountHolder },
    due: !credits && isDay(body.due) ? body.due : '',
    terms,
    lines,
    charge,
    taxes,
    subtotal: sumText([subtotal], scale),
    net: sumText([subtotal, charge?.amount ?? '0'], scale),
    tax: sumText([tax], scale),
    total: sumText([total], scale),
  };
  if (strangeUnits.size > 0) codes.add('line-unit');
  if (untaxed.size > 0) codes.add('line-tax');
  const few = (names: ReadonlySet<string>): string => [...names].slice(0, 5).map((name) => name.slice(0, 40)).join(', ');
  return { data, reasons: [...codes].map((code) => reasonOf(code, code === 'line-unit' ? few(strangeUnits) : code === 'line-tax' ? few(untaxed) : '')) };
}

/** The tax a rate makes of a net amount, unrounded enough to compare. */
function taxOf(net: string, rate: string): string {
  const n = ratioOf(net) ?? { n: 0n, d: 1n };
  const r = ratioOf(rate) ?? { n: 0n, d: 1n };
  return roundedText({ n: n.n * r.n, d: n.d * r.d * 100n }, 6);
}

/** The standard has three address lines above the postcode; more are written on the third. */
function threeLines(lines: readonly string[]): readonly string[] {
  return lines.length <= 3 ? lines : [lines[0]!, lines[1]!, lines.slice(2).join(', ')];
}

/** A stored term in the document's words, or as the app wrote it. */
function termText(term: string, words: LayoutWords): string {
  const known: Readonly<Record<string, string>> = { net7: words.termNet7, net14: words.termNet14, net30: words.termNet30, 'on-receipt': words.termOnReceipt };
  return known[term] ?? term;
}

/**
 * A line's quantity, price and what was taken off, so that they come to its
 * stored amount exactly. A line that bills a share of a quote is one piece at
 * its amount: the share is on the page, and the standard has no word for it.
 */
function lineFigures(line: StoredLine, scale: number, need: (holds: boolean, code: ReasonCode) => void): Pick<DataLine, 'quantity' | 'price' | 'off' | 'amount'> {
  const amount = line.amount ?? productText(line.qty, line.rate, scale);
  if (line.share !== null) return signed('1', amount, null, amount);
  const gross = productText(line.qty, line.rate, scale);
  const off = differenceText(gross, amount, scale);
  if (isZero(off)) return signed(line.qty, line.rate, null, amount);
  const finer = finerPrice(line, amount, scale);
  if (finer !== null) return signed(line.qty, finer, null, amount);
  // Less than the quantity times the rate only where the line says what was taken off.
  need(line.discount !== null && line.discount !== 0 && isPositive(off), 'line-sum');
  return signed(line.qty, line.rate, off, amount);
}

/**
 * A price kept to four places is itself rounded: 1300 at 0.3529 is five cents
 * less than the line's 458.82. The amount is what was charged, so the data
 * takes the price it comes from, to as many places as it needs. Only where the
 * two are one price: no further apart than the amount's own rounding, half a
 * coin, and that of the price, half of its fourth place for each piece. `null`
 * for any other difference, and for a line that says something was taken off.
 */
function finerPrice({ qty, rate, discount }: StoredLine, amount: string, scale: number): string | null {
  const [count, sum] = [ratioOf(qty), ratioOf(amount)];
  if ((discount !== null && discount !== 0) || count === null || count.n === 0n || sum === null) return null;
  const each = { n: sum.n * count.d, d: sum.d * count.n };
  const away = differenceText(productText(qty, rate, 9), amount, 9).replace('-', '');
  const pieces = qty.replace('-', '');
  const allowed = sumText([productText('0.5', scale === 0 ? '1' : `0.${'1'.padStart(scale, '0')}`, 9), productText(pieces, '0.00005', 9)], 9);
  if (isPositive(differenceText(away, allowed, 9))) return null;
  return [6, 8, 10].map((places) => roundedText(each, places)).find((finer) => productText(qty, finer, scale) === amount) ?? null;
}

function signed(quantity: string, price: string, off: string | null, amount: string): Pick<DataLine, 'quantity' | 'price' | 'off' | 'amount'> {
  const below = isPositive(negated(price));
  return { quantity: plain(below ? negated(quantity) : quantity), price: plain(below ? negated(price) : price), off, amount };
}
