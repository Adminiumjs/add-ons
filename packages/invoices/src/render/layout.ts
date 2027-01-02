/**
 * ONE LAYOUT, TWO RENDERERS — the reason this file exists at all.
 *
 * HTML and PDF are two ways of drawing the SAME document, and the failure this
 * file is built to prevent is the ordinary one: the two drift, somebody
 * downloads the PDF of an invoice they just previewed, and the two disagree
 * about what was on it. That is not a cosmetic bug on a document a customer is
 * asked to pay.
 *
 * So neither renderer decides anything. This module turns a body, its bound
 * extras and the subject's facts into a flat list of BLOCKS, and `html.ts` and
 * `pdf.ts` each know only how to draw those. A block that one of them cannot
 * draw is a block neither of them draws, because it would have to be added
 * here first.
 *
 * ── THE ANATOMY IS THE PRINTED COPY'S ──────────────────────────────────────
 *
 * One sheet for every kind, top to bottom: the letterhead (mark, name, the
 * business's own lines and tax number) → who it is for, beside the facts (the
 * kind and its number, the days, the terms) → the title → a quote's scope →
 * the lines → the totals → the payments so far and the amount due → a quote's
 * acceptance → the pay box beside the footer → the signature line. An order
 * to a supplier keeps the same sheet with its own middle: where the goods are
 * to arrive, the lines counted in packs and in units, and one total. A signed
 * copy and a packing slip each have a sheet of their own, and neither holds
 * a figure (`signedCopyLayout`, `packingSlipLayout`). A void
 * document carries the word across the sheet and the day it was voided —
 * NEVER the reason, which is the business's alone.
 *
 * ── STORED FIGURES, OR ADDED UP HERE ───────────────────────────────────────
 *
 * A document built on a shape carries its stored figures (`SubjectFacts`) and
 * they are printed as they are. A hand-mapped or authored document carries
 * none, and is added up by `money.ts`'s law, as it always was. The two paths
 * meet in one formatter, so the sign and the decimals are the currency's in
 * both.
 */

import type { InvoiceBody, LineItem } from '../document.ts';
import { isPurchaseOrder, PACKING_SLIP, PURCHASE_ORDER, PURCHASE_ORDER_UNPRICED, SIGNED_COPY } from '../kinds.ts';
import { lineMinor, taxBreakdown, totalsOf } from '../money.ts';
import { taxesByRate } from '../tax-parts.ts';
import { differenceText, isPositive, isZero, productText, sumText } from '../shape-money.ts';
import type { BoundExtras, LineFacts, OrderLine, PayQr, Picture, StoredLine, StoredPayment, SubjectFacts } from '../subject.ts';
import { minorToDecimal, type Formats } from './format.ts';
import { fill, type LayoutWords } from './words.ts';

export type { LayoutWords } from './words.ts';

/** The business's mark and name, and the lines beside them. */
export interface LetterheadBlock {
  readonly kind: 'letterhead';
  readonly name: string;
  /** The first letter of the name, drawn on the accent where there is no image. */
  readonly letter: string;
  /** A `data:` URI; drawn in HTML only. */
  readonly image: string;
  readonly lines: readonly string[];
}

export interface PartiesBlock {
  readonly kind: 'parties';
  readonly toLabel: string;
  readonly toName: string;
  readonly toLines: readonly string[];
  /**
   * `words` marks a value that is somebody's words — a name, a reference —
   * rather than a figure or a day: it may wrap on a till roll, and it keeps
   * its own direction on a right-to-left page.
   */
  readonly meta: readonly { readonly label: string; readonly value: string; readonly words?: boolean }[];
}

export interface TitleBlock {
  readonly kind: 'title';
  readonly text: string;
}

export interface ItemsBlock {
  readonly kind: 'items';
  readonly columns: readonly { readonly label: string; readonly align: 'left' | 'right' }[];
  /**
   * `note` is small print under the line's description: the names chosen on
   * it, a reduction, what a payment was against — one per `\n`-separated line.
   */
  readonly rows: readonly { readonly cells: readonly string[]; readonly note: string }[];
  /**
   * Set when the first column is the day each line is for, drawn before the
   * description. Only lines that carry a day make one, and never on a till
   * roll, where the day goes under the line instead — so a document whose
   * lines carry none is laid out exactly as it always was.
   */
  readonly lead?: true;
}

export interface LadderBlock {
  readonly kind: 'ladder';
  readonly rows: readonly {
    readonly label: string;
    readonly value: string;
    readonly emphasis: boolean;
  }[];
}

/** "Payments so far": each unvoided payment, and the amount still due, in bold. */
export interface LedgerBlock {
  readonly kind: 'ledger';
  readonly heading: string;
  readonly rows: readonly { readonly date: string; readonly method: string; readonly amount: string }[];
  readonly dueLabel: string;
  readonly due: string;
}

/** A quote's acceptance: the name typed, and the line under it. */
export interface SignedBlock {
  readonly kind: 'signed';
  readonly heading: string;
  readonly name: string;
  readonly line: string;
}

export interface PassageBlock {
  readonly kind: 'passage';
  readonly heading: string;
  readonly lines: readonly string[];
}

/** The pay box and the footer beside it, at the foot of the sheet. */
export interface FootBlock {
  readonly kind: 'foot';
  readonly payLabel: string;
  readonly payLines: readonly { readonly text: string; readonly strong: boolean }[];
  /**
   * An unpaid invoice's pay link, under how to pay, and its code to scan when
   * the host made one. Absent otherwise — so a document without one draws to
   * the bytes it always did. `until` is the line under them saying the day the
   * link stops opening, with its weekday; absent when the host gave no day.
   */
  readonly payOnline?: { readonly line: string; readonly url: string; readonly qr: PayQr | null; readonly until?: string };
  readonly footLabel: string;
  readonly footText: string;
}

export interface SignatureBlock {
  readonly kind: 'signature';
  readonly text: string;
}

/** A signed copy's checks: each one's words, and "Yes" or "No". */
export interface ChecksBlock {
  readonly kind: 'checks';
  readonly heading: string;
  readonly rows: readonly { readonly label: string; readonly answer: string; readonly done: boolean }[];
}

/**
 * What was still to put right when a copy was signed: what, by when, and a
 * note under it. No rows prints `empty` ("Nothing was left to put right.").
 */
export interface SnagsBlock {
  readonly kind: 'snags';
  readonly heading: string;
  readonly rows: readonly { readonly what: string; readonly by: string; readonly note: string }[];
  readonly empty: string;
}

/**
 * Who signed: the signature as the picture itself, when the host handed one
 * over, then the name and role, then when. Kept whole on one page.
 */
export interface SignoffBlock {
  readonly kind: 'signoff';
  readonly heading: string;
  readonly picture: Picture | null;
  /** What the picture is, for a reader that cannot see it. */
  readonly pictureLabel: string;
  readonly name: string;
  readonly time: string;
}

export type Block =
  | LetterheadBlock
  | PartiesBlock
  | TitleBlock
  | ItemsBlock
  | LadderBlock
  | LedgerBlock
  | SignedBlock
  | PassageBlock
  | FootBlock
  | SignatureBlock
  | ChecksBlock
  | SnagsBlock
  | SignoffBlock;

export interface Document {
  readonly locale: string;
  /** Right-to-left is a property of the DOCUMENT's language, not the viewer's. */
  readonly rtl: boolean;
  readonly accent: string;
  /** The word drawn across a void document, or `null`. */
  readonly voidMark: string | null;
  /** The title the page is known by: the kind and its number. */
  readonly name: string;
  readonly blocks: readonly Block[];
  /**
   * A line at the foot of EVERY page, with the page's number — `page` holds
   * `{page}` and `{pages}`. Only a signed copy has one; every other kind is
   * laid out exactly as it always was.
   */
  readonly footer?: { readonly text: string; readonly page: string };
}

