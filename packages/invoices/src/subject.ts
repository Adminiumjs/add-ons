/**
 * The subject, checked and turned into a document this package can draw.
 *
 * ── TWO LAWS MEET HERE, AND THE JOIN HAS TO BE EXACT ───────────────────────
 *
 * The CONTRACT's wire law is integers: money in minor units of the DOCUMENT's
 * currency — cents for euros, yen for yen, fils for Kuwaiti dinars — and a
 * percentage in basis points (`document-render@1`, asserted by its conformance
 * suite). This package works in decimal TEXT — `qty: "1.5"`, `rate: "180"` —
 * because that is what a person types into the editor and what the surface
 * stores.
 *
 * Both are right for their side, so something has to convert, and the
 * conversion has to be LOSSLESS or the printed total stops matching the stored
 * one. It is, because it only ever goes one way: an integer number of minor
 * units has one exact decimal spelling at the currency's own decimals
 * (`1250` → `"12.50"` in euros, `"1.250"` in dinars, `"1250"` in yen).
 *
 * WHICH currency the units are in is the document's: the `currency` slot when
 * it holds a code, else the subject's own. Adminium converts with the same
 * rule, and a test here renders a yen and a dinar document to prove the two
 * ends agree.
 *
 * ── MISSING_SLOT IS DECIDED HERE, ONCE ─────────────────────────────────────
 *
 * A required slot with a `default` is the ENGINE's to fill — `sequence`, `now`,
 * `connection` — so an empty value for one of those is not a refusal, it is a
 * value that has not been minted yet. Only a required slot with no default can
 * be missing. Getting that backwards would refuse every document that had not
 * been given a number yet, which is all of them at render time.
 *
 * ── STORED FIGURES ARE PRINTED AS STORED ───────────────────────────────────
 *
 * A document built on one of this add-on's shapes arrives with the figures
 * Adminium worked out and stored — each line's amount, the subtotal, the tax,
 * the total, what has been paid and what is still due. Those are what the
 * page prints (`SubjectFacts`), never a second computation of them: a printed
 * total that differed from the stored one by a rounding would be a document
 * the business cannot stand behind. Only a hand-mapped profile, which maps no
 * stored totals, is added up here, by `money.ts`'s own law.
 */

import type { DocumentError, DocumentSubject, OutlineSlot } from '@adminium/add-on-host/contracts';

import { compactVatId, isVatId, namesAnIban } from './einvoice/codes.ts';
import { describe, isPurchaseOrder, PACKING_SLIP, SIGNED_COPY_CHECKS } from './kinds.ts';
import { OWN_FIGURES, OWN_PARTS } from './kinds-by-rate.ts';
import type { InvoiceBody, LineItem } from './document.ts';
import { emptyBody, normalizeInvoiceBody } from './document.ts';
import { currencyDigits, dayIn, isCurrencyCode, minorToDecimal } from './render/format.ts';
import { SOLAR_RATE } from './render/layout.ts';
import { fill, wordsFor } from './render/words.ts';
import { settingsFrom, type InvoiceSettings, type SellerSettings } from './settings.ts';
import { differenceText, isZero, sumText } from './shape-money.ts';
import { inOrder, ownParts, partsOf, takenBack, taxAt, wrongIn, type TaxPart } from './tax-parts.ts';

/**
 * An integer number of minor units → the exact decimal text the money law
 * reads, at the currency's decimals (two when none is said).
 */
export function minorToText(minor: number, scale = 2): string {
  return minorToDecimal(minor, scale);
}

/** Basis points → percent as decimal text. 2000 → `"20"`, 750 → `"7.5"`. */
export function basisPointsToText(bp: number): string {
  if (!Number.isFinite(bp)) return '0';
  const rounded = Math.trunc(bp);
  const negative = rounded < 0;
  const abs = Math.abs(rounded);
  const whole = Math.floor(abs / 100);
  const rest = abs % 100;
  const fraction = rest === 0 ? '' : `.${String(rest).padStart(2, '0').replace(/0$/, '')}`;
  return `${negative ? '-' : ''}${String(whole)}${fraction}`;
}

/**
 * A quantity as the money law wants it.
 *
 * `String(number)` and not `toFixed`: the law parses a decimal, a quantity of
 * three is `"3"` and not `"3.000"`, and JavaScript's own shortest round-trip
 * spelling is exactly the right one — `1.5` prints `"1.5"`. The one thing to
 * keep out is exponent notation, which `parseDecimal` reads as zero; a
 * quantity large enough to reach it is not a quantity.
 */
export function quantityToText(value: unknown): string {
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(number)) return '0';
  const text = String(number);
  return text.includes('e') || text.includes('E') ? number.toFixed(6) : text;
}

function textOf(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

function linesOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(textOf).filter((line) => line !== '');
  const text = textOf(value);
  return text === '' ? [] : text.split('\n').filter((line) => line !== '');
}

/** A date value as `YYYY-MM-DD`, however the connection handed it over. */
function dateOf(value: unknown): string {
  const text = textOf(value);
  // An ISO datetime, an ISO date, or something the database spelled its own
  // way. The first ten characters of an ISO string are the date; anything
  // else is passed through so a locale-formatted column still prints as typed.
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : text;
}

/** A flag the drivers spell four ways: `true`, `1`, `"1"`, `"true"`. */
function flagOf(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value === 'string') return ['1', 'true', 't', 'yes'].includes(value.trim().toLowerCase());
  return false;
}

/** Integer minor units → decimal text, or `null` when the slot holds none. */
function moneyOf(value: unknown, scale: number): string | null {
  return typeof value === 'number' && Number.isFinite(value) ? minorToDecimal(value, scale) : null;
}

