/**
 * The original of an invoice: the one file Adminium keeps and hands out for
 * ever, with the invoice as data inside it where it is an e-invoice.
 *
 * It shows the invoice AS IT WAS ISSUED — nothing paid, nothing credited, no
 * word across it — also when it is first drawn after some of that happened:
 * the data inside says what was invoiced, and the page has to say the same.
 * What has happened since is on a copy.
 *
 * Only the server half reaches this file. It brings the fonts the format
 * requires inside the PDF, which a page has no use for.
 */
import type { DocumentError, DocumentReason, RenderInput, RenderedDocument } from '@adminium/add-on-host/contracts';

import { renderSync, undrawnIn, type DrawOptions } from '../draw.ts';
import { sealFor } from '../pdf/archive.ts';
import { undrawnCharacters } from '../pdf/helvetica.ts';
import { formatsFor } from '../render/format.ts';
import { wordsFor } from '../render/words.ts';
import { settingsFrom } from '../settings.ts';
import { documentFrom, refuseNoPart, type BoundDocument } from '../subject.ts';
import { writeCii } from './cii.ts';
import { hasOriginal, lawAsks, verdictOf } from './decide.ts';
import { invoiceData, type InvoiceData } from './model.ts';
import { canBeFilled, held, heldPlain, reasonOf } from './reasons.ts';
import { isLost, spelt, speltPage } from './spell.ts';
import { tidy } from './tidy.ts';

/** The invoice as it was issued, whatever has happened to it since. */
export function asIssued(bound: BoundDocument): BoundDocument {
  return {
    ...bound,
    facts: { ...bound.facts, status: '', voidedOn: '', payments: [], paid: null, balance: null, refunded: null, credited: null, credits: [], today: bound.body.issued },
  };
}

/** How the invoice is looked at: as it was issued, or, for a draft, as it would be on a day it may be issued. */
interface Look {
  readonly bound: (bound: BoundDocument) => BoundDocument;
  readonly draft: boolean;
  readonly spell?: DrawOptions['spell'];
  /** Told where the page is spelt with the letters the PDF has. */
  readonly onSpelt?: (bound: BoundDocument) => void;
}
const ISSUED: Look = { bound: asIssued, draft: false };
const draftOf = (day: string): Look => ({ draft: true, bound: (bound) => asIssued({ ...bound, body: { ...bound.body, issued: bound.body.issued > day ? bound.body.issued : day } }) });

const boundOf = (input: RenderInput, look: Look): BoundDocument => look.bound(documentFrom(input.kind, input.subject, input.body, input.settings));

function dataOf(input: RenderInput, bound: BoundDocument, draft: boolean): ReturnType<typeof invoiceData> {
  const words = wordsFor(input.subject.locale);
  return invoiceData({
    kind: input.kind,
    bound,
    seller: settingsFrom(input.settings).seller,
    words,
    formats: formatsFor(input.subject.locale, bound.facts.currency, { latin: true, cents: bound.body.cents, timezone: input.subject.now.timezone }),
    draft,
  });
}

/**
 * On an issued invoice, what was filled in and is wrong stays so, and what was
 * empty stays so once the rest of it has changed: the way out is a new
 * invoice, and that is said too.
 */
function closing(input: RenderInput, bound: BoundDocument, look: Look, all: readonly DocumentReason[]): readonly DocumentReason[] {
  // What cancels it can still be put right: nobody has it, and there is no voiding it.
  if (look.draft || input.original?.first === true || input.kind !== 'invoice') return [];
  const letterhead = bound.body.from.length > 0 ? bound.body.from : bound.facts.letterhead.lines;
  const stays = all.some((one) => !canBeFilled(one, input.original?.parted ?? []) && !(one.code === 'seller-address' && letterhead.join('').trim() === ''));
  return stays ? [reasonOf('issued-wrong')] : [];
}

