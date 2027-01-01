/**
 * The words a DRAWN document uses — "Subtotal", "Total", "Issued", "How to
 * pay", "Payments so far" — in all eight compiled locales.
 *
 * ── THREE DIFFERENT KINDS OF STRING LIVE IN THREE DIFFERENT PLACES, AND ────
 * ── CONFLATING THEM IS THE MISTAKE THIS HEADER EXISTS TO PREVENT ───────────
 *
 *   1. `i18n/strings.ts` — this add-on's UI copy: the settings panel, the
 *      record button, the toasts. Read through the HOST's `t()`, inside this
 *      add-on's own bundle, in the VIEWER's locale.
 *   2. `kinds.ts` — the outline's slot labels. Read by ADMINIUM, in Studio's
 *      profile editor, where this bundle is not loaded and that `t()` does not
 *      exist — which is why a provider carries them itself.
 *   3. THIS FILE — the chrome printed ON the document. Not the viewer's
 *      language and not the operator's: the DOCUMENT's. An Arabic invoice read
 *      by an English-speaking accountant is still an Arabic invoice.
 *
 * ── WHAT IS NOT HERE: THE AUTHORED CONTENT ─────────────────────────────────
 *
 * The document's title, terms and notes are AUTHORED, and the surface carries
 * its own six document languages for them (en, de, fr, es, pt, ja, with the
 * comp's dictionaries verbatim). Those live in the body and arrive
 * already in the language the author chose. This file never touches them.
 *
 * That is also why a document language outside these eight is not a hole:
 * `wordsFor` falls back by language subtag and then to English, so a `ja`
 * document prints Japanese content under English chrome rather than under a
 * row of missing keys. Recorded rather than discovered — a Japanese chrome
 * set is a translation, not a code change.
 */

import printedArEG from '../../translations/customer/ar-EG.json' with { type: 'json' };
import printedCsCZ from '../../translations/customer/cs-CZ.json' with { type: 'json' };
import printedDaDK from '../../translations/customer/da-DK.json' with { type: 'json' };
import printedDeDE from '../../translations/customer/de-DE.json' with { type: 'json' };
import printedEnUS from '../../translations/customer/en-US.json' with { type: 'json' };
import printedFrFR from '../../translations/customer/fr-FR.json' with { type: 'json' };
import printedZhCN from '../../translations/customer/zh-CN.json' with { type: 'json' };
import printedZhTW from '../../translations/customer/zh-TW.json' with { type: 'json' };

/**
 * Every fixed word the printed sheet carries, for every kind.
 *
 * `{name}`-style holes are filled by `fill` below, once, with values that are
 * already formatted for the document's language — never re-read as a pattern.
 * The words follow the printed copy's own wording (the invoice's "How to pay",
 * "Payments so far", "Amount due"; the receipt's "Thank you"; the statement's
 * "Statement of account").
 */