export interface LayoutInput {
  readonly kind: string;
  readonly body: InvoiceBody;
  readonly extras: BoundExtras;
  readonly facts: SubjectFacts;
  readonly words: LayoutWords;
  readonly formats: Formats;
  readonly locale: string;
  readonly rtl: boolean;
  /** Whether the body was authored (a template) rather than drawn from a mapping alone. */
  readonly authored: boolean;
  /** Whether the sheet is a till roll: too narrow for a column of days, so a line's day goes under it. */
  readonly narrow?: boolean;
  /** Whether an original of this document is kept: this is a copy, and says so with its day. */
  readonly copy?: boolean;
}

const TERM_WORDS: Readonly<Record<string, keyof LayoutWords>> = {
  net7: 'termNet7',
  net14: 'termNet14',
  net30: 'termNet30',
  'on-receipt': 'termOnReceipt',
};

/*
 * The ways to pay the page has a word for, and the spellings apps store them
 * in. An app's enum is its own — a practice writes `transfer`, a till
 * `gift_card`, a bank export `CREDIT_CARD` — so the value is read without its
 * case and with `_` and spaces as `-`, and every spelling here is one a real
 * app stores. A value that is not here is printed exactly as the app wrote it:
 * a method guessed wrong on a receipt is worse than one left in the app's own
 * words.
 */
const METHOD_WORDS: Readonly<Record<string, keyof LayoutWords>> = {
  'bank-transfer': 'methodBankTransfer',
  banktransfer: 'methodBankTransfer',
  bank: 'methodBankTransfer',
  transfer: 'methodBankTransfer',
  wire: 'methodBankTransfer',
  'wire-transfer': 'methodBankTransfer',
  card: 'methodCard',
  'credit-card': 'methodCard',
  creditcard: 'methodCard',
  'debit-card': 'methodCard',
  debitcard: 'methodCard',
  'bank-card': 'methodCard',
  cheque: 'methodCheque',
  check: 'methodCheque',
  cash: 'methodCash',
  'gift-card': 'methodGiftCard',
  giftcard: 'methodGiftCard',
  qr: 'methodQr',
  'qr-code': 'methodQr',
  other: 'methodOther',
};

/** A stored payment method in the document's language, or the value as the app wrote it. */
export function methodWord(value: string, words: LayoutWords): string {
  const key: unknown = METHOD_WORDS[value.trim().toLowerCase().replace(/[\s_]+/g, '-')];
  // Read through `typeof`: a stored `constructor` or `toString` finds the
  // object's own members, not a word, and is printed as written like any other.
  const word: unknown = typeof key === 'string' ? words[key as keyof LayoutWords] : undefined;
  return typeof word === 'string' ? word : value;
}

const KIND_WORDS: Readonly<Record<string, keyof LayoutWords>> = {
  invoice: 'kindInvoice',
  receipt: 'kindReceipt',
  'credit-note': 'kindCreditNote',
  quote: 'kindQuote',
  statement: 'kindStatement',
  // One word for both: the sheet a supplier holds says what it is, not what was left off it.
  [PURCHASE_ORDER]: 'kindPurchaseOrder',
  [PURCHASE_ORDER_UNPRICED]: 'kindPurchaseOrder',
};

/** A stored enum value in the document's language, or the value as typed. */
function named(value: string, map: Readonly<Record<string, keyof LayoutWords>>, words: LayoutWords): string {
  const key = map[value];
  return key === undefined ? value : words[key];
}

function row(label: string, value: string): { label: string; value: string; words?: boolean } | null {
  return value === '' ? null : { label, value };
}

/** A row whose value is somebody's words, not a figure. */
function wordsRow(label: string, value: string): { label: string; value: string; words: boolean } | null {
  return value === '' ? null : { label, value, words: true };
}

function notEmpty<T>(value: T | null): value is T {
  return value !== null;
}

/** Hundredths (the hand-mapped law's unit) as exact decimal text. */
const hundredths = (minor: number): string => minorToDecimal(minor, 2);

/** First and last four characters of a fingerprint, as the sheet prints it. */
function shortPrint(print: string): string {
  return print.length <= 10 ? print : `${print.slice(0, 4)}…${print.slice(-4)}`;
}

export function layout(input: LayoutInput): Document {
  if (input.kind === SIGNED_COPY) return signedCopyLayout(input);
  if (input.kind === PACKING_SLIP) return packingSlipLayout(input);
  const { kind, body, facts, words, formats } = input;
  const isVoid = facts.status === 'void' || (kind === 'receipt' && facts.receipt.voided);
  const voidDay = facts.voidedOn === '' ? '' : formats.day(facts.voidedOn);
  const selfBilled = kind === 'credit-note' && facts.creditNote.selfBilled;
  const kindWord = selfBilled ? words.selfBilledTitle : facts.cancels ? words.kindCancellation : words[KIND_WORDS[kind] ?? 'kindInvoice'];

  const blocks: Block[] = [letterheadBlock(input)];
  blocks.push(partiesBlock(input, kindWord, isVoid, voidDay));

  const title = titleOf(input, kindWord);
  if (title !== '') blocks.push({ kind: 'title', text: title });

  if (kind === 'quote' && facts.quote.scope.length > 0) {
    blocks.push({ kind: 'passage', heading: '', lines: facts.quote.scope });
  }

  if (kind === 'statement') {
    blocks.push(...statementBlocks(input));
  } else if (isPurchaseOrder(kind)) {
    blocks.push(...purchaseOrderBlocks(input));
  } else if (kind === 'receipt' && facts.receipt.amount !== null && !hasLines(input)) {
    blocks.push(...paymentReceiptBlocks(input));
  } else if (kind === 'credit-note' && facts.creditNote.amount !== null && !hasLines(input)) {
    blocks.push(...creditNoteBlocks(input, kindWord));
  } else {
    blocks.push(...documentBlocks(input, isVoid));
  }

  if (kind === 'quote' && facts.quote.signedName !== '') {
    const parts = [
      facts.quote.signedOn === '' ? '' : formats.day(facts.quote.signedOn),
      facts.quote.termsVersion === '' ? '' : fill(words.termsVersion, { version: facts.quote.termsVersion }),
      facts.quote.fingerprint === '' ? '' : fill(words.fingerprint, { print: shortPrint(facts.quote.fingerprint) }),
    ].filter((part) => part !== '');
    blocks.push({ kind: 'signed', heading: words.acceptedAndSigned, name: facts.quote.signedName, line: parts.join(' · ') });
  }

  if (kind === 'credit-note' && facts.creditNote.reason !== '') blocks.push({ kind: 'passage', heading: words.why, lines: [facts.creditNote.reason] });
  const mentions = [
    facts.taxNote === 'reverse-charge' ? words.reverseChargeMention : facts.taxNote === 'exempt' ? words.exemptMention : facts.taxNote === SOLAR_RATE ? words.solarRateMention : '',
    facts.taxNote === '' ? '' : facts.taxNoteText,
    selfBilled ? words.selfBilledMention : '',
    facts.cancels ? `${cancelsLine(input)} ${words.nothingToPay}` : '',
    saysSmallBusiness(kind, facts) ? words.smallBusinessMention : saysNothingTaxed(kind, facts) ? words.nothingTaxedMention : '',
  ].filter((line) => line !== '');
  if (mentions.length > 0 && kind !== 'statement') blocks.push({ kind: 'passage', heading: '', lines: mentions });

  if (body.notes !== '') blocks.push({ kind: 'passage', heading: words.notes, lines: [body.notes] });

  const foot = footBlock(input, isVoid, voidDay);
  if (foot !== null) blocks.push(foot);

  const signature = [
    facts.letterhead.name !== '' ? facts.letterhead.name : body.logoText,
    facts.preparedBy === '' ? formats.day(facts.today) : fill(words.preparedBy, { name: facts.preparedBy, date: formats.day(facts.today) }),
  ].filter((part) => part !== '');
  blocks.push({ kind: 'signature', text: signature.join(' · ') });

  return {
    locale: input.locale,
    rtl: input.rtl,
    accent: body.accent,
    voidMark: isVoid ? words.voidMark : null,
    name: [kindWord, kind === 'statement' ? '' : body.number].filter((part) => part !== '').join(' '),
    blocks,
  };
}