/** A plain number the engine passed through (`number` slots), or `null`. */
function numberOf(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : Number.NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * A receipt number in the add-on's receipt series.
 *
 * A number that is only digits is the bare count Adminium's register hands a
 * profile that maps no number of its own — a till's sales or a practice's
 * payments, numbered by the document register rather than by a shape. It is
 * printed after the receipt series' prefix, so the page says `REC-2` and not
 * `2`. Anything else is the app's own number and is printed as the app wrote
 * it: a prefix is never added twice, and never added to a number with letters.
 */
export function inSeries(number: string, prefix: string): string {
  return /^\d+$/.test(number) ? `${prefix}${number}` : number;
}

/**
 * The number of a document that cancels an invoice.
 *
 * It is drawn from the invoice's row, so Adminium hands over the invoice's own
 * number where the row has one, and a bare count where it has none. Two papers
 * never carry one number, so both are printed after the cancellation's prefix:
 * `VOID-INV-0042`, `VOID-7`. An invoice is cancelled once, so the first is
 * given once too. A number the app wrote for the cancellation stays as it is.
 */
export function asCancellation(number: string, invoice: string, prefix: string): string {
  return number.trim() === invoice.trim() ? `${prefix}${number}` : inSeries(number, prefix);
}

/** Every required slot with no engine-supplied default that has no value. */
export function missingSlots(kind: string, subject: DocumentSubject): readonly string[] {
  const missing: string[] = [];
  for (const slot of describe(kind).slots) {
    if (!slot.required || slot.default !== undefined) continue;
    const value = subject.fields[slot.id];
    if (value === undefined || value === null || value === '') missing.push(slot.id);
  }
  return missing;
}

/**
 * The names a line lists, from a list or from text with one name per line;
 * blanks dropped. A true/false is no name — a flag column mapped here by
 * mistake prints nothing rather than the word "true".
 */
function namesOf(value: unknown): string[] {
  if (typeof value === 'boolean') return [];
  return linesOf(Array.isArray(value) ? value.filter((entry) => typeof entry !== 'boolean') : value)
    .map((name) => name.trim())
    .filter((name) => name !== '');
}

/** A line's day and names, as the subject carries them. */
function lineFactsOf(row: Readonly<Record<string, unknown>>): LineFacts {
  return { date: dateOf(row.date).trim(), options: namesOf(row.options) };
}

function itemsFrom(slot: OutlineSlot | undefined, subject: DocumentSubject, scale: number): LineItem[] {
  if (slot === undefined) return [];
  const rows = subject.collections[slot.id] ?? [];
  return rows.map((row, at) => ({
    // The stored id, or the row's ordinal. NEVER a minted one: a random source
    // anywhere in a render path makes the same-subject, same-bytes claim false.
    id: textOf(row.id) === '' ? `row_${String(at)}` : textOf(row.id),
    desc: textOf(row.desc),
    qty: quantityToText(row.qty ?? 1),
    rate: minorToText(typeof row.rate === 'number' ? row.rate : 0, scale),
  }));
}

/** What one piece costs: the exact price where the line has one with more places than the currency, else its amount of money. */
function priceOf(row: Readonly<Record<string, unknown>>, scale: number): string {
  const exact = textOf(row.price).trim();
  return /^-?\d+\.\d+$/.test(exact) && exact.replace(/0+$/, '').split('.')[1]!.length > scale ? exact.replace(/0+$/, '') : minorToText(typeof row.rate === 'number' ? row.rate : 0, scale);
}

/** A count the engine passed through, as the decimal text a figure is printed from, or `null`. */
function countOf(value: unknown): string | null {
  const count = numberOf(value);
  return count === null ? null : quantityToText(count);
}

/**
 * The lines of an order to a supplier.
 *
 * WHICH COLUMNS ARE READ IS THE OUTLINE'S TO SAY, not the row's. The order
 * sent without prices lists no `rate` and no `amount`, so neither is read
 * here for it — a row that carries one anyway (a caller that sent the whole
 * table) yields the same two `null`s as a row that carries none, and nothing
 * after this point has a price to print by mistake.
 */
function orderLinesFrom(slot: OutlineSlot | undefined, subject: DocumentSubject, scale: number): OrderLine[] {
  if (slot === undefined) return [];
  const listed = new Set((slot.columns ?? []).map((column) => column.id));
  const rows = subject.collections[slot.id] ?? [];
  return rows.map((row) => ({
    desc: textOf(row.desc),
    code: textOf(row.code).trim(),
    packs: countOf(row.packs),
    pack: textOf(row.pack).trim(),
    units: countOf(row.units),
    unit: textOf(row.unit).trim(),
    rate: listed.has('rate') ? moneyOf(row.rate, scale) : null,
    amount: listed.has('amount') ? moneyOf(row.amount, scale) : null,
  }));
}

/**
 * The lines of a packing slip: what each is, which variant, its SKU and how
 * many. Read by their own reader, like an order's, so nothing that reads a
 * price off a row — `itemsFrom` makes up a rate of zero — ever sees them.
 */
function packingLinesFrom(slot: OutlineSlot | undefined, subject: DocumentSubject): PackingLine[] {
  if (slot === undefined) return [];
  const rows = subject.collections[slot.id] ?? [];
  return rows.map((row) => ({
    desc: textOf(row.desc),
    variant: textOf(row.variant).trim(),
    sku: textOf(row.sku).trim(),
    qty: countOf(row.qty),
  }));
}

/**
 * The bound values that have NO field in the authored body.
 *
 * The slots the design draws no field for, made concrete. Three of this
 * contract's slots — `customerEmail`, `paidWith`, `tip` — are drawn nowhere in
 * `Invoice Builder.dc.html`, and `references` is a credit note's, which that
 * comp does not draw either. That is not a mistake in the comp: it is the
 * invoice AUTHORING surface, and none of these four is something a person
 * types into a template. They arrive from a record or from a till.
 *
 * So they are not smuggled into `InvoiceBody`. That type is the shape the
 * dashboard's envelope and the server's row already share, and widening it
 * here to hold a value neither of them stores would put this package's copy
 * quietly out of step with two trees that have no reason to change. They ride
 * alongside instead, and the layout draws them from here.
 */
export interface BoundExtras {
  /** A credit note's "this corrects document X". */
  readonly references: string;
  /** A receipt's payment method. */
  readonly paidWith: string;
  /** A receipt's gratuity, as decimal text in the document's currency. `null` when none was mapped. */
  readonly tip: string | null;
  /** Stored with the document. A mapping set to email it sends it there when the document is drawn; otherwise nothing is sent until somebody presses send. */
  readonly customerEmail: string;
  /**
   * An invoice's pay link, as the host gives it: printed under how to pay,
   * an `https` address only, `''` when there is none.
   */
  readonly payUrl: string;
  /** The same link as a code to scan, made by the host; `null` when it gave none (a link too long for one). */
  readonly payQr: PayQr | null;
  /**
   * The day that same link stops opening, as the host gives it beside the
   * link: `YYYY-MM-DD`, or `''` when it gave none (an older host gives the
   * link's text here, which is no day).
   */
  readonly payUntil: string;
  /**
   * The day and the names of each MAPPED line, by the line's position in
   * `body.items` — empty when the lines are the authored template's own. They
   * ride here rather than on `LineItem` for the reason above.
   */
  readonly lines: readonly LineFacts[];
}

/** A code to scan: its modules as rows of `0` and `1`, and the same as a PNG `data:` URI. */
export interface PayQr {
  readonly modules: readonly string[];
  readonly png: string;
}

/** A pay link the page may print: `https`, one line, no longer than an address bar takes. */
export function payUrlOf(value: unknown): string {
  if (typeof value !== 'string') return '';
  const url = value.trim();
  return /^https:\/\/[^\s<>"']{1,2040}$/.test(url) ? url : '';
}

/** A scan code as the host makes one; anything else is no code (the printed link stays). */
export function payQrOf(value: unknown): PayQr | null {
  if (typeof value !== 'object' || value === null) return null;
  const { modules, png } = value as { modules?: unknown; png?: unknown };
  if (!Array.isArray(modules) || modules.length < 21 || modules.length > 177) return null;
  const size = modules.length;
  if (!modules.every((row) => typeof row === 'string' && row.length === size && /^[01]+$/.test(row))) return null;
  if (typeof png !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)) return null;
  return { modules: modules as string[], png };
}

/** The day a pay link stops opening: a real `YYYY-MM-DD` day only; anything else is no day. */
export function payUntilOf(value: unknown): string {
  if (typeof value !== 'string') return '';
  const day = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return '';
  const at = new Date(`${day}T00:00:00.000Z`);
  return Number.isNaN(at.getTime()) || at.toISOString().slice(0, 10) !== day ? '' : day;
}

/** What a line carries besides its figures: the day it is for, and the names printed under it. */
export interface LineFacts {
  /** `YYYY-MM-DD`, or `''`. */
  readonly date: string;
  readonly options: readonly string[];
}

/** One line as a shape stores it: the figures Adminium worked out ride with it. */
export interface StoredLine {
  readonly desc: string;
  readonly qty: string;
  readonly rate: string;
  /** The stored amount, or `null` for a line that has none (it is then drawn as qty × rate). */
  readonly amount: string | null;
  readonly discount: number | null;
  readonly discountKind: string;
  /** A stage of a quote: the share it bills, printed where the quantity goes. */
  readonly share: number | null;
  /** The day the line is for, `YYYY-MM-DD`, or `''`. */
  readonly date: string;
  /** The names printed under the line, in order. */
  readonly options: readonly string[];
  /** What the quantity counts, as the app wrote it; `''` when the line has none. */
  readonly unit: string;
  /** `invoice@3`: the line's own tax rate in basis points, `null` when the line maps none. */
  readonly taxRate: number | null;
  /** `invoice@3`: the tax Adminium stored for the line. */
  readonly tax: string | null;
  /** `invoice@3`: why the line carries no tax, printed in its place; `''` for a taxed line. */
  readonly exemptReason: string;
}

/** A credit note issued against an invoice (`invoice@3`'s `credits` part). */
export interface StoredCredit {
  readonly number: string;
  readonly issuedOn: string;
  readonly amount: string;
  readonly reason: string;
}

export interface StoredPayment {
  readonly number: string;
  readonly paidOn: string;
  readonly method: string;
  readonly amount: string;
  readonly voided: boolean;
}

export interface StatementEntry {
  readonly date: string;
  readonly kind: string;
  readonly number: string;
  readonly amount: string;
  readonly balance: string | null;
}

/**
 * One line of an order to a supplier. The quantity is there twice, as the
 * supplier counts it (packs, and what a pack is called) and as the business
 * does (units, and the unit) — each `null` or empty when its column is
 * unmapped. The two prices are always `null` on the order sent without them.
 */
export interface OrderLine {
  readonly desc: string;
  /** The number the supplier knows the item by, or `''`. */
  readonly code: string;
  readonly packs: string | null;
  readonly pack: string;
  readonly units: string | null;
  readonly unit: string;
  /** What one pack costs, as decimal text in the document's currency. */
  readonly rate: string | null;
  readonly amount: string | null;
}

/** One line of a packing slip. No price: the outline has no column one could arrive through. */
export interface PackingLine {
  readonly desc: string;
  /** Which one of the item — "Ember, M" — or `''`. */
  readonly variant: string;
  readonly sku: string;
  /** How many go in the parcel, as decimal text, or `null` when the row carries none. */
  readonly qty: string | null;
}

/**
 * A picture the host handed over, as the page may draw it: a PNG or a JPEG
 * data URL and its size in pixels. Anything else is no picture.
 */
export interface Picture {
  readonly mediaType: 'image/png' | 'image/jpeg';
  readonly dataUrl: string;
  readonly width: number;
  readonly height: number;
}

/** A picture value exactly as the host makes one, or `null`. Never trusted further than that. */
export function pictureOf(value: unknown): Picture | null {
  if (typeof value !== 'object' || value === null) return null;
  const { mediaType, dataUrl, width, height } = value as Record<string, unknown>;
  if (mediaType !== 'image/png' && mediaType !== 'image/jpeg') return null;
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith(`data:${mediaType};base64,`)) return null;
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(dataUrl)) return null;
  const side = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 8192;
  if (!side(width) || !side(height)) return null;
  return { mediaType, dataUrl, width, height };
}