const isError = (outcome: ReturnType<typeof renderSync>): outcome is DocumentError => !Array.isArray(outcome);
const hasPdf = (files: readonly RenderedDocument[]): boolean => files.some((file) => file.format === 'pdf');
const inGerman = (input: RenderInput): RenderInput => ({ ...input, subject: { ...input.subject, locale: 'de-DE' } });
/** Whether the PDF has the letters of the page's own words. */
const canSay = (locale: string): boolean => undrawnCharacters(Object.values(wordsFor(locale)).join('\n')).length === 0;

/** The answer to "this row has no original yet": the original, a refusal with its reasons, or nothing at all for a row that is not one. */
export function renderOriginal(input: RenderInput): readonly RenderedDocument[] | DocumentError {
  return make(tidy(input), ISSUED);
}

function make(input: RenderInput, look: Look): readonly RenderedDocument[] | DocumentError {
  const settings = settingsFrom(input.settings);
  const { original, ...plain } = input;
  const bound = boundOf(input, look);
  // What an app says itself and does not add up is drawn by nobody, an original or not.
  const wrong = bound.facts.ownWrong.map((code) => reasonOf(code));
  // Not a row for this: nothing is drawn, and the host asks again without the word.
  if (!hasOriginal(input, bound, settings)) return wrong.length > 0 ? heldPlain(wrong) : (refuseNoPart(input.kind, input.subject) ?? []);

  const found = dataOf(input, bound, look.draft).reasons;
  const reasons = [...found, ...wrong.filter(({ code }) => !found.some((one) => one.code === code))];
  const verdict = verdictOf(input.kind, bound, settings, reasons, original?.others ?? []);
  if (verdict === 'held') return held(reasons, closing(input, bound, look, reasons));

  const formats = input.formats.includes('pdf') ? input.formats : [...input.formats, 'pdf' as const];
  const draw = (one: RenderInput, how: Look = look) => (verdict === 'zugferd' ? drawEInvoice(one, how) : renderSync(one, how));
  let drawn: ReturnType<typeof renderSync>;
  // The page's language, or a name on it, has letters the PDF cannot draw. Where the law asks for the PDF it is made all the
  // same: in German, which every business in Germany reads, where the language itself is the trouble, and spelt with the
  // letters there are. Elsewhere the print page has them all.
  // What takes an e-invoice back is one, however small it is.
  if (verdict === 'zugferd' && (input.kind !== 'invoice' || lawAsks(bound, settings)) && undrawnIn(plain, look).length > 0) {
    look.onSpelt?.(bound);
    drawn = draw({ ...(canSay(plain.subject.locale) ? plain : inGerman(plain)), formats: ['html', 'pdf'] }, { ...look, spell: (page, words) => speltPage(page, words.lettersReplaced) });
  } else {
    drawn = draw({ ...plain, formats });
    if (isError(drawn) && drawn.code === 'LATIN_ONLY') drawn = draw({ ...plain, formats: ['html', 'pdf'] });
  }
  if (isError(drawn)) return drawn;
  if (!hasPdf(drawn)) return drawn.map((file) => ({ ...file, original: { format: file.format } }));
  const mark = verdict === 'zugferd' ? { format: 'zugferd', profile: 'en16931' } : { format: 'pdf' };
  return drawn.map((file) => (file.format === 'pdf' ? { ...file, original: mark } : file));
}

function drawEInvoice(input: RenderInput, look: Look): readonly RenderedDocument[] | DocumentError {
  const bound = boundOf(input, look);
  const { data } = dataOf(input, bound, look.draft);
  return renderSync(input, { ...look, seal: sealFor({ xml: new TextEncoder().encode(writeCii(data)), title: titleOf(data, input, bound.facts.corrects), author: data.seller.name, at: input.subject.now.iso }) });
}

function titleOf(data: InvoiceData, input: RenderInput, part: boolean): string {
  const words = wordsFor(input.subject.locale);
  return `${data.type === '380' ? words.kindInvoice : part ? words.kindCreditNote : words.kindCancellation} ${data.number}`;
}