export interface LayoutWords {
  readonly from: string;
  readonly to: string;
  readonly invoiceTo: string;
  readonly quoteFor: string;
  readonly receivedFrom: string;
  readonly statementFor: string;
  readonly issued: string;
  readonly due: string;
  readonly reference: string;
  readonly corrects: string;
  /** invoice@3: one rate's tax on the net it is charged on (`{tax}` the tax's name, `{rate}` and `{net}` written out). */
  readonly taxOn: string;
  /** Under a line with no tax, before its reason; the short word for a reverse-charge line. */
  readonly exempt: string;
  readonly reverseCharge: string;
  /** The mentions the law asks for under a document taken out of tax. */
  readonly reverseChargeMention: string;
  readonly exemptMention: string;
  /** Germany's rate of 0 % for a small solar system: a rate, and no exemption. */
  readonly solarRateMention: string;
  /** The credit notes issued against an invoice, and what they credited. */
  readonly creditNotes: string;
  readonly credited: string;
  /** Under the payments made: what of them the business gave back. */
  readonly givenBack: string;
  /** A credit note: what it credits, its one line (`{number}` the invoice's), and why. */
  readonly amountCredited: string;
  readonly creditAgainst: string;
  readonly why: string;
  /** A self-billed credit note: its title, the mention the law asks for, and the heading over the supplier. */
  readonly selfBilledTitle: string;
  readonly selfBilledMention: string;
  readonly issuedFor: string;
  readonly terms: string;
  readonly voided: string;
  readonly sent: string;
  readonly validUntil: string;
  readonly forInvoice: string;
  readonly received: string;
  readonly method: string;
  readonly period: string;
  readonly documents: string;
  readonly kindInvoice: string;
  readonly kindReceipt: string;
  readonly kindCreditNote: string;
  readonly kindQuote: string;
  readonly kindStatement: string;
  /** One word for an order to a supplier, with its prices or without them. */
  readonly kindPurchaseOrder: string;
  readonly description: string;
  readonly quantity: string;
  readonly unit: string;
  readonly amount: string;
  readonly entry: string;
  readonly date: string;
  readonly balance: string;
  readonly subtotal: string;
  readonly reduction: string;
  readonly tax: string;
  readonly gratuity: string;
  readonly total: string;
  readonly invoiceTotal: string;
  readonly receivedOn: string;
  readonly balanceLeft: string;
  readonly invoiced: string;
  readonly paid: string;
  /** A paid invoice's foot: the day it was paid (`{date}` is already written out), or that it is, where no day is known. */
  readonly paidOn: string;
  readonly paidInFull: string;
  /** Above how to pay, once a part of the invoice is paid: what is left. */
  readonly stillOpenLine: string;
  readonly openingBalance: string;
  readonly paymentsSoFar: string;
  readonly amountDue: string;
  readonly lessDiscount: string;
  readonly acceptedAndSigned: string;
  readonly termsVersion: string;
  readonly fingerprint: string;
  readonly howToPay: string;
  readonly referenceLine: string;
  /** An invoice's pay link, under how to pay: `{url}` is printed as it is. */
  readonly payOnlineLine: string;
  /** Under the pay link and its code: the day the link stops opening, `{date}` with its weekday. */
  readonly payUntilLine: string;
  readonly referenceInvoiceNumber: string;
  readonly howItGetsPaid: string;
  readonly thankYou: string;
  readonly receivedLine: string;
  readonly balanceLeftLine: string;
  readonly note: string;
  readonly receiptNote: string;
  readonly voidedFooter: string;
  readonly voidMark: string;
  readonly preparedBy: string;
  readonly taxNumber: string;
  readonly statementTitle: string;
  readonly invoiceEntry: string;
  readonly paymentEntry: string;
  readonly paymentAgainst: string;
  readonly receiptTitle: string;
  readonly termNet7: string;
  readonly termNet14: string;
  readonly termNet30: string;
  readonly termOnReceipt: string;
  readonly methodBankTransfer: string;
  readonly methodCard: string;
  readonly methodCheque: string;
  readonly methodCash: string;
  readonly methodOther: string;
  readonly methodGiftCard: string;
  readonly methodQr: string;
  /** The receipt's own reference: the number an insurer, a payer or an order is quoted by. */
  readonly receiptReference: string;
  /** The day the service a receipt is for was given, when it was not the day of the payment. */
  readonly serviceDate: string;
  /** Who gave the service or served at the till. */
  readonly attendedBy: string;
  /** The period an invoice charges for — the legal term where there is one (German "Leistungszeitraum"). */
  readonly servicePeriod: string;
  /** After the names printed under a line, how many more there are. */
  readonly moreOptions: string;
  /** Whom an order is sent to — the heading over the supplier's name. */
  readonly supplier: string;
  /** The heading over the place the goods are to arrive at. */
  readonly deliverTo: string;
  /** The day the goods should arrive. */
  readonly expectedBy: string;
  /** An order's quantity as the supplier counts it, and as the business does. */
  readonly packs: string;
  readonly units: string;
  readonly pricePerPack: string;
  readonly settledWith: string;
  readonly notes: string;
  readonly payment: string;
  readonly noPdf: string;
  /** Under an original whose PDF lacks some of its letters. */
  readonly lettersReplaced: string;
  /** A signed copy: its name, and the heading over whom it is for. */
  readonly kindSignedCopy: string;
  readonly signedFor: string;
  /** Its facts: the work, where, the day it was done, and when it was signed. */
  readonly work: string;
  readonly site: string;
  readonly doneOn: string;
  readonly signedOn: string;
  readonly whatWasChecked: string;
  /** A check's answer. */
  readonly yes: string;
  readonly no: string;
  readonly stillToPutRight: string;
  readonly nothingLeft: string;
  /** The day a snag is to be put right by: `{day}` is already written out. */
  readonly byDay: string;
  readonly signedBy: string;
  /** The foot of every page: `{business}` is the business's own name. */
  readonly signedCopyFooter: string;
  /** `{page}` and `{pages}` are already written out. */
  readonly pageOf: string;
  /** A check the app gave no words for. */
  readonly checkNumber: string;
  /** What a reader that cannot see the picture is told it is. */
  readonly signatureOf: string;
  /** A receipt's delivery, on its own row under the subtotal. */
  readonly delivery: string;
  /** A packing slip: its name, and the heading over whom the parcel is for. */
  readonly kindPackingSlip: string;
  readonly shipTo: string;
  /** Its facts: the order it packs, and how the parcel goes. */
  readonly orderNumber: string;
  readonly deliveryService: string;
  /** Its columns, beside `quantity`: the item, which variant, and the shop's code for it. */
  readonly item: string;
  readonly variant: string;
  readonly sku: string;
  /** A VAT ID, on the letterhead and under the customer. */
  readonly vatId: string;
  /** What the law asks a small business to say on an invoice without tax. */
  readonly smallBusinessMention: string;
  /** Beside the day, on a document drawn again although its original is kept. */
  readonly copyAsOf: string;
  /** The document that cancels a whole invoice: its name, and what it says of the invoice. */
  readonly kindCancellation: string;
  readonly cancels: string;
  readonly cancelsOf: string;
  readonly nothingToPay: string;
  /** On what takes back an invoice without tax, where no reason is known: that there is none to take back. */
  readonly nothingTaxedMention: string;
  /** What the customer routes the invoice by inside their own house. */
  readonly buyerReference: string;
}