/** One check on a signed copy: its words, and whether it was ticked. */
export interface SignedCheck {
  /** `''` when the app gave no words: the layout calls it by its number. */
  readonly what: string;
  readonly number: number;
  readonly done: boolean;
}

/** One thing still to put right when the copy was signed. */
export interface SignedSnag {
  readonly what: string;
  /** `YYYY-MM-DD`, or `''`. */
  readonly by: string;
  readonly note: string;
}

/**
 * The checks as printed: one for each answer the app mapped and set, in
 * order, with the words of the same line of `checks`.
 */
function checksFrom(fields: Readonly<Record<string, unknown>>): SignedCheck[] {
  const words = linesOf(fields.checks).map((line) => line.trim());
  const out: SignedCheck[] = [];
  for (let number = 1; number <= SIGNED_COPY_CHECKS; number += 1) {
    const answer = fields[`check${String(number)}`];
    if (answer === undefined || answer === null || answer === '') continue;
    out.push({ what: words[number - 1] ?? '', number, done: flagOf(answer) });
  }
  return out;
}

/**
 * The snags open when the copy was signed, as the app wrote them: a JSON
 * list of `{ what, by, note }`, or plain lines with one snag each. `null`
 * when the app wrote nothing (no list is printed); `[]` when it wrote an
 * empty list (the copy says nothing was left).
 */
function snagsFrom(value: unknown): SignedSnag[] | null {
  const text = textOf(value).trim();
  if (text === '') return null;
  if (text.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
    if (Array.isArray(parsed)) {
      return parsed
        .map((entry): SignedSnag | null => {
          if (typeof entry === 'string') return entry.trim() === '' ? null : { what: entry.trim(), by: '', note: '' };
          if (typeof entry !== 'object' || entry === null) return null;
          const row = entry as Record<string, unknown>;
          const what = textOf(row.what ?? row.text).trim();
          return what === '' ? null : { what, by: dateOf(row.by).trim(), note: textOf(row.note).trim() };
        })
        .filter((snag): snag is SignedSnag => snag !== null);
    }
  }
  return linesOf(text)
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .map((what) => ({ what, by: '', note: '' }));
}

/** The letterhead as the document prints it, from the subject and, behind it, the settings. */
export interface Letterhead {
  readonly name: string;
  readonly lines: readonly string[];
  readonly logo: string;
  readonly taxName: string;
  readonly taxNumber: string;
  readonly paymentInstructions: string;
  readonly footer: string;
  /** The VAT ID, when the settings keep one beside the tax number. */
  readonly vatId: string;
}

