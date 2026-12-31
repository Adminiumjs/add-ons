/**
 * Whether an invoice's original is an e-invoice, an ordinary PDF, or held
 * back — and whether the row has an original at all.
 *
 * ── THE ORDER ──────────────────────────────────────────────────────────────
 *
 *   1. Not one of ours: e-invoices are off, the app is not ready for them, the
 *      business is not in Germany, or the invoice is older than the day they
 *      begin. Nothing is kept and everything is drawn as it always was.
 *   2. Its details are complete: an e-invoice, for every customer. A private
 *      person opens the same PDF and never notices the data inside.
 *   3. They are not, and the law asks for one: held back, with every reason.
 *      Sending a plain PDF instead would be sending the wrong document.
 *   4. They are not, and nobody asks for one: an ordinary PDF — kept as the
 *      original all the same. Otherwise a customer marked as a business next
 *      month would turn an invoice already sent into a second, different one.
 *
 * What cancels an invoice takes the form of the invoice it cancels: only an
 * invoice that went out as an e-invoice is taken back by one, and one that did
 * is, also where e-invoices have been turned off since.
 */
import type { DocumentOriginalKind, DocumentOriginalRef, DocumentReason, RenderInput } from '@adminium/add-on-host/contracts';

import type { InvoiceSettings } from '../settings.ts';
import { isPositive, sumText } from '../shape-money.ts';
import type { BoundDocument } from '../subject.ts';

/**
 * What is one whole: half an address of today beside half of the one an
 * invoice was issued with would be a place nobody lives at. The text on how
 * to pay is with the account, because a new account beside the old text would
 * contradict it. The name is with the address as well: an invoice issued
 * without any address must not take the one of a customer renamed since.
 */
const TOGETHER = {
  slots: [
    ['customerName', 'customerLines', 'customerPostcode', 'customerCity', 'customerCountry'],
    ['customerName', 'customerVatId'],
  ],
  settings: [
    ['business_name', 'business_lines', 'seller_street', 'seller_postcode', 'seller_city', 'seller_country'],
    ['business_name', 'vat_id'],
    ['payment_instructions', 'iban', 'bic', 'account_holder'],
  ],
} as const;

/** What may be empty on an invoice that a payment or a rule issued, and filled in while it is held back. Nothing that moves a figure. */
const FILL = ['customerName', 'customerLines', 'customerPostcode', 'customerCity', 'customerCountry', 'customerVatId', 'customerTaxNumber', 'serviceFrom', 'serviceTo', 'dueAt', 'buyerReference', 'poNumber'] as const;

export const ORIGINAL_KINDS: readonly DocumentOriginalKind[] = [
  { kind: 'invoice', when: 'issued', together: TOGETHER, askFirst: true, fill: FILL },
  // Not asked first: cancelling an invoice is the way out of everything else, and stays open.
  { kind: 'credit-note', when: 'void', together: TOGETHER },
  // On a part of an invoice: a row of its own, with a number of its own.
  { kind: 'credit-note', when: 'credited', together: TOGETHER, askFirst: true },
];

export type Verdict = 'none' | 'zugferd' | 'pdf' | 'held';

/** Up to this total an invoice of a small amount may be any paper (§ 33 UStDV). */
const SMALL_AMOUNT = '250';

/** Whether this document can have an original at all; step 1 above. */
export function hasOriginal(input: Pick<RenderInput, 'kind' | 'original'>, bound: BoundDocument, settings: InvoiceSettings): boolean {
  const { facts, body } = bound;
  if (!facts.customer.ready || !(input.kind === 'invoice' || facts.cancels || facts.corrects)) return false;
  if (input.kind !== 'invoice' && (input.original?.others ?? []).some((other) => other.kind === 'invoice')) return true;
  if (settings.einvoicesFrom === '' || settings.seller.country !== 'DE') return false;
  return body.issued >= settings.einvoicesFrom;
}

/**
 * Whether German law asks for an e-invoice: one business to another, both in
 * Germany, above a small amount, by a business that is not itself a small one
 * (§ 14 UStG, §§ 33 and 34a UStDV). A customer whose country nobody entered
 * counts as one in Germany: leaving it empty must not be a way around it.
 */
export function lawAsks(bound: BoundDocument, settings: InvoiceSettings): boolean {
  const { facts } = bound;
  // Whoever is a small business by now was none when the invoice went out: what takes it back takes its form.
  if ((settings.smallBusiness && !facts.cancels && !facts.corrects) || facts.customer.privatePerson) return false;
  if (facts.customer.country !== '' && facts.customer.country !== 'DE') return false;
  // A supply exempt from tax altogether needs no e-invoice; one the customer owes the tax of does.
  if (facts.taxNote === 'exempt') return false;
  // Another currency's worth is not known here, so it counts as above the small amount.
  return facts.currency !== 'EUR' || isPositive(sumText([facts.total ?? '0', `-${SMALL_AMOUNT}`], 2));
}

export function verdictOf(kind: string, bound: BoundDocument, settings: InvoiceSettings, reasons: readonly DocumentReason[], others: readonly DocumentOriginalRef[]): Exclude<Verdict, 'none'> {
  // Figures an app says itself come to the amount of its note, on every original: no form makes up for a sum that is wrong.
  if (bound.facts.ownFigures && reasons.some((reason) => reason.code === 'total' || reason.code === 'tax')) return 'held';
  if (kind === 'credit-note' && !others.some((other) => other.kind === 'invoice' && other.format === 'zugferd')) return 'pdf';
  if (reasons.length === 0) return 'zugferd';
  return lawAsks(bound, settings) ? 'held' : 'pdf';
}
