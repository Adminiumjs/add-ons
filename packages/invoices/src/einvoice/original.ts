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

import { renderSync } from '../draw.ts';
import { sealFor } from '../pdf/archive.ts';
import { formatsFor } from '../render/format.ts';
import { wordsFor } from '../render/words.ts';
import { settingsFrom } from '../settings.ts';
import { documentFrom, type BoundDocument } from '../subject.ts';
import { writeCii } from './cii.ts';
import { hasOriginal, lawAsks, verdictOf } from './decide.ts';
import { invoiceData, type InvoiceData } from './model.ts';
import { reasonOf, sayAll } from './reasons.ts';

/** The invoice as it was issued, whatever has happened to it since. */
export function asIssued(bound: BoundDocument): BoundDocument {
  return {
    ...bound,
    facts: { ...bound.facts, status: '', voidedOn: '', payments: [], paid: null, balance: null, refunded: null, credited: null, credits: [], today: bound.body.issued },
  };
}

const boundOf = (input: RenderInput): BoundDocument => asIssued(documentFrom(input.kind, input.subject, input.body, input.settings));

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

const held = (reasons: readonly DocumentReason[]): DocumentError => {
  const says = sayAll(reasons);
  return { code: 'HELD', detail: says['en-US'], says, reasons };
};

const isError = (outcome: ReturnType<typeof renderSync>): outcome is DocumentError => !Array.isArray(outcome);

/** The answer to "this row has no original yet": the original, a refusal with its reasons, or nothing at all for a row that is not one. */
export function renderOriginal(input: RenderInput): readonly RenderedDocument[] | DocumentError {
  const settings = settingsFrom(input.settings);
  const { original, ...plain } = input;
  const bound = boundOf(input);
  // Not a row for this: nothing is drawn, and the host asks again without the word.
  if (!hasOriginal(input, bound, settings)) return [];

  const { reasons } = dataOf(input, bound, false);
  const verdict = verdictOf(input.kind, bound, settings, reasons, original?.others ?? []);
  if (verdict === 'held') return held(reasons);

  const formats = input.formats.includes('pdf') ? input.formats : [...input.formats, 'pdf' as const];
  const drawn = verdict === 'zugferd' ? drawEInvoice({ ...plain, formats }) : renderSync({ ...plain, formats }, { bound: asIssued });
  if (isError(drawn)) return drawn;
  if (drawn.some((file) => file.format === 'pdf')) {
    const mark = verdict === 'zugferd' ? { format: 'zugferd', profile: 'en16931' } : { format: 'pdf' };
    return drawn.map((file) => (file.format === 'pdf' ? { ...file, original: mark } : file));
  }

  // The page's language has letters the PDF cannot draw.
  if (verdict === 'zugferd' && lawAsks(bound, settings)) {
    // The law asks for the PDF, so it is made in German, which every business in Germany reads.
    const german = drawEInvoice({ ...plain, formats: ['html', 'pdf'], subject: { ...plain.subject, locale: 'de-DE' } });
    if (isError(german)) return german;
    if (german.some((file) => file.format === 'pdf')) {
      return german.map((file) => (file.format === 'pdf' ? { ...file, original: { format: 'zugferd', profile: 'en16931' } } : file));
    }
    // Still not: a name nobody can translate. Which letters is the PDF's own refusal.
    const refusal = renderSync({ ...plain, formats: ['pdf'], subject: { ...plain.subject, locale: 'de-DE' } }, { bound: asIssued });
    const letters = isError(refusal) ? (refusal.dropped ?? []).join(' ') : '';
    return held([reasonOf('letters', letters)]);
  }
  return drawn.map((file) => ({ ...file, original: { format: file.format } }));
}

function drawEInvoice(input: RenderInput): readonly RenderedDocument[] | DocumentError {
  const { data } = dataOf(input, boundOf(input), false);
  return renderSync(input, { bound: asIssued, seal: sealFor({ xml: new TextEncoder().encode(writeCii(data)), title: titleOf(data, input), author: data.seller.name, at: input.subject.now.iso }) });
}

function titleOf(data: InvoiceData, input: RenderInput): string {
  const words = wordsFor(input.subject.locale);
  return `${data.type === '381' ? words.kindCancellation : words.kindInvoice} ${data.number}`;
}

/**
 * What would hold this invoice back once it is issued. Empty while e-invoices
 * are off and wherever nobody has to send one. It answers as soon as a day to
 * begin is set, also before that day: that is when there is time to complete
 * a customer.
 */
export function heldBack(input: RenderInput): readonly DocumentReason[] {
  const settings = settingsFrom(input.settings);
  const bound = boundOf(input);
  const begun = { ...bound, body: { ...bound.body, issued: '9999-12-31' } };
  if (!hasOriginal(input, begun, settings)) return [];
  if (verdictOf(input.kind, bound, settings, [reasonOf('number')], input.original?.others ?? []) !== 'held') return [];
  return dataOf(input, bound, true).reasons;
}