/**
 * Everything a document built on a shape (or any richer mapping) carries
 * beyond the authored body — each `null` or empty when its slot is unmapped,
 * which is what keeps a hand-mapped profile drawing exactly as it did.
 */
export interface SubjectFacts {
  /** The ISO code the figures are in, or the authored symbol. */
  readonly currency: string;
  /** The decimals every figure below is written at. */
  readonly scale: number;
  readonly today: string;
  readonly letterhead: Letterhead;
  readonly showPaymentLedger: boolean;
  /** The business charges no tax because it is a small one: an invoice without tax then says so. */
  readonly smallBusiness: boolean;
  /** The business's own country, two capital letters, or `''` when the settings keep none. */
  readonly sellerCountry: string;
  readonly title: string;
  readonly customerContact: string;
  readonly customerTaxNumber: string;
  /** Whether that number is a VAT ID and is printed as one (`invoice@4`; every document before it says "tax number"). */
  readonly customerTaxIsVat: boolean;
  /** Whether the tax is worked out once for each rate, by the invoice's own word: an `invoice@4` of its own or one a note corrects. */
  readonly byRate: boolean;
  readonly taxName: string;
  /** Basis points, or `null`. */
  readonly taxRate: number | null;
  readonly terms: string;
  readonly subtotal: string | null;
  readonly tax: string | null;
  readonly total: string | null;
  /** The delivery of a receipt, an invoice or what takes one back, printed under the subtotal; `null` when unmapped. */
  readonly delivery: string | null;
  /** The same as a line, for the tax and the data of an invoice: never among `storedLines`. `null` without one, and on a receipt. */
  readonly deliveryLine: StoredLine | null;
  readonly paid: string | null;
  readonly balance: string | null;
  readonly status: string;
  readonly voidedOn: string;
  readonly preparedBy: string;
  /** The lines with their stored figures, or `null` when no line carries one. */
  readonly storedLines: readonly StoredLine[] | null;
  readonly payments: readonly StoredPayment[];
  /** `invoice@3`: `reverse-charge`, `exempt`, `solar-zero-rate`, or `''`; the text under the mention; what was refunded and credited. */
  readonly taxNote: string;
  readonly taxNoteText: string;
  readonly refunded: string | null;
  readonly credited: string | null;
  readonly credits: readonly StoredCredit[];
  /** `invoice@4`: the tax is worked out once for each rate, from all its lines together. */
  readonly taxByRate: boolean;
  /** `invoice@4`: what the customer routes the invoice by, or `''`. */
  readonly buyerReference: string;
  /** A credit note: what it credits and why; and, when self-billed, whom it is issued for. */
  readonly creditNote: {
    readonly amount: string | null;
    readonly reason: string;
    readonly selfBilled: boolean;
    readonly payeeName: string;
    readonly payeeLines: readonly string[];
    readonly payeeTaxNumber: string;
    /** The number is a VAT ID by its form, and is named so. */
    readonly payeeTaxIsVat: boolean;
  };
  readonly receipt: {
    readonly amount: string | null;
    readonly invoiceNumber: string;
    readonly invoiceTotal: string | null;
    readonly balanceAfter: string | null;
    readonly voided: boolean;
    /** What the payment was for, when it was not an invoice: the day of the visit, who gave it, the payer's reference. */
    readonly serviceDate: string;
    readonly attendedBy: string;
    /** The same value as `reference` below, kept where the receipt has always read it. */
    readonly reference: string;
  };
  /** The number the document is quoted by besides its own — a payer's claim, a room, an order. */
  readonly reference: string;
  /** The period an invoice charges for, each day `YYYY-MM-DD` or `''`. */
  readonly servicePeriod: { readonly from: string; readonly to: string };
  /**
   * The customer's address in its parts, as an app ready for e-invoices maps
   * it. `ready` is that alone: the country's slot is mapped, filled or not.
   */
  readonly customer: {
    readonly ready: boolean;
    readonly postcode: string;
    readonly city: string;
    /** In capitals: two letters when the app keeps a code. */
    readonly country: string;
    readonly privatePerson: boolean;
    readonly vatId: string;
  };
  /** A document that corrects an invoice: the day that invoice was issued, or `''`. */
  readonly referenceDate: string;
  /** Whether this credit note cancels a whole invoice: drawn from the invoice's own row, with a number of its own. */
  readonly cancels: boolean;
  /**
   * Whether this credit note takes back a part of an invoice and says of which
   * rates: its lines and its figures here are what it takes back, never the
   * invoice's.
   */
  readonly corrects: boolean;
  /** What it takes back is said by the app itself, rate by rate, and not divided as the invoice is. */
  readonly ownFigures: boolean;
  /** What is wrong with them: such a note is never drawn, with an e-invoice or without. */
  readonly ownWrong: readonly ('total' | 'tax')[];
  readonly quote: {
    readonly sentOn: string;
    readonly validUntil: string;
    readonly scope: readonly string[];
    readonly split: readonly string[];
    readonly signedName: string;
    readonly signedOn: string;
    readonly termsVersion: string;
    readonly fingerprint: string;
  };
  readonly statement: {
    readonly periodFrom: string;
    readonly periodTo: string;
    readonly opening: string | null;
    readonly documentsTotal: string | null;
    readonly paymentsTotal: string | null;
    readonly closing: string | null;
    readonly entries: readonly StatementEntry[];
  };
  /** An order to a supplier: whom it goes to, where the goods are to arrive and when, and its lines. */
  readonly purchaseOrder: {
    readonly supplierName: string;
    readonly supplierEmail: string;
    /** The name of the place the goods go to, and the lines of its address. */
    readonly deliverTo: string;
    readonly deliverLines: readonly string[];
    /** `YYYY-MM-DD`, or `''`. */
    readonly expectedBy: string;
    readonly lines: readonly OrderLine[];
  };
  /** What goes in a parcel: whom it is for, where, how it goes, and its lines. Empty for every other kind. */
  readonly packingSlip: {
    readonly shipToName: string;
    readonly shipToLines: readonly string[];
    readonly deliveryService: string;
    readonly lines: readonly PackingLine[];
  };
  /** What a customer signed on site. Empty for every other kind. */
  readonly signedCopy: {
    readonly work: string;
    readonly site: string;
    /** `YYYY-MM-DD`, or `''`. */
    readonly doneOn: string;
    /** The instant as the app stored it, or `''`. */
    readonly signedAt: string;
    readonly signerName: string;
    readonly signerRole: string;
    readonly signature: Picture | null;
    readonly checks: readonly SignedCheck[];
    readonly snags: readonly SignedSnag[] | null;
  };
}

export interface BoundDocument {
  readonly body: InvoiceBody;
  readonly extras: BoundExtras;
  readonly facts: SubjectFacts;
}