/**
 * The printed words, by language: the `customer` part of the package's words
 * (`translations/customer/<tag>.json`, each under `render.`), where a word is
 * changed. A word a language lacks prints in English.
 */
const PREFIX = 'render.';
type Printed = typeof printedEnUS;
/** The fields the folder holds; a field of `LayoutWords` it lacks is a compile error just below. */
type Held = { [K in keyof Printed as K extends `${typeof PREFIX}${infer Field}` ? Field : never]: string };
const everyFieldHeld: [Exclude<keyof LayoutWords, keyof Held>] extends [never] ? true : never = true;
void everyFieldHeld;

function printed(words: Readonly<Record<string, string>>): LayoutWords {
  const english: Readonly<Record<string, string>> = printedEnUS;
  return Object.fromEntries(
    Object.keys(english)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => [key.slice(PREFIX.length), words[key] ?? english[key]]),
  ) as unknown as LayoutWords;
}

const WORDS: Readonly<Record<string, LayoutWords>> = {
  'en-US': printed(printedEnUS),
  'de-DE': printed(printedDeDE),
  'fr-FR': printed(printedFrFR),
  'cs-CZ': printed(printedCsCZ),
  'da-DK': printed(printedDaDK),
  'zh-CN': printed(printedZhCN),
  'zh-TW': printed(printedZhTW),
  'ar-EG': printed(printedArEG),
};

/** Fill `{hole}`s in one pass. A hole with no value is left as it is, which a test would see. */
export function fill(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{([a-zA-Z]+)\}/g, (whole, name: string) => values[name] ?? whole);
}

/** The locales whose script runs right to left. */
const RTL = new Set(['ar']);

export const LOCALES: readonly string[] = Object.keys(WORDS);

/**
 * The chrome for a document language.
 *
 * Exact tag, then the language subtag, then English. `zh-HK` gets the
 * traditional set because `zh` matches `zh-CN` first — so the subtag pass
 * prefers a REGION-matched entry before falling back to the first of the
 * language, which is why the two Chinese entries are not interchangeable.
 */
export function wordsFor(locale: string): LayoutWords {
  const exact = WORDS[locale];
  if (exact !== undefined) return exact;

  const language = locale.split(/[-_]/)[0]?.toLowerCase() ?? 'en';
  if (language === 'zh') return WORDS[locale.toLowerCase().includes('tw') || locale.toLowerCase().includes('hant') || locale.toLowerCase().includes('hk') ? 'zh-TW' : 'zh-CN']!;
  const sameLanguage = LOCALES.find((tag) => tag.split('-')[0] === language);
  return WORDS[sameLanguage ?? 'en-US']!;
}

/** Whether a document in this language is drawn right to left. */
export function isRtl(locale: string): boolean {
  return RTL.has(locale.split(/[-_]/)[0]?.toLowerCase() ?? '');
}