/** The tax note of § 12 (3) UStG: a solar system up to 30 kW peak, or in a home, is taxed at 0 %. */
export const SOLAR_RATE = 'solar-zero-rate';

/** What a cancellation says of the invoice it cancels. */
export function cancelsLine({ extras, facts, words, formats }: Pick<LayoutInput, 'extras' | 'facts' | 'words' | 'formats'>): string {
  if (extras.references === '') return '';
  return facts.referenceDate === ''
    ? fill(words.cancels, { number: extras.references })
    : fill(words.cancelsOf, { number: extras.references, date: formats.day(facts.referenceDate) });
}

/**
 * Whether the page says that a small business charges no tax: on an invoice
 * and on what corrects one, when the business says it is one and the document
 * carries neither tax nor another reason for carrying none.
 */
export function saysSmallBusiness(kind: string, facts: SubjectFacts): boolean {
  return facts.smallBusiness && (kind === 'invoice' || (kind === 'credit-note' && !facts.creditNote.selfBilled)) && facts.taxNote === '' && facts.tax !== null && isZero(facts.tax);
}

/**
 * Whether the page of what takes an invoice back says that no tax was charged
 * on it. An invoice without tax says why, and its credit note says the same:
 * only the small business' sentence comes from the settings, and a business
 * that stopped being one would leave its later credit notes with no word at
 * all. The sentence says what is known, never which rule it was.
 */
export function saysNothingTaxed(kind: string, facts: SubjectFacts): boolean {
  return (
    kind === 'credit-note' &&
    (facts.cancels || facts.corrects) &&
    !facts.smallBusiness &&
    facts.customer.ready &&
    facts.sellerCountry === 'DE' &&
    facts.taxNote === '' &&
    facts.tax !== null &&
    isZero(facts.tax) &&
    [...(facts.storedLines ?? []), ...(facts.deliveryLine === null ? [] : [facts.deliveryLine])].every((line) => line.exemptReason === '' && (line.taxRate ?? 0) === 0)
  );
}

/** Two spellings of one tax number, compared without their spaces and points. */
const sameNumber = (a: string, b: string): boolean => a.replace(/[\s.\-/]+/g, '').toUpperCase() === b.replace(/[\s.\-/]+/g, '').toUpperCase();

/**
 * The customer's address as the page prints it. An app that keeps the
 * postcode and the town apart gets them on a line of their own, once, and the
 * country's name under it when it is not the business's own.
 */
function addressOf(body: InvoiceBody, facts: SubjectFacts, locale: string): string[] {
  const { postcode, city, country } = facts.customer;
  const town = `${postcode} ${city}`.trim();
  const said = town === '' || body.customer.some((line) => (postcode === '' || line.includes(postcode)) && (city === '' || line.includes(city)));
  const abroad = country !== '' && facts.sellerCountry !== '' && country !== facts.sellerCountry ? countryName(country, locale) : '';
  return [...body.customer, ...(said ? [] : [town]), ...(abroad === '' || body.customer.includes(abroad) ? [] : [abroad])];
}