/**
 * The letterhead fields a newer Adminium puts in the subject. The copy of the
 * contract this repository vendors predates them, so they are read as
 * optional strings — an older server sends none, and the settings fill in.
 */
type BusinessWithDetails = DocumentSubject['business'] & {
  readonly taxNumber?: unknown;
  readonly paymentInstructions?: unknown;
  readonly footer?: unknown;
};

/** The address kept in its parts, as a letterhead prints one, for a business that typed no lines of its own. */
function addressLines({ street, postcode, city }: SellerSettings): readonly string[] {
  return [street, `${postcode} ${city}`.trim()].filter((line) => line !== '');
}

/**
 * How to pay, with the account said in it. The data inside an e-invoice names
 * the account, and the page has to say the same; a business that typed its
 * account into its own words already does, and they stay as typed — one that
 * typed ANOTHER account too: two on one page would be worse, and the e-invoice
 * is held back until they agree.
 */
function withAccount(letterhead: Letterhead, seller: SellerSettings, asked: boolean): Letterhead {
  if (!asked || seller.iban === '' || namesAnIban(letterhead.paymentInstructions)) return letterhead;
  const iban = `IBAN ${seller.iban.replace(/(.{4})(?=.)/g, '$1 ')}`;
  const account = [seller.accountHolder, iban, seller.bic === '' ? '' : `BIC ${seller.bic}`].filter((line) => line !== '');
  return { ...letterhead, paymentInstructions: [letterhead.paymentInstructions, ...account].filter((line) => line !== '').join('\n') };
}

function letterheadFrom(subject: DocumentSubject, settings: InvoiceSettings): Letterhead {
  const business = subject.business as BusinessWithDetails;
  const given = (value: unknown, fallback: string): string =>
    typeof value === 'string' && value.trim() !== '' ? value : fallback;
  return {
    name: given(business.name, settings.businessName),
    lines: business.lines.length > 0 ? business.lines : settings.businessLines.length > 0 ? settings.businessLines : addressLines(settings.seller),
    logo: given(business.logoDataUrl, settings.logoDataUrl),
    taxName: settings.taxName,
    taxNumber: given(business.taxNumber, settings.taxNumber),
    paymentInstructions: given(business.paymentInstructions, settings.paymentInstructions),
    footer: given(business.footer, settings.footer),
    vatId: settings.seller.vatId,
  };
}

/** Whether the subject maps a value for a slot. */
function present(subject: DocumentSubject, id: string): boolean {
  const value = subject.fields[id];
  return value !== undefined && value !== null && value !== '';
}

/** What the credit note of this number takes back of its invoice, by rate; `null` where the invoice's own figures do not say it. */
function takenBackBy(
  number: string,
  subject: DocumentSubject,
  invoice: { storedLines: readonly StoredLine[] | null; subtotal: string | null; tax: string | null; total: string | null; taxNote: string; byRate: boolean; scale: number },
): TaxPart[] | null {
  const { storedLines: lines, subtotal, tax, total, taxNote, byRate, scale } = invoice;
  const amount = subject.fields.amount;
  // Without the other notes nobody knows what they took already.
  if (subject.collections.credits === undefined || lines === null || subtotal === null || tax === null || total === null || typeof amount !== 'number') return null;
  const parts = partsOf({ lines, subtotal, tax, taxNote, byRate, scale });
  if (parts === null || parts.length === 0) return null;
  const own = textOf(subject.fields.number);
  const notes = inOrder((subject.collections.credits ?? []).map((row) => ({ number: textOf(row.number), day: dateOf(row.issuedOn), amount: typeof row.amount === 'number' ? row.amount : 0, rate: numberOf(row.taxRate) })));
  const at = notes.findIndex((note) => note.number !== '' && (note.number === own || note.number === number));
  // Written after this one: no more of its business. One that is not in the list is the newest.
  const before = at === -1 ? notes : notes.slice(0, at);
  const taken = takenBack(parts, [...before, { number: own, day: '', amount, rate: notes[at]?.rate ?? null }]);
  return taken.length === 0 ? null : taken;
}

/** What this credit note takes back by the app's own figures, or null: it says none. */
function saidBack(subject: DocumentSubject): TaxPart[] | null {
  const figure = (id: string): number => numberOf(subject.fields[id]) ?? 0;
  return ownParts(OWN_PARTS.map((at) => ({ net: figure(`net${String(at)}`), tax: figure(`tax${String(at)}`), rate: numberOf(subject.fields[`taxRate${String(at)}`]) })));
}

/**
 * The delivery of an invoice, as the line it is where the tax is counted. It
 * is printed under the subtotal and not among the lines, and its tax is in the
 * stored one: what the lines' own taxes leave of it.
 *
 * Its rate is the one the app maps. Without one it is taxed as the lines are
 * where they are all taxed alike; where they are not, nobody can tell, and it
 * stays unsaid (the page then prints the tax in one sum, and there is no
 * e-invoice). Lines without a rate of their own have the invoice's, and say so
 * once the delivery has another.
 */
function withDelivery(
  lines: readonly StoredLine[] | null,
  delivery: string | null,
  of: { tax: string | null; taxRate: number | null; deliveryTaxRate: number | null; desc: string; scale: number },
): { storedLines: readonly StoredLine[] | null; deliveryLine: StoredLine | null } {
  if (delivery === null || isZero(delivery) || lines === null) return { storedLines: lines, deliveryLine: null };
  const { desc, scale } = of;
  const tax = of.tax ?? '0';
  const line = (taxRate: number | null, exemptReason: string, own: string | null): StoredLine => ({ desc, qty: '1', rate: delivery, amount: delivery, discount: null, discountKind: '', share: null, date: '', options: [], unit: '', taxRate, tax: own, exemptReason });
  const [first] = lines;
  if (lines.some((one) => one.taxRate !== null || one.exemptReason !== '')) {
    const rest = differenceText(tax, sumText(lines.map((one) => one.tax ?? '0'), scale), scale);
    if (of.deliveryTaxRate !== null) return { storedLines: lines, deliveryLine: line(of.deliveryTaxRate, '', rest) };
    const alike = lines.every((one) => one.taxRate === first!.taxRate && one.exemptReason === first!.exemptReason);
    return { storedLines: lines, deliveryLine: alike ? line(first!.taxRate, first!.exemptReason, rest) : line(null, '', null) };
  }
  if (of.deliveryTaxRate === null || of.taxRate === null || of.deliveryTaxRate === of.taxRate) return { storedLines: lines, deliveryLine: line(null, '', null) };
  const own = taxAt(delivery, of.deliveryTaxRate, scale);
  const theirs = differenceText(tax, own, scale);
  return {
    // Only the sum of them is known, and only the sum is read.
    storedLines: lines.map((one, at) => ({ ...one, taxRate: of.taxRate, tax: at === 0 ? theirs : '0' })),
    deliveryLine: line(of.deliveryTaxRate, '', own),
  };
}