/**
 * What would hold this invoice back once it is issued. Empty while e-invoices
 * are off and wherever nobody has to send one. It answers as soon as a day to
 * begin is set, also before that day: that is when there is time to complete
 * a customer.
 *
 * It MAKES the original, as `renderOriginal` does and through the same steps,
 * and hands over why that failed instead of the files. So whatever passes here
 * can be drawn: once an invoice is issued its lines are locked, and nobody
 * could put right what this had missed.
 *
 * Where nothing holds it back, it may still say what is worth a look: whom it
 * is for is a row of question marks on the page (`hint`).
 */
export function heldBack(input: RenderInput): readonly DocumentReason[] {
  if (input.original?.missing) return gone(input, input.original.missing.notBefore);
  try {
    const asked = tidy({ ...input, original: input.original ?? { others: [] } });
    const settings = settingsFrom(asked.settings);
    const today = asked.subject.now.iso.slice(0, 10);
    let hints: readonly DocumentReason[] = [];
    const look = isIssued(asked) ? ISSUED : draftOf(settings.einvoicesFrom > today ? settings.einvoicesFrom : today);
    const outcome = make(asked, { ...look, onSpelt: (bound) => (hints = unreadable(bound)) });
    if (!isError(outcome)) return hints;
    return outcome.reasons ?? [refusal(outcome)];
  } catch (error) {
    return [undrawn(error instanceof Error ? error.message : String(error))];
  }
}

/** Whom the page cannot name: what it prints of them has a question mark for a letter. */
function unreadable({ facts, body }: BoundDocument): readonly DocumentReason[] {
  const { postcode, city } = facts.customer;
  const town = [postcode, city].filter((part) => part !== '').join(' ');
  const address = [...body.customer, ...(body.customer.some((line) => line.includes(city)) ? [] : [town])].filter((line) => line.trim() !== '').join(', ');
  const hint = (code: 'customer-name-letters' | 'customer-address-letters', text: string): DocumentReason[] => (isLost(text) ? [{ ...reasonOf(code, spelt(text).text.slice(0, 200)), hint: true }] : []);
  return [...hint('customer-name-letters', body.customerName), ...hint('customer-address-letters', address)];
}

/**
 * An issued row the host has no original of, and nothing kept to make one
 * from: whether there should be one. That happens when an older backup of the
 * host's own data was put back. On the day e-invoices began, some invoices
 * went out before the switch, so that day does not count; and an invoice sent
 * before it with a later date on it is told by the day the host knows it by.
 * One the law asks for and today's details do not carry is missing all the same.
 */
function gone(input: RenderInput, notBefore: string): readonly DocumentReason[] {
  try {
    const asked = tidy(input);
    const settings = settingsFrom(asked.settings);
    const from = settings.einvoicesFrom;
    const bound = boundOf(asked, ISSUED);
    const others = asked.original?.others ?? [];
    const { issued, number } = bound.body;
    if (from === '' || settings.seller.country !== 'DE' || !hasOriginal(asked, bound, settings)) return [];
    if (asked.kind === 'invoice' ? !isIssued(asked) : asked.subject.fields.issuedAt == null) return [];
    if (number === '' || issued <= from || notBefore <= from) return [];
    return verdictOf(asked.kind, bound, settings, dataOf(asked, bound, false).reasons, others) === 'pdf' ? [] : [reasonOf('original-missing', number)];
  } catch {
    // Nothing is held back here, and a guess would worry somebody for nothing.
    return [];
  }
}

/** Whether the invoice went out already, by the app's own word: then it is asked about as it is, not as it could be. */
function isIssued(input: RenderInput): boolean {
  const { facts, body } = documentFrom(input.kind, input.subject, input.body, input.settings);
  return facts.status !== '' && facts.status !== 'draft' && body.issued !== '';
}

/** A refusal of the plain draw as a reason: a customer without a name is one nobody is asked for elsewhere. */
function refusal(outcome: DocumentError): DocumentReason {
  return outcome.code === 'MISSING_SLOT' && outcome.detail === "'customerName' has no value" ? reasonOf('customer-name') : undrawn(outcome.detail ?? outcome.code);
}
const undrawn = (detail: string): DocumentReason => reasonOf('undrawn', detail.slice(0, 200));