/** A country's name in the document's language, or the value as the app wrote it. */
function countryName(code: string, locale: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return code;
  try {
    return new Intl.DisplayNames([locale, 'en-US'], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * The letterhead. An authored template's own name and lines win — a document
 * keeps the letterhead its template had — and the business's settings (which
 * Adminium puts in every subject) fill in where it has none.
 */
function letterheadBlock(input: LayoutInput): LetterheadBlock {
  const { body, facts, words } = input;
  const letterhead = facts.letterhead;
  const name = body.logoText !== '' ? body.logoText : letterhead.name;
  const lines = [...(body.from.length > 0 ? body.from : letterhead.lines)];
  if (letterhead.taxNumber !== '') {
    lines.push(letterhead.taxName === '' ? fill(words.taxNumber, { number: letterhead.taxNumber }) : `${letterhead.taxName} ${letterhead.taxNumber}`);
  }
  if (letterhead.vatId !== '' && !sameNumber(letterhead.vatId, letterhead.taxNumber)) lines.push(fill(words.vatId, { number: letterhead.vatId }));
  return {
    kind: 'letterhead',
    name,
    letter: [...name.trim()][0]?.toUpperCase() ?? '',
    image: drawableImage(body.logoImage !== '' ? body.logoImage : letterhead.logo),
    lines,
  };
}

/**
 * A letterhead image the page may carry: a raster `data:` URI and nothing
 * else — never an address to fetch, never a document of its own.
 */
function drawableImage(value: string): string {
  return /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : '';
}

function partiesBlock(input: LayoutInput, kindWord: string, isVoid: boolean, voidDay: string): PartiesBlock {
  const { kind, body, extras, facts, words, formats } = input;
  // An order is made out to the supplier it is sent to, never to a customer:
  // the name and the address under it come from the order's own slots.
  const order = isPurchaseOrder(kind);
  const toLabel = order
    ? words.supplier
    : kind === 'invoice'
      ? words.invoiceTo
      : kind === 'quote'
        ? words.quoteFor
        : kind === 'receipt'
          ? words.receivedFrom
          : kind === 'statement'
            ? words.statementFor
            : kind === 'credit-note' && facts.creditNote.selfBilled
              ? words.issuedFor
              : words.to;
  const payee = kind === 'credit-note' && facts.creditNote.selfBilled && facts.creditNote.payeeName !== '';
  const toName = order ? facts.purchaseOrder.supplierName : payee ? facts.creditNote.payeeName : body.customerName;
  const toLines = (
    order
      ? [facts.purchaseOrder.supplierEmail]
      : payee
        ? [...facts.creditNote.payeeLines, facts.creditNote.payeeTaxNumber === '' ? '' : fill(facts.creditNote.payeeTaxIsVat ? words.vatId : words.taxNumber, { number: facts.creditNote.payeeTaxNumber })]
        : [
          facts.customerContact,
          ...addressOf(body, facts, input.locale),
          facts.customerTaxNumber === '' ? '' : fill(facts.customerTaxIsVat ? words.vatId : words.taxNumber, { number: facts.customerTaxNumber }),
          facts.customer.vatId === '' || sameNumber(facts.customer.vatId, facts.customerTaxNumber) ? '' : fill(words.vatId, { number: facts.customer.vatId }),
          extras.customerEmail,
        ]
  ).filter((line) => line !== '');

  const day = (value: string) => (value === '' ? '' : formats.day(value));
  let meta: ({ label: string; value: string; words?: boolean } | null)[];
  switch (kind) {
    case 'quote':
      meta = [
        row(kindWord, body.number),
        row(words.sent, day(facts.quote.sentOn)),
        row(words.validUntil, day(facts.quote.validUntil)),
      ];
      break;
    case 'receipt':
      // What the receipt is and the number it is quoted by, then what the
      // money was for — the invoice, or the visit and who gave it — then when
      // it was received and how. Each row only when the app mapped a value.
      meta = [
        row(kindWord, body.number),
        row(words.receiptReference, facts.receipt.reference),
        row(words.forInvoice, facts.receipt.invoiceNumber),
        row(words.serviceDate, day(facts.receipt.serviceDate)),
        wordsRow(words.attendedBy, facts.receipt.attendedBy),
        row(words.received, day(body.issued)),
        row(words.method, methodWord(extras.paidWith, words)),
      ];
      break;
    case 'statement': {
      const period =
        facts.statement.periodFrom === '' ? day(facts.statement.periodTo) : `${day(facts.statement.periodFrom)} – ${day(facts.statement.periodTo)}`;
      const documents = facts.statement.entries.filter((entry) => entry.kind !== 'payment').length;
      meta = [
        row(words.period, facts.statement.periodTo === '' ? '' : period),
        row(words.issued, day(body.issued)),
        row(words.documents, facts.statement.entries.length === 0 ? '' : formats.quantity(String(documents))),
      ];
      break;
    }
    case PURCHASE_ORDER:
    case PURCHASE_ORDER_UNPRICED:
      // What it is and its number, the day it was sent, the day the goods are wanted.
      meta = [
        row(kindWord, body.number),
        row(words.date, day(body.issued)),
        row(words.expectedBy, day(facts.purchaseOrder.expectedBy)),
      ];
      break;
    default: {
      const { from, to } = facts.servicePeriod;
      /*
       * Both days as one span; one alone, or both the same, is that day. Two
       * days in the wrong order are printed as stored, first as first: the
       * figures on the page are the app's, and a period quietly turned round
       * would be a document that says something the records do not.
       */
      const period = from !== '' && to !== '' && from !== to ? `${day(from)} – ${day(to)}` : day(from !== '' ? from : to);
      meta = [
        row(kindWord, body.number),
        row(words.receiptReference, facts.reference),
        row(words.issued, day(body.issued)),
        row(words.due, day(body.due)),
        row(words.servicePeriod, period),
        row(words.terms, facts.terms === '' ? '' : named(facts.terms, TERM_WORDS, words)),
        row(words.reference, body.poNumber),
        row(words.buyerReference, facts.buyerReference),
        // The law wants the invoice named so that it cannot be taken for another: by its day too.
        row(words.corrects, facts.corrects && facts.referenceDate !== '' && extras.references !== '' ? `${extras.references} · ${day(facts.referenceDate)}` : extras.references),
      ];
    }
  }
  if (isVoid && voidDay !== '') meta.push(row(words.voided, voidDay));
  if (input.copy === true) meta.push(row(words.copyAsOf, day(facts.today)));

  // A till receipt made out to nobody says nothing about whom it is for.
  const nobody = toName === '' && toLines.length === 0;
  return {
    kind: 'parties',
    toLabel: nobody ? '' : toLabel,
    toName,
    toLines,
    meta: meta.filter(notEmpty),
  };
}

function titleOf(input: LayoutInput, kindWord: string): string {
  const { kind, body, facts, words } = input;
  if (facts.title !== '') return facts.title;
  if (kind === 'statement') return words.statementTitle;
  if (kind === 'receipt' && facts.receipt.amount !== null) {
    return facts.receipt.invoiceNumber === ''
      ? `${kindWord} ${body.number}`.trim()
      : fill(words.receiptTitle, { number: body.number, invoice: facts.receipt.invoiceNumber });
  }
  // An authored template's own heading ("PROFORMA"); a mapping alone gets the kind's name.
  return input.authored ? body.title : kindWord;
}

function itemColumns(words: LayoutWords): ItemsBlock['columns'] {
  return [
    { label: words.description, align: 'left' },
    { label: words.quantity, align: 'right' },
    { label: words.unit, align: 'right' },
    { label: words.amount, align: 'right' },
  ];
}

/**
 * Whether the document maps lines of its own. A receipt that does is a SALE —
 * a till's ticket, a visit with its items — and is drawn with its lines and
 * totals even when the amount received is mapped too; without lines it is the
 * receipt of one payment against an invoice.
 */
function hasLines(input: LayoutInput): boolean {
  return input.facts.storedLines !== null || input.body.items.length > 0;
}

/** An invoice, a quote, a credit note or a till receipt: lines, totals, what is still due. */
function documentBlocks(input: LayoutInput, isVoid: boolean): Block[] {
  const { body, extras, facts, words, formats } = input;
  const money = formats.money;
  const blocks: Block[] = [];
  const stored = facts.total !== null;

  if (facts.storedLines !== null) {
    blocks.push(linesBlock(input, facts.storedLines.map((line) => ({ ...storedLineRow(line, input), line }))));
  } else {
    blocks.push(
      linesBlock(
        input,
        body.items.map((item: LineItem, at) => ({
          cells: [item.desc, formats.quantity(item.qty), money(item.rate), money(hundredths(lineMinor(item)))],
          note: '',
          line: extras.lines[at] ?? NO_LINE_FACTS,
        })),
      ),
    );
  }

  const rows: { label: string; value: string; emphasis: boolean }[] = [];
  const taxWord = facts.taxName !== '' ? facts.taxName : facts.letterhead.taxName !== '' ? facts.letterhead.taxName : words.tax;
  let totalText: string;
  /*
   * The delivery of a receipt, an invoice or what takes one back, when it
   * maps one that is not zero: one row under the subtotal (and under a
   * reduction, when there is one), above the tax. Who maps none draws exactly
   * as before. Where the tax is said by its rate, the row says its own.
   */
  const delivery = input.kind !== 'quote' && facts.delivery !== null && !isZero(facts.delivery) ? facts.delivery : null;
  const taxedAt = facts.taxNote === '' ? facts.deliveryLine : null;
  const deliveryTax = taxedAt === null ? '' : taxedAt.exemptReason !== '' ? words.exempt : taxedAt.taxRate === null ? '' : `${taxWord} ${formats.percent(taxedAt.taxRate / 100)}`;
  const deliveryRow = (value: string) => ({ label: deliveryTax === '' ? words.delivery : `${words.delivery} (${deliveryTax})`, value: money(value), emphasis: false });

  if (stored) {
    const scale = facts.scale;
    /*
     * The stored total already holds the delivery. A receipt that maps no
     * subtotal reads it as the total less the delivery — else a total of
     * 217.00 with 7.00 of delivery printed a subtotal of 217.00 and a tax of
     * −7.00 — and a tax worked out from the total leaves the delivery out.
     */
    const subtotal = facts.subtotal ?? (delivery === null ? facts.total! : differenceText(facts.total!, delivery, scale));
    const tax = facts.tax ?? differenceText(facts.total!, delivery === null ? subtotal : sumText([subtotal, delivery], scale), scale);
    rows.push({ label: words.subtotal, value: money(subtotal), emphasis: false });
    /*
     * A sale stored with a reduction taken off the whole ticket keeps its
     * subtotal before the reduction and its total after it, and no column for
     * the reduction itself. The difference of the three stored figures IS
     * that reduction, so it is printed as one — on a receipt, only when all
     * three are stored and the total falls short of them. An invoice or a
     * quote on a shape stores its total as its subtotal and tax, and draws as
     * it always has.
     *
     * A delivery is part of what the stored total counts, so it is part of
     * what the total is held against: total − (subtotal + delivery + tax).
     * Left out, a sale of 210.00 with 7.00 of delivery and a total of 217.00
     * would look like a total 7.00 OVER its figures — and a reduction taken
     * alongside a delivery would print 7.00 short of what was taken off.
     */
    if (input.kind === 'receipt' && facts.subtotal !== null && facts.tax !== null) {
      const counted = delivery === null ? [facts.subtotal, facts.tax] : [facts.subtotal, delivery, facts.tax];
      const off = differenceText(facts.total!, sumText(counted, scale), scale);
      if (!isZero(off) && !isPositive(off)) rows.push({ label: words.reduction, value: money(off), emphasis: false });
    }
    if (delivery !== null) rows.push(deliveryRow(delivery));
    const byRate = facts.taxNote === '' ? taxByRate(facts, scale) : null;
    if (byRate !== null) {
      // invoice@3: each rate on the net it is charged on, from the stored line figures, so the rows add up to the stored tax.
      for (const group of byRate) {
        rows.push({ label: fill(words.taxOn, { tax: taxWord, rate: formats.percent(group.rate / 100), net: money(group.net) }), value: money(group.tax), emphasis: false });
      }
    } else if (facts.taxNote === SOLAR_RATE) {
      // A rate of 0 % is a rate: the invoice has to name it, and the tax of nothing.
      rows.push({ label: `${taxWord} ${formats.percent(0)}`, value: money(tax), emphasis: false });
    } else if (facts.taxNote === '' && (!isZero(tax) || (facts.taxRate !== null && facts.taxRate !== 0))) {
      const rate = facts.taxRate === null ? '' : ` ${formats.percent(facts.taxRate / 100)}`;
      rows.push({ label: `${taxWord}${rate}`, value: money(tax), emphasis: false });
    }
    totalText = facts.total!;
  } else {
    const totals = totalsOf(body);
    rows.push({ label: words.subtotal, value: money(hundredths(totals.subtotal)), emphasis: false });
    if (totals.discount !== 0) {
      rows.push({
        label: `${words.reduction} ${formats.percent(Number(body.discountRate) || 0)}`,
        value: money(hundredths(-totals.discount)),
        emphasis: false,
      });
    }
    if (delivery !== null) rows.push(deliveryRow(delivery));
    /*
     * The breakdown when the document has one, the single line when it does
     * not — and never both. Each component sits on the ladder's own base,
     * which is the correction the comp needed.
     */
    if (body.taxLines.length > 0) {
      for (const line of taxBreakdown(totals.taxBase, body.taxLines)) {
        rows.push({ label: `${line.label} ${formats.percent(Number(line.rate) || 0)}`, value: money(hundredths(line.amount)), emphasis: false });
      }
    } else if (totals.tax !== 0) {
      rows.push({ label: `${taxWord} ${formats.percent(Number(body.taxRate) || 0)}`, value: money(hundredths(totals.tax)), emphasis: false });
    }
    totalText = hundredths(totals.total);
    // With nothing stored to trust, the delivery is added in here — after the
    // tax, which is worked out on the lines alone. A shop whose delivery is
    // taxed stores its totals, and those are printed as stored.
    if (delivery !== null) totalText = sumText([totalText, delivery], Math.max(facts.scale, 2));
  }

  if (extras.tip !== null && !isZero(extras.tip)) {
    rows.push({ label: words.gratuity, value: money(extras.tip), emphasis: false });
    totalText = sumText([totalText, extras.tip], Math.max(facts.scale, 2));
  }
  // "Total", not "Total due": what is still due is its own line, below, once
  // something has been paid.
  rows.push({ label: facts.corrects ? words.amountCredited : words.total, value: money(totalText), emphasis: true });

  /*
   * A sale's receipt that lists the payments made for it: each live one on a
   * row of its own, in the method's own word — a gift card, then a card —
   * in place of the one row for what was received. A voided payment is left
   * off, as it is on an invoice; a receipt whose payments are all voided, or
   * that maps none, draws its one row as it always did.
   */
  const paidBy = input.kind === 'receipt' ? livePayments(facts.payments) : [];
  if (paidBy.length > 0) {
    for (const payment of paidBy) {
      rows.push({ label: payment.method === '' ? words.received : methodWord(payment.method, words), value: money(payment.amount), emphasis: false });
    }
    if (facts.receipt.balanceAfter !== null) rows.push({ label: words.balanceLeft, value: money(facts.receipt.balanceAfter), emphasis: false });
  } else if (input.kind === 'receipt' && facts.receipt.amount !== null) {
    // A sale's receipt that maps what was received: how it was paid, and what
    // is still open when the app says so.
    const how = extras.paidWith === '' ? words.received : methodWord(extras.paidWith, words);
    rows.push({ label: how, value: money(facts.receipt.amount), emphasis: false });
    if (facts.receipt.balanceAfter !== null) rows.push({ label: words.balanceLeft, value: money(facts.receipt.balanceAfter), emphasis: false });
  }

  // Only an invoice is paid against; a quote or a credit note owes nothing.
  const live = input.kind === 'invoice' ? facts.payments.filter((payment) => !payment.voided) : [];
  const { paid, due, back } = input.kind === 'invoice' ? standingOf(facts, totalText) : { paid: null, due: facts.balance, back: null };
  const somethingPaid = isPositive(paid) || back !== null;

  if (somethingPaid && !isVoid && !facts.showPaymentLedger) {
    if (isPositive(paid)) rows.push({ label: words.paid, value: money(paid!), emphasis: false });
    if (back !== null) rows.push({ label: words.givenBack, value: money(back), emphasis: false });
    rows.push({ label: words.amountDue, value: money(due ?? totalText), emphasis: true });
  }
  blocks.push({ kind: 'ladder', rows });

  if (somethingPaid && !isVoid && facts.showPaymentLedger) {
    blocks.push({
      kind: 'ledger',
      heading: words.paymentsSoFar,
      rows: [
        ...live.map((payment) => ({
          date: payment.paidOn === '' ? '' : formats.day(payment.paidOn),
          method: methodWord(payment.method, words),
          amount: money(payment.amount),
        })),
        ...(back === null ? [] : [{ date: '', method: words.givenBack, amount: money(back) }]),
      ],
      dueLabel: words.amountDue,
      due: money(due ?? totalText),
    });
  }
  // invoice@3: the invoice stays paid; each credit note issued against it says what went back.
  if (input.kind === 'invoice' && facts.credits.length > 0 && !isVoid) {
    blocks.push({
      kind: 'ledger',
      heading: words.creditNotes,
      rows: facts.credits.map((credit) => ({
        date: credit.issuedOn === '' ? '' : formats.day(credit.issuedOn),
        method: [credit.number, credit.reason].filter((part) => part !== '').join(' · '),
        amount: money(credit.amount),
      })),
      dueLabel: words.credited,
      due: money(facts.credited ?? sumText(facts.credits.map((credit) => credit.amount), facts.scale)),
    });
  }
  return blocks;
}

/**
 * The stored lines' tax by rate (invoice@3): the net each rate is charged on
 * and the tax, both summed from the stored line figures. Lines with an
 * exemption are left out (their reason is printed under them). `null` when no
 * line carries a rate of its own, so every earlier document draws as it did,
 * and where the delivery's is not known: the rows would not come to the tax.
 */
function taxByRate({ storedLines, deliveryLine, tax, taxByRate: once }: SubjectFacts, scale: number): { rate: number; net: string; tax: string }[] | null {
  if (deliveryLine !== null && deliveryLine.taxRate === null && deliveryLine.exemptReason === '') return null;
  const lines = storedLines === null || deliveryLine === null ? storedLines : [...storedLines, deliveryLine];
  if (lines === null || !lines.some((line) => line.taxRate !== null || line.exemptReason !== '')) return null;
  const groups = new Map<number, { net: string[]; tax: string[] }>();
  for (const line of lines) {
    if (line.exemptReason !== '' || line.taxRate === null) continue;
    const group = groups.get(line.taxRate) ?? { net: [], tax: [] };
    group.net.push(line.amount ?? '0');
    group.tax.push(line.tax ?? '0');
    groups.set(line.taxRate, group);
  }
  // invoice@4: worked out once for each rate, so the lines' own taxes are not what adds up.
  const whole = once && tax !== null ? taxesByRate(lines, tax, scale) : null;
  return [...groups.entries()]
    .sort(([a], [b]) => b - a)
    .map(([rate, group]) => ({ rate, net: sumText(group.net, scale), tax: whole?.get(rate) ?? sumText(group.tax, scale) }));
}

const NO_LINE_FACTS: LineFacts = { date: '', options: [] };

/**
 * What an invoice has been paid, what of it was given back (below nothing, as
 * it is printed) and what is still open, from its stored figures; worked out
 * from the payments that stand when the app stores neither. `null` where the
 * invoice says nothing of it.
 *
 * `paid` is what came in. An app may keep it less what went back: then the
 * payments listed say what came in, or the money back would be taken off
 * twice. An app that lists money back among its payments has said it already.
 *
 * Money given back is not asked for again: where no balance is stored, an
 * invoice that had been paid whole, or whose payments all went back, has
 * nothing open.
 */
function standingOf(facts: SubjectFacts, totalText: string): { paid: string | null; due: string | null; back: string | null } {
  const { scale } = facts;
  const live = livePayments(facts.payments);
  const listed = live.length > 0 ? sumText(live.map((payment) => payment.amount), scale) : null;
  const back = isPositive(facts.refunded) && !live.some((payment) => isPositive(differenceText('0', payment.amount, scale))) ? differenceText('0', facts.refunded!, scale) : null;
  const less = back !== null && listed !== null && facts.paid !== null && isZero(differenceText(sumText([listed, back], scale), facts.paid, scale));
  const paid = less ? listed : (facts.paid ?? listed);
  if (facts.balance !== null || paid === null) return { paid, back, due: facts.balance };
  const kept = sumText([paid, back ?? '0'], scale);
  const open = differenceText(totalText, kept, scale);
  const settled = back !== null && (!isPositive(differenceText(totalText, paid, scale)) || !isPositive(kept));
  return { paid, back, due: settled && isPositive(open) ? differenceText('0', '0', scale) : open };
}

/** What an invoice comes to, for its foot: the stored total, else its lines'; `null` with neither. */
function invoiceTotal({ body, extras, facts }: LayoutInput): string | null {
  if (facts.total === null && body.items.length === 0) return null;
  const total = facts.total ?? hundredths(totalsOf(body).total);
  return extras.tip === null ? total : sumText([total, extras.tip], Math.max(facts.scale, 2));
}

/**
 * How an invoice stands towards whoever is to pay it:
 *
 *  - `open`: nothing is paid yet, or the invoice does not say. How to pay.
 *  - `part`: something is paid and something is still open. How to pay the rest.
 *  - `paid`: paid, and nothing is open. The day it was paid and how, never how to pay.
 *  - `nothing`: nothing was paid and nothing is open (a total of 0.00). Neither.
 *
 * The figures decide. The status an app stores is asked only where the
 * invoice carries no figure of what was paid or is open.
 */
function payStateOf(input: LayoutInput): { state: 'open' | 'part' | 'paid' | 'nothing'; due: string | null } {
  const { facts } = input;
  const total = invoiceTotal(input);
  const { paid, due } = standingOf(facts, total ?? '0');
  const saysPaid = facts.status === 'paid' && (total === null || isPositive(total));
  // With no figure of what is open, all of it is, unless the app says it is paid.
  const open = due ?? (saysPaid ? '0' : total);
  if (open === null || isPositive(open)) return { state: isPositive(paid) ? 'part' : 'open', due: open };
  return { state: isPositive(paid) || saysPaid ? 'paid' : 'nothing', due: open };
}

/**
 * "Paid on 20 Jul 2026", the day of the last payment that stands, and under
 * it each way the invoice was paid, once: "Bank transfer · Card". The day
 * alone where no payment says how, and "Paid in full" where none says when.
 */
function paidLines({ facts, words, formats }: LayoutInput): { text: string; strong: boolean }[] {
  const made = livePayments(facts.payments).filter((payment) => isPositive(payment.amount));
  const last = made.reduce((latest, payment) => (payment.paidOn > latest ? payment.paidOn : latest), '');
  const ways = [...new Set(made.map((payment) => methodWord(payment.method, words)).filter((way) => way !== ''))].join(' · ');
  return [{ text: last === '' ? words.paidInFull : fill(words.paidOn, { date: formats.day(last) }), strong: true }, ...(ways === '' ? [] : [{ text: ways, strong: false }])];
}

/** The payments that stand: every one not voided, in the order the app listed them. */
function livePayments(payments: readonly StoredPayment[]): readonly StoredPayment[] {
  return payments.filter((payment) => !payment.voided);
}

/**
 * The most names printed under one line; the rest are counted. A line is
 * never split across pages, so a list with no end would run off a till roll
 * (and a long enough one past what the writer can draw at all).
 */
export const OPTIONS_SHOWN = 40;

/** A line's names as printed: every one, or the first `OPTIONS_SHOWN` and how many more. */
function namesLine(options: readonly string[], input: LayoutInput): string {
  if (options.length <= OPTIONS_SHOWN) return options.join(' · ');
  const more = fill(input.words.moreOptions, { count: input.formats.quantity(String(options.length - OPTIONS_SHOWN)) });
  return [...options.slice(0, OPTIONS_SHOWN), more].join(' · ');
}

/**
 * The lines of an invoice, a quote, a credit note or a sale, with what each
 * carries besides its figures.
 *
 * A line's names print under it, one after another, above any reduction. Its
 * day leads the row, in a column of its own, when any line has one; on a till
 * roll the day is the first line under the description instead. A document
 * whose lines carry neither gets exactly the block it always got.
 */
function linesBlock(
  input: LayoutInput,
  rows: readonly { readonly cells: readonly string[]; readonly note: string; readonly line: LineFacts }[],
): ItemsBlock {
  const { words, formats } = input;
  const narrow = input.narrow === true;
  const lead = !narrow && rows.some((row) => row.line.date !== '');
  const drawn = rows.map(({ cells, note, line }) => {
    const day = line.date === '' ? '' : formats.day(line.date);
    const notes = [narrow ? day : '', namesLine(line.options, input), note].filter((part) => part !== '');
    return { cells: lead ? [day, ...cells] : cells, note: notes.join('\n') };
  });
  const columns = itemColumns(words);
  return lead
    ? { kind: 'items', columns: [{ label: words.date, align: 'left' }, ...columns], rows: drawn, lead: true }
    : { kind: 'items', columns, rows: drawn };
}

function storedLineRow(line: StoredLine, input: LayoutInput): { cells: string[]; note: string } {
  const { facts, words, formats } = input;
  const amount = line.amount ?? productText(line.qty, line.rate, facts.scale);
  let note = '';
  if (line.discount !== null && line.discount !== 0) {
    const off = line.discountKind === 'percent' ? formats.percent(line.discount) : formats.money(String(line.discount));
    note = fill(words.lessDiscount, { amount: off });
  }
  // invoice@3: what the line is taxed at, or why it is not.
  const taxed =
    // Where the customer owes the tax, that is the one reason for the whole invoice; a line's own would say another.
    line.exemptReason !== '' && !(facts.byRate && facts.taxNote === 'reverse-charge')
      ? `${words.exempt}: ${line.exemptReason}`
      : facts.taxNote === 'reverse-charge' && (line.taxRate !== null || line.exemptReason !== '')
        ? words.reverseCharge
        : facts.taxNote === 'exempt' && line.taxRate !== null
          ? words.exempt
          : line.taxRate === null
            ? ''
            : `${facts.taxName !== '' ? facts.taxName : words.tax} ${formats.percent(facts.taxNote === SOLAR_RATE ? 0 : line.taxRate / 100)}`;
  if (taxed !== '') note = note === '' ? taxed : `${note}\n${taxed}`;
  return {
    cells: [line.desc, line.share === null ? counted(line.qty, line.unit, ' ', formats) : formats.percent(line.share), formats.price(line.rate), formats.money(amount)],
    note,
  };
}

/** The receipt of one payment: one line, what the invoice came to, what was received, what is left. */
function paymentReceiptBlocks(input: LayoutInput): Block[] {
  const { body, facts, words, formats } = input;
  const amount = facts.receipt.amount!;
  const received = body.issued === '' ? '' : formats.day(body.issued);
  const description =
    facts.receipt.invoiceNumber === '' ? words.kindReceipt : fill(words.paymentAgainst, { number: facts.receipt.invoiceNumber });
  const rows: { label: string; value: string; emphasis: boolean }[] = [];
  if (facts.receipt.invoiceTotal !== null) rows.push({ label: words.invoiceTotal, value: formats.money(facts.receipt.invoiceTotal), emphasis: false });
  rows.push({ label: received === '' ? words.received : fill(words.receivedOn, { date: received }), value: formats.money(amount), emphasis: true });
  if (facts.receipt.balanceAfter !== null) rows.push({ label: words.balanceLeft, value: formats.money(facts.receipt.balanceAfter), emphasis: false });
  return [
    {
      kind: 'items',
      columns: itemColumns(words),
      rows: [{ cells: [description, formats.quantity('1'), formats.money(amount), formats.money(amount)], note: '' }],
    },
    { kind: 'ladder', rows },
  ];
}

/** A credit note against an invoice (invoice@3's credits part): one line for what it credits, and the amount. */
function creditNoteBlocks(input: LayoutInput, kindWord: string): Block[] {
  const { extras, facts, words, formats } = input;
  const amount = facts.creditNote.amount!;
  const description = extras.references === '' ? kindWord : fill(words.creditAgainst, { number: extras.references });
  return [
    { kind: 'items', columns: itemColumns(words), rows: [{ cells: [description, formats.quantity('1'), formats.money(amount), formats.money(amount)], note: '' }] },
    { kind: 'ladder', rows: [{ label: words.amountCredited, value: formats.money(amount), emphasis: true }] },
  ];
}

/** What is open at a statement's end: the stored figure, else the balance after its last entry, else `null`. */
function closingOf({ statement }: SubjectFacts): string | null {
  return statement.closing ?? statement.entries.at(-1)?.balance ?? null;
}

/** A statement: every entry of the period with the balance after it, then the totals. */
function statementBlocks(input: LayoutInput): Block[] {
  const { facts, words, formats } = input;
  const s = facts.statement;
  const minus = (text: string) => (text.startsWith('-') ? text.slice(1) : `-${text}`);
  const entryRows = s.entries.map((entry) => {
    const payment = entry.kind === 'payment';
    const label = fill(payment ? words.paymentEntry : words.invoiceEntry, { number: entry.number }).trim();
    return {
      cells: [
        label,
        entry.date === '' ? '' : formats.day(entry.date),
        formats.money(payment ? minus(entry.amount) : entry.amount),
        entry.balance === null ? '' : formats.money(entry.balance),
      ],
      note: '',
    };
  });
  const rows: { label: string; value: string; emphasis: boolean }[] = [];
  if (s.opening !== null && (s.periodFrom !== '' || !isZero(s.opening))) rows.push({ label: words.openingBalance, value: formats.money(s.opening), emphasis: false });
  if (s.documentsTotal !== null) rows.push({ label: words.invoiced, value: formats.money(s.documentsTotal), emphasis: false });
  if (s.paymentsTotal !== null) rows.push({ label: words.paid, value: formats.money(s.paymentsTotal), emphasis: false });
  const closing = closingOf(facts);
  if (closing !== null) rows.push({ label: words.balance, value: formats.money(closing), emphasis: true });
  return [
    {
      kind: 'items',
      columns: [
        { label: words.entry, align: 'left' },
        { label: words.date, align: 'right' },
        { label: words.amount, align: 'right' },
        { label: words.balance, align: 'right' },
      ],
      rows: entryRows,
    },
    { kind: 'ladder', rows },
  ];
}

/** A quantity and the name of what is counted, joined as the sheet prints them; `''` with no quantity. */
function counted(quantity: string | null, name: string, joiner: string, formats: Formats): string {
  if (quantity === null) return '';
  return name === '' ? formats.quantity(quantity) : `${formats.quantity(quantity)}${joiner}${name}`;
}

/** What a line of an order comes to: the stored amount, or packs times the price of one, or `null`. */
function orderLineAmount(line: OrderLine, scale: number): string | null {
  if (line.amount !== null) return line.amount;
  return line.packs === null || line.rate === null ? null : productText(line.packs, line.rate, scale);
}

/**
 * An order to a supplier: where the goods are to arrive, every line counted
 * in the supplier's packs and in the item's own unit, and — on the order sent
 * with its prices — what a pack costs, what each line comes to and the total.
 *
 * WITH PRICES OR WITHOUT IS THE KIND, read once, here. Everything that
 * touches a price below sits behind that one flag: the two columns, their
 * cells and the ladder. The order sent without prices is therefore not the
 * other one with figures blanked out — it has three columns and no ladder,
 * and a price a caller sent anyway is never looked at.
 */
function purchaseOrderBlocks(input: LayoutInput): Block[] {
  const { facts, words, formats } = input;
  const order = facts.purchaseOrder;
  const priced = input.kind === PURCHASE_ORDER;
  const blocks: Block[] = [];

  const place = [order.deliverTo, ...order.deliverLines].filter((line) => line !== '');
  if (place.length > 0) blocks.push({ kind: 'passage', heading: words.deliverTo, lines: place });

  const amounts = priced ? order.lines.map((line) => orderLineAmount(line, facts.scale)) : [];
  blocks.push({
    kind: 'items',
    columns: [
      { label: words.description, align: 'left' },
      { label: words.packs, align: 'right' },
      { label: words.units, align: 'right' },
      ...(priced
        ? [
            { label: words.pricePerPack, align: 'right' as const },
            { label: words.amount, align: 'right' as const },
          ]
        : []),
    ],
    rows: order.lines.map((line, at) => {
      const amount = amounts[at] ?? null;
      return {
        cells: [
          line.desc,
          counted(line.packs, line.pack, ' × ', formats),
          counted(line.units, line.unit, ' ', formats),
          ...(priced ? [line.rate === null ? '' : formats.money(line.rate), amount === null ? '' : formats.money(amount)] : []),
        ],
        // The number the supplier knows the item by, under the business's own name for it.
        note: line.code,
      };
    }),
  });

  if (priced) {
    // The stored total as stored; with none mapped, the lines' amounts added up.
    const known = amounts.filter(notEmpty);
    const total = facts.total ?? (known.length > 0 ? sumText(known, facts.scale) : null);
    if (total !== null) blocks.push({ kind: 'ladder', rows: [{ label: words.total, value: formats.money(total), emphasis: true }] });
  }
  return blocks;
}

/**
 * The pay box and the footer. How to pay (the business's instructions, then
 * the reference to quote) on a statement and on an invoice while something
 * is open, with what is left once a part is paid; the day an invoice was paid
 * and how, once it is; the thanks on a receipt; a quote's split. Nothing to
 * pay on a credit note, which nobody owes, nor on a void document, and its
 * footer says why the number is still there. Nothing to pay on an order to a supplier
 * either — the business is the one who will be asked — so it keeps the footer
 * and has no pay box.
 */
function footBlock(input: LayoutInput, isVoid: boolean, voidDay: string): FootBlock | null {
  const { kind, body, facts, words, formats } = input;
  const instructions = facts.letterhead.paymentInstructions === '' ? body.payment : facts.letterhead.paymentInstructions.split('\n').filter((line) => line.trim() !== '');
  let payLabel = '';
  let payLines: { text: string; strong: boolean }[] = [];
  let footLabel = words.terms;
  let footText = body.terms !== '' ? body.terms : facts.letterhead.footer;
  /*
   * What a receipt says was received: the payments it lists, added up, when
   * it lists any that stand; else the amount it maps. A receipt that maps
   * neither has nothing to thank anybody for, and is footed as it always was.
   */
  const paidBy = kind === 'receipt' ? livePayments(facts.payments) : [];
  const receivedAmount = paidBy.length > 0 ? sumText(paidBy.map((payment) => payment.amount), facts.scale) : kind === 'receipt' ? facts.receipt.amount : null;

  // Asked of an invoice alone, and never of a void one: what is on it is owed by nobody.
  const standing = kind === 'invoice' && !isVoid ? payStateOf(input) : null;

  if (kind === 'receipt' && receivedAmount !== null) {
    const received = body.issued === '' ? '' : formats.day(body.issued);
    payLabel = words.thankYou;
    payLines = [{ text: fill(words.receivedLine, { amount: formats.money(receivedAmount), date: received }).trim(), strong: false }];
    if (facts.receipt.balanceAfter !== null) payLines.push({ text: fill(words.balanceLeftLine, { amount: formats.money(facts.receipt.balanceAfter) }), strong: false });
    footLabel = words.note;
    footText = words.receiptNote;
  } else if (kind === 'quote') {
    if (facts.quote.split.length > 0) {
      payLabel = words.howItGetsPaid;
      payLines = facts.quote.split.map((line) => ({ text: line, strong: false }));
    }
  } else if (kind === 'statement') {
    // With no figure of what is open, it asks as it always did.
    const closing = closingOf(facts);
    if (closing === null || isPositive(closing)) {
      payLabel = words.howToPay;
      payLines = [...instructions.map((line) => ({ text: line, strong: false })), { text: words.referenceInvoiceNumber, strong: true }];
    }
  } else if (standing?.state === 'paid') {
    payLabel = words.paid;
    payLines = paidLines(input);
  } else if (!isVoid && !isPurchaseOrder(kind) && kind !== 'credit-note' && standing?.state !== 'nothing' && (kind === 'invoice' || instructions.length > 0)) {
    payLabel = words.howToPay;
    payLines = instructions.map((line) => ({ text: line, strong: false }));
    if (standing?.state === 'part') payLines.unshift({ text: fill(words.stillOpenLine, { amount: formats.money(standing.due ?? '0') }), strong: true });
    if (kind === 'invoice' && body.number !== '') payLines.push({ text: fill(words.referenceLine, { number: body.number }), strong: true });
  }

  if (isVoid) {
    // The day, and why the number is kept. The REASON is the business's own
    // note and never reaches the page.
    footText = voidDay === '' ? '' : fill(words.voidedFooter, { date: voidDay });
    footLabel = words.voided;
  }
  if (kind === 'receipt' && receivedAmount === null && input.extras.paidWith !== '' && payLines.length === 0) {
    payLabel = words.settledWith;
    payLines = [{ text: methodWord(input.extras.paidWith, words), strong: false }];
  }

  // A pay link only while something is owed: never on a void, a paid or a hand-mapped invoice the host gave none for.
  const owed = standing?.state === 'open' || standing?.state === 'part';
  const payOnline =
    owed && input.extras.payUrl !== ''
      ? {
          line: fill(words.payOnlineLine, { url: input.extras.payUrl }),
          url: input.extras.payUrl,
          qr: input.extras.payQr,
          // The link's own expiry, so a copy drawn again later says the same day.
          ...(input.extras.payUntil === '' ? {} : { until: fill(words.payUntilLine, { date: formats.weekday(input.extras.payUntil) }) }),
        }
      : null;
  if (payOnline !== null && payLabel === '') payLabel = words.howToPay;

  if (payLines.length === 0 && payOnline === null && footText === '') return null;
  return { kind: 'foot', payLabel, payLines, ...(payOnline === null ? {} : { payOnline }), footLabel: footText === '' ? '' : footLabel, footText };
}

/**
 * A signed copy: the letterhead, whom it is for beside the work, where and
 * when; the title; the checks; what was still to put right; who signed, with
 * the signature; and on every page a line saying what the copy is.
 *
 * WHAT IT NEVER CARRIES: a number, an amount, a pay box or the business's
 * own footer for invoices. It is a record of a handover, and the only words
 * of the business on it are its name and its lines.
 */
function signedCopyLayout(input: LayoutInput): Document {
  const { body, facts, words, formats } = input;
  const copy = facts.signedCopy;
  const day = (value: string) => (value === '' ? '' : formats.day(value));

  const toLines = body.customer.filter((line) => line !== '');
  const nobody = body.customerName === '' && toLines.length === 0;
  const blocks: Block[] = [
    letterheadBlock(input),
    {
      kind: 'parties',
      toLabel: nobody ? '' : words.signedFor,
      toName: body.customerName,
      toLines,
      meta: [
        wordsRow(words.work, copy.work),
        wordsRow(words.site, copy.site),
        row(words.doneOn, day(copy.doneOn)),
        row(words.signedOn, copy.signedAt === '' ? '' : formats.moment(copy.signedAt)),
      ].filter(notEmpty),
    },
    { kind: 'title', text: words.kindSignedCopy },
  ];

  if (copy.checks.length > 0) {
    blocks.push({
      kind: 'checks',
      heading: words.whatWasChecked,
      rows: copy.checks.map((check) => ({
        label: check.what !== '' ? check.what : fill(words.checkNumber, { number: formats.quantity(String(check.number)) }),
        answer: check.done ? words.yes : words.no,
        done: check.done,
      })),
    });
  }

  if (copy.snags !== null) {
    blocks.push({
      kind: 'snags',
      heading: words.stillToPutRight,
      rows: copy.snags.map((snag) => ({ what: snag.what, by: snag.by === '' ? '' : fill(words.byDay, { day: day(snag.by) }), note: snag.note })),
      empty: words.nothingLeft,
    });
  }

  blocks.push({
    kind: 'signoff',
    heading: words.signedBy,
    picture: copy.signature,
    pictureLabel: fill(words.signatureOf, { name: copy.signerName }),
    name: [copy.signerName, copy.signerRole].filter((part) => part !== '').join(', '),
    time: copy.signedAt === '' ? '' : formats.moment(copy.signedAt),
  });

  const business = facts.letterhead.name !== '' ? facts.letterhead.name : body.logoText;
  return {
    locale: input.locale,
    rtl: input.rtl,
    accent: body.accent,
    voidMark: null,
    // The name a reader knows it by, and the one its file carries: never a code.
    name: [words.kindSignedCopy, copy.work].filter((part) => part !== '').join(', '),
    blocks,
    footer: { text: fill(words.signedCopyFooter, { business }).trim(), page: words.pageOf },
  };
}

/**
 * A packing slip: the letterhead; whom the parcel is for, beside the order it
 * packs, the day and how it goes; the title; every line with its variant, its
 * SKU and how many; and the note.
 *
 * WHAT IT NEVER CARRIES: a price, a total, a currency, a pay box or the
 * business's footer for invoices — its outline holds no figure to print, and
 * it is read by a packer and by whoever opens the box. Nor a number of its
 * own: the number on it is the order's, exactly as mapped (`subject.ts`).
 */
function packingSlipLayout(input: LayoutInput): Document {
  const { body, facts, words, formats } = input;
  const slip = facts.packingSlip;
  const toLines = slip.shipToLines.filter((line) => line !== '');
  const nobody = slip.shipToName === '' && toLines.length === 0;

  const blocks: Block[] = [
    letterheadBlock(input),
    {
      kind: 'parties',
      toLabel: nobody ? '' : words.shipTo,
      toName: slip.shipToName,
      toLines,
      meta: [
        row(words.orderNumber, body.number),
        row(words.date, body.issued === '' ? '' : formats.day(body.issued)),
        wordsRow(words.deliveryService, slip.deliveryService),
      ].filter(notEmpty),
    },
    { kind: 'title', text: words.kindPackingSlip },
    {
      kind: 'items',
      columns: [
        { label: words.item, align: 'left' },
        { label: words.variant, align: 'left' },
        { label: words.sku, align: 'left' },
        { label: words.quantity, align: 'right' },
      ],
      // A line with no variant has an empty cell, not a missing one: the columns stay in step.
      rows: slip.lines.map((line) => ({
        cells: [line.desc, line.variant, line.sku, line.qty === null ? '' : formats.quantity(line.qty)],
        note: '',
      })),
    },
  ];

  if (body.notes !== '') blocks.push({ kind: 'passage', heading: words.note, lines: [body.notes] });

  return {
    locale: input.locale,
    rtl: input.rtl,
    accent: body.accent,
    voidMark: null,
    name: [words.kindPackingSlip, body.number].filter((part) => part !== '').join(' '),
    blocks,
  };
}