/** A credit note's own lines and figures: one line for each rate it takes back, the highest first. */
function correctionOf(taken: readonly TaxPart[], lines: readonly StoredLine[], about: { desc: string; taxNote: string; scale: number }): { storedLines: StoredLine[]; subtotal: string; tax: string; total: string } {
  const { desc, taxNote, scale } = about;
  const rateOf = (part: TaxPart): number | null => (part.line.startsWith('sales.') ? Number(part.line.slice('sales.'.length)) : null);
  const text = (minor: number): string => minorToDecimal(minor, scale);
  const reasons = [...new Set(lines.map((line) => line.exemptReason).filter((reason) => reason !== ''))].join('; ');
  const sum = (of: 'net' | 'tax'): number => taken.reduce((all, part) => all + part[of], 0);
  return {
    storedLines: [...taken]
      .sort((a, b) => (rateOf(b) ?? -1) - (rateOf(a) ?? -1))
      .map((part) => ({
        desc,
        qty: '1',
        rate: text(part.net),
        amount: text(part.net),
        discount: null,
        discountKind: '',
        share: null,
        date: '',
        options: [],
        unit: '',
        // Under a note that takes the whole invoice out of tax the note says why; else the invoice's lines did.
        taxRate: rateOf(part) ?? (taxNote === '' ? null : 0),
        tax: text(part.tax),
        exemptReason: rateOf(part) === null && taxNote === '' ? reasons : '',
      })),
    subtotal: text(sum('net')),
    tax: text(sum('tax')),
    total: text(sum('net') + sum('tax')),
  };
}

/**
 * Fold the subject's bound values into the authored body.
 *
 * PRECEDENCE, STATED: a MAPPED value wins over an authored one, and an absent
 * mapped value leaves the authored one alone. That is the only order that
 * makes a template useful — the template carries the wording, the terms and
 * the layout, and the record carries this customer's name and this month's
 * lines. The reverse would make every document from a template identical.
 *
 * The CURRENCY is the one exception to "authored wins when unmapped": a
 * document with no authored body is in the subject's currency, never in the
 * empty template's placeholder symbol.
 */
export function documentFrom(
  kind: string,
  subject: DocumentSubject,
  body: Readonly<Record<string, unknown>> | undefined,
  rawSettings?: Readonly<Record<string, unknown>>,
): BoundDocument {
  const authored = body !== undefined;
  const base: InvoiceBody = authored ? normalizeInvoiceBody(body) : emptyBody();
  const outline = describe(kind);
  const has = (id: string): boolean => present(subject, id);
  const settings = settingsFrom(rawSettings);

  const next: InvoiceBody = { ...base };

  if (has('currency')) next.currency = textOf(subject.fields.currency);
  else if (!authored || next.currency === '') next.currency = subject.currency;
  // Minor units are in the DOCUMENT's currency; an authored symbol falls back to the subject's code.
  const scale = currencyDigits(isCurrencyCode(next.currency) ? next.currency : subject.currency);

  /*
   * An order's lines are not an invoice's: they have no `qty` and, on the
   * order sent without prices, no `rate`. They are read once, by their own
   * reader, and never through the two readers below — which would make up a
   * quantity of one for every line and read a price off a row whatever the
   * kind.
   */
  const order = isPurchaseOrder(kind);
  // A packing slip's lines have no price either, and are read by their own reader too.
  const slip = kind === PACKING_SLIP;
  const itemsSlot = outline.slots.find((slot) => slot.id === 'items');
  const items = order || slip ? [] : itemsFrom(itemsSlot, subject, scale);

  /*
   * A packing slip prints the ORDER's number, exactly as mapped, and nothing
   * else: not the number Adminium's register would give the document (that is
   * `subject.number`, and a slip is in no series), and never in the receipt
   * series. Read here, once, from its own slot.
   */
  // A credit note that maps the day of the invoice, in an app ready for e-invoices, takes that whole invoice back. Its `number`
  // says nothing about it: Adminium fills that slot for every document.
  // One that maps an amount of its own and the other notes on the invoice takes back a part.
  const isPart = isPartCredit(kind, subject);
  const cancels = isCancellation(kind, subject);
  if (slip) {
    if (has('orderNumber')) next.number = textOf(subject.fields.orderNumber);
  } else {
    const given = subject.number !== null && subject.number !== '' ? subject.number : has('number') ? textOf(subject.fields.number) : '';
    if (given !== '') next.number = kind === 'receipt' ? inSeries(given, settings.prefixes.receipt) : cancels ? asCancellation(given, textOf(subject.fields.references), settings.cancellationPrefix) : given;
  }

  if (has('issuedAt')) next.issued = dateOf(subject.fields.issuedAt);
  else if (next.issued === '') next.issued = subject.now.iso.slice(0, 10);

  if (has('dueAt')) next.due = dateOf(subject.fields.dueAt);
  if (has('customerName')) next.customerName = textOf(subject.fields.customerName);
  if (has('customerLines')) next.customer = linesOf(subject.fields.customerLines);
  if (has('poNumber')) next.poNumber = textOf(subject.fields.poNumber);

  if (has('taxRate')) next.taxRate = basisPointsToText(Number(subject.fields.taxRate));
  if (has('discountRate')) {
    next.discountRate = basisPointsToText(Number(subject.fields.discountRate));
  }
  if (items.length > 0) next.items = items;
  // An order's note is the record's, like its number, and so is a packing slip's; other kinds map none.
  if ((order || slip) && has('notes')) next.notes = textOf(subject.fields.notes);

  const rows = order || slip ? [] : (subject.collections.items ?? []);
  const storedLines: StoredLine[] | null = rows.some((row) => typeof row.amount === 'number' || typeof row.share === 'number' || textOf(row.unit).trim() !== '')
    ? rows.map((row) => ({
        desc: textOf(row.desc),
        qty: quantityToText(row.qty ?? 1),
        rate: priceOf(row, scale),
        amount: moneyOf(row.amount, scale),
        discount: numberOf(row.discount),
        discountKind: textOf(row.discountKind),
        share: numberOf(row.share),
        ...lineFactsOf(row),
        unit: textOf(row.unit).trim(),
        taxRate: numberOf(row.taxRate),
        tax: moneyOf(row.tax, scale),
        exemptReason: textOf(row.exemptReason).trim(),
      }))
    : null;

  const credits: StoredCredit[] = (subject.collections.credits ?? []).map((row) => ({
    number: textOf(row.number),
    issuedOn: dateOf(row.issuedOn),
    amount: moneyOf(row.amount, scale) ?? minorToText(0, scale),
    reason: textOf(row.reason).trim(),
  }));

  const payments: StoredPayment[] = (subject.collections.payments ?? []).map((row) => ({
    number: textOf(row.number),
    paidOn: dateOf(row.paidOn),
    method: textOf(row.method),
    amount: moneyOf(row.amount, scale) ?? minorToText(0, scale),
    voided: flagOf(row.voided),
  }));

  const entries: StatementEntry[] = (subject.collections.entries ?? []).map((row) => ({
    date: dateOf(row.date),
    kind: textOf(row.kind),
    number: textOf(row.number),
    amount: moneyOf(row.amount, scale) ?? minorToText(0, scale),
    balance: moneyOf(row.balance, scale),
  }));

  const field = (id: string): unknown => subject.fields[id];
  const taxByRate = textOf(field('taxBy')).trim() === 'rate';
  const taxNote = textOf(field('taxNote')).trim().toLowerCase();
  const service = { from: dateOf(field('serviceFrom')).trim(), to: dateOf(field('serviceTo')).trim() };
  const stored = { subtotal: moneyOf(field('subtotal'), scale), tax: moneyOf(field('tax'), scale), total: moneyOf(field('total'), scale) };
  const delivery = moneyOf(field('delivery'), scale);
  const taxed = withDelivery(storedLines, kind === 'invoice' || kind === 'credit-note' ? delivery : null, { ...stored, taxRate: has('taxRate') ? numberOf(field('taxRate')) : null, deliveryTaxRate: numberOf(field('deliveryTaxRate')), desc: wordsFor(subject.locale).delivery, scale });
  const { deliveryLine } = taxed;
  let figures = { storedLines: taxed.storedLines, ...stored };
  let corrects = false;
  let ownFigures = false;
  let ownWrong: SubjectFacts['ownWrong'] = [];
  if (isPart) {
    // Everything read so far is the invoice's. What is left of it from here on is what this note takes back.
    const said = saidBack(subject);
    // What the delivery cost is a part of the invoice like its lines: a note takes it back with them.
    const all = deliveryLine === null ? figures.storedLines : [...(figures.storedLines ?? []), deliveryLine];
    const taken = said ?? takenBackBy(next.number, subject, { ...figures, storedLines: all, subtotal: deliveryLine === null || figures.subtotal === null ? figures.subtotal : sumText([figures.subtotal, deliveryLine.amount!], scale), taxNote, byRate: taxByRate, scale });
    const days = (storedLines ?? []).map((line) => line.date);
    if (service.from === '' && service.to === '' && days.length > 0 && days.every((day) => day !== '')) [service.from, service.to] = [[...days].sort()[0]!, [...days].sort().at(-1)!];
    const words = wordsFor(subject.locale);
    const what = textOf(field('references'));
    corrects = taken !== null;
    ownFigures = said !== null;
    if (said !== null) {
      ownWrong = wrongIn(said, {
        amount: numberOf(field('amount')),
        untaxed: ['reverse-charge', 'exempt', SOLAR_RATE].includes(taxNote),
        lineRates: (all ?? []).map((line) => line.taxRate),
        // The list may hold this very note, which is no other one.
        others: subject.collections.credits === undefined ? null : credits.filter(({ number }) => number === '' || (number !== next.number && number !== textOf(field('number')))).length,
      });
    }
    figures = taken === null ? { storedLines: null, subtotal: null, tax: null, total: null } : correctionOf(taken, all ?? [], { desc: what === '' ? words.kindCreditNote : fill(words.creditAgainst, { number: what }), taxNote, scale });
    // Figures of the app's own come to the amount of the note, or the file is not made: the page never puts them right.
    if (said !== null) figures = { ...figures, total: moneyOf(field('amount'), scale) };
    next.items = [];
    items.length = 0;
  }
  const reference = textOf(field('reference')).trim();
  const facts: SubjectFacts = {
    currency: next.currency,
    scale,
    today: dayIn(subject.now.iso, subject.now.timezone),
    letterhead: withAccount(letterheadFrom(subject, settings), settings.seller, kind === 'invoice' && field('customerCountry') !== undefined),
    showPaymentLedger: settings.showPaymentLedger,
    smallBusiness: settings.smallBusiness,
    sellerCountry: settings.seller.country,
    title: textOf(field('title')),
    customerContact: textOf(field('customerContact')),
    customerTaxNumber: textOf(field('customerTaxNumber')),
    customerTaxIsVat: isVatId(compactVatId(textOf(field('customerTaxNumber')))),
    byRate: taxByRate,
    taxName: textOf(field('taxName')),
    taxRate: has('taxRate') ? numberOf(field('taxRate')) : null,
    terms: textOf(field('terms')),
    subtotal: figures.subtotal,
    tax: figures.tax,
    total: figures.total,
    delivery: isPart ? null : delivery,
    deliveryLine: isPart ? null : deliveryLine,
    paid: moneyOf(field('paid'), scale),
    balance: moneyOf(field('balance'), scale),
    status: textOf(field('status')).toLowerCase(),
    voidedOn: dateOf(field('voidedOn')),
    preparedBy: textOf(field('preparedBy')),
    storedLines: figures.storedLines,
    payments,
    taxNote,
    taxNoteText: textOf(field('taxNoteText')).trim(),
    refunded: moneyOf(field('refunded'), scale),
    credited: moneyOf(field('credited'), scale),
    credits: isPart ? [] : credits,
    // Of a note on a part, the tax of each rate is said by its own lines.
    taxByRate: taxByRate && !isPart,
    buyerReference: textOf(field('buyerReference')).trim(),
    creditNote: {
      amount: kind === 'credit-note' ? moneyOf(field('amount'), scale) : null,
      reason: textOf(field('reason')).trim(),
      selfBilled: flagOf(field('selfBilled')),
      payeeName: textOf(field('payeeName')).trim(),
      payeeLines: linesOf(field('payeeLines')),
      payeeTaxNumber: textOf(field('payeeTaxNumber')).trim(),
      payeeTaxIsVat: isVatId(compactVatId(textOf(field('payeeTaxNumber')))),
    },
    receipt: {
      amount: moneyOf(field('amount'), scale),
      invoiceNumber: textOf(field('invoiceNumber')),
      invoiceTotal: moneyOf(field('invoiceTotal'), scale),
      balanceAfter: moneyOf(field('balanceAfter'), scale),
      voided: flagOf(field('voided')),
      serviceDate: dateOf(field('serviceDate')),
      attendedBy: textOf(field('attendedBy')).trim(),
      reference,
    },
    reference,
    servicePeriod: service,
    customer: {
      ready: subject.fields.customerCountry !== undefined,
      postcode: textOf(field('customerPostcode')).trim(),
      city: textOf(field('customerCity')).trim(),
      country: textOf(field('customerCountry')).trim().toUpperCase(),
      privatePerson: flagOf(field('customerPrivate')),
      vatId: textOf(field('customerVatId')).trim(),
    },
    referenceDate: dateOf(field('referenceDate')).trim(),
    cancels,
    corrects,
    ownFigures,
    ownWrong,
    quote: {
      sentOn: dateOf(field('sentOn')),
      validUntil: dateOf(field('validUntil')),
      scope: linesOf(field('scope')),
      split: linesOf(field('paymentSplit')),
      signedName: textOf(field('signedName')),
      signedOn: dateOf(field('signedOn')),
      termsVersion: textOf(field('termsVersion')),
      fingerprint: textOf(field('fingerprint')),
    },
    statement: {
      periodFrom: dateOf(field('periodFrom')),
      periodTo: dateOf(field('periodTo')),
      opening: moneyOf(field('openingBalance'), scale),
      documentsTotal: moneyOf(field('documentsTotal'), scale),
      paymentsTotal: moneyOf(field('paymentsTotal'), scale),
      closing: moneyOf(field('closingBalance'), scale),
      entries,
    },
    purchaseOrder: {
      supplierName: textOf(field('supplierName')),
      supplierEmail: textOf(field('supplierEmail')).trim(),
      deliverTo: textOf(field('deliverTo')).trim(),
      deliverLines: linesOf(field('deliverLines')),
      expectedBy: dateOf(field('expectedBy')).trim(),
      lines: order ? orderLinesFrom(itemsSlot, subject, scale) : [],
    },
    packingSlip: {
      shipToName: textOf(field('shipToName')),
      shipToLines: linesOf(field('shipToLines')),
      deliveryService: textOf(field('deliveryService')).trim(),
      lines: slip ? packingLinesFrom(itemsSlot, subject) : [],
    },
    signedCopy: {
      work: textOf(field('work')).trim(),
      site: textOf(field('site')).trim(),
      doneOn: dateOf(field('doneOn')).trim(),
      signedAt: textOf(field('signedAt')).trim(),
      signerName: textOf(field('signerName')).trim(),
      signerRole: textOf(field('signerRole')).trim(),
      signature: pictureOf(field('signature')),
      checks: checksFrom(subject.fields),
      snags: snagsFrom(field('snags')),
    },
  };

  return {
    body: next,
    extras: {
      references: textOf(subject.fields.references),
      paidWith: textOf(subject.fields.paidWith),
      tip: moneyOf(subject.fields.tip, scale),
      customerEmail: textOf(subject.fields.customerEmail),
      payUrl: payUrlOf(subject.fields.payUrl),
      payQr: payQrOf(subject.fields.payQr),
      payUntil: payUntilOf(subject.fields.payUntil),
      // Only lines that came from the subject: an authored template's own
      // lines have no day and no names to line up with.
      lines: items.length > 0 ? rows.map(lineFactsOf) : [],
    },
    facts,
  };
}

/** Whether this credit note takes back a part of an invoice whose lines and notes it reads (`invoice@4`), or says its own figures. */
const isPartCredit = (kind: string, subject: DocumentSubject): boolean => kind === 'credit-note' && subject.fields.amount !== undefined && (subject.collections.credits !== undefined || OWN_FIGURES.some(({ id }) => subject.fields[id] !== undefined));

/** Whether it maps what it takes back and what a whole invoice says, and not how the one is a part of the other: drawn, it would take the whole back. */
const saysNoPart = (kind: string, { fields, collections }: DocumentSubject): boolean =>
  kind === 'credit-note' &&
  fields.amount !== undefined &&
  !isPartCredit(kind, { fields, collections } as DocumentSubject) &&
  ((fields.customerCountry !== undefined && fields.referenceDate !== undefined) || (typeof fields.amount === 'number' && typeof fields.total === 'number' && fields.amount !== fields.total));

/** Whether it takes a whole invoice back, drawn from the invoice's own row: it maps the customer's country and the day of the invoice. */
const isCancellation = (kind: string, subject: DocumentSubject): boolean => kind === 'credit-note' && !isPartCredit(kind, subject) && subject.fields.customerCountry !== undefined && subject.fields.referenceDate !== undefined;

/** What a whole cancellation maps and this one does not. */
const lacking = (subject: DocumentSubject): string[] => ['customerCountry', 'referenceDate', 'subtotal', 'tax', 'total', 'items'].filter((id) => subject.fields[id] === undefined && subject.collections[id] === undefined);

/**
 * Whether it is a credit note over nothing with the very number of the invoice
 * it corrects: what comes of a cancellation mapped by half. Nobody could tell
 * the two papers apart, and nothing on this one says what it takes back.
 */
function isInvoiceOverNothing(kind: string, subject: DocumentSubject): boolean {
  if (kind !== 'credit-note') return false;
  // One that can be an original says all of what it takes back: without a figure or the lines it would say something else.
  if (isCancellation(kind, subject)) return lacking(subject).length > 0;
  const { fields, collections } = subject;
  const number = (subject.number !== null && subject.number !== '' ? subject.number : textOf(fields.number)).trim();
  if (number === '' || number !== textOf(fields.references).trim()) return false;
  const own = isPartCredit(kind, subject) ? fields.amount : (fields.total ?? fields.amount);
  if (typeof own === 'number') return own === 0;
  return (collections.items ?? []).every((row) => !row.amount && !row.rate);
}

/** The refusal of a credit note that says an amount, and nothing of the invoice it is a part of; else `null`. */
export function refuseNoPart(kind: string, subject: DocumentSubject): DocumentError | null {
  if (!saysNoPart(kind, subject)) return null;
  return {
    code: 'MISSING_SLOT',
    detail: "a credit note over an amount of its own says how it is a part of the invoice, and this one does not: map 'credits' (all credit notes on the invoice), or its own figures from 'net1', 'tax1' and 'taxRate1' on; one that takes the whole invoice back maps no 'amount'",
  };
}

/** The refusal, or `null` when the subject can be drawn. */
export function refuseSubject(
  kind: string,
  subject: DocumentSubject,
): DocumentError | null {
  const missing = [...missingSlots(kind, subject)];
  // A note on a part of an invoice is read by the books and the tax office: one that names nobody is none.
  if (isPartCredit(kind, subject) && textOf(subject.fields.customerName).trim() === '') missing.push('customerName');
  if (missing.length > 0) {
    return {
      code: 'MISSING_SLOT',
      // Every one of them, not the first: an operator fixing a mapping wants
      // the whole list, and coming back three times for three columns is the
      // experience a first-only refusal gives.
      detail: missing.map((id) => `'${id}' has no value`).join('; '),
    };
  }
  const noPart = refuseNoPart(kind, subject);
  if (noPart !== null) return noPart;
  if (isInvoiceOverNothing(kind, subject)) {
    return {
      code: 'MISSING_SLOT',
      detail: `a cancellation says all of what it takes back, and this one is mapped by half: map ${lacking(subject).map((id) => `'${id}'`).join(', ')}`,
    };
  }
  return null;
}
