/**
 * A document drawn from a subject: the refusals, the layout, and the bytes in
 * each format. The page half and the server half draw through this one
 * function, which is what makes "the same mapping gives the same bytes in a
 * page and on a server" structural rather than aspirational. It holds nothing
 * only one of them needs: what an original takes (the fonts, the invoice as
 * data) is the server half's, and arrives here as options.
 *
 * ── THE ORDER OF REFUSALS, WHICH IS THE WHOLE DESIGN ───────────────────────
 *
 *   1. UNSUPPORTED_KIND — before anything is read.
 *   2. INVALID_SUBJECT  — the body is not an object at all.
 *   3. MISSING_SLOT     — a required, non-defaulted slot has no value. All of
 *                         them, not the first: an operator fixing a mapping
 *                         wants the list.
 *   4. LATIN_ONLY       — checked over the LAID-OUT document, after the layout
 *                         and before a single byte is written, and only when
 *                         PDF was actually asked for. Asked for the PDF alone,
 *                         it is the answer; asked for both, the print copy is
 *                         returned without the PDF and a warning says so.
 *
 * Step 4's placement is the one worth defending. Checking earlier — over the
 * raw subject — would miss the words the layout itself contributes and would
 * check strings that never reach the page. Checking later, inside the writer,
 * could only refuse a page it had already half-drawn and would report the
 * first bad glyph rather than all of them. Checking only when `pdf` is in
 * `formats` is what makes the refusal the WRITER's rather than the subject's:
 * the same document renders in HTML, in every language, and the conformance
 * suite asserts that pairing.
 */

import type {
  DocumentError,
  RenderInput,
  RenderedDocument,
} from '@adminium/add-on-host/contracts';

import { isKnownKind, kinds, SIGNED_COPY } from './kinds.ts';
import { undrawnCharacters } from './pdf/helvetica.ts';
import { layout, type Document } from './render/layout.ts';
import { renderHtml } from './render/html.ts';
import { renderPdf, undrawnPicture } from './render/pdf.ts';
import { formatsFor } from './render/format.ts';
import { isRtl, wordsFor } from './render/words.ts';
import type { Seal } from './pdf/seal.ts';
import { heldPlain, reasonOf } from './einvoice/reasons.ts';
import { documentFrom, refuseSubject, type BoundDocument } from './subject.ts';

/** Every string the finished document will draw, for the coverage check. */
function drawnText(document: Document): string {
  const parts: string[] = [document.voidMark ?? ''];
  if (document.footer !== undefined) parts.push(document.footer.text, document.footer.page);
  for (const block of document.blocks) {
    switch (block.kind) {
      case 'letterhead':
        // The letter is drawn; the image is not (the PDF says so in a warning).
        parts.push(block.name, block.letter, ...block.lines);
        break;
      case 'parties':
        parts.push(block.toLabel, block.toName, ...block.toLines);
        for (const row of block.meta) parts.push(row.label, row.value);
        break;
      case 'title':
        parts.push(block.text);
        break;
      case 'items':
        for (const column of block.columns) parts.push(column.label);
        for (const row of block.rows) parts.push(...row.cells, row.note);
        break;
      case 'ladder':
        for (const row of block.rows) parts.push(row.label, row.value);
        break;
      case 'ledger':
        parts.push(block.heading, block.dueLabel, block.due);
        for (const row of block.rows) parts.push(row.date, row.method, row.amount);
        break;
      case 'signed':
        parts.push(block.heading, block.name, block.line);
        break;
      case 'passage':
        parts.push(block.heading, ...block.lines);
        break;
      case 'foot':
        parts.push(block.payLabel, block.footLabel, block.footText, ...block.payLines.map((line) => line.text));
        if (block.payOnline !== undefined) parts.push(block.payOnline.line, block.payOnline.until ?? '');
        break;
      case 'signature':
        parts.push(block.text);
        break;
      case 'checks':
        parts.push(block.heading);
        for (const row of block.rows) parts.push(row.label, row.answer);
        break;
      case 'snags':
        parts.push(block.heading, block.empty);
        for (const row of block.rows) parts.push(row.what, row.by, row.note);
        break;
      case 'signoff':
        // The picture's label is the page's words for a reader that cannot see it; the PDF does not print it.
        parts.push(block.heading, block.name, block.time);
        break;
    }
  }
  return parts.join('\n');
}

/** A filename that survives a shell, a download and somebody's file manager. */
function filenameFor(kind: string, number: string, extension: string): string {
  const safe = number
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${kind}${safe === '' ? '' : `-${safe}`}.${extension}`;
}

/** What the server half adds to a draw when it makes an original (`einvoice/original.ts`). */
export interface DrawOptions {
  /** The document as it is drawn, given what the subject says. */
  readonly bound?: (bound: BoundDocument) => BoundDocument;
  /** What the PDF is written with, instead of the plain writer. */
  readonly seal?: Seal;
  /** The page as the PDF can write it, where its fonts lack a letter; the HTML is drawn as it is. */
  readonly spell?: (page: Document, words: ReturnType<typeof wordsFor>) => Document;
}

/** What the subject says, laid out as the page both formats draw. */
function laidOut(input: RenderInput, options: DrawOptions): { document: Document; words: ReturnType<typeof wordsFor> } & Pick<BoundDocument, 'body' | 'facts'> {
  const drawn = documentFrom(input.kind, input.subject, input.body, input.settings);
  const { body, extras, facts } = options.bound === undefined ? drawn : options.bound(drawn);
  const words = wordsFor(input.subject.locale);
  // Whether the document's own words can be drawn in the PDF's fonts at all:
  // only then is an undrawable currency sign swapped for its code.
  const latin = undrawnCharacters(Object.values(words).join('\n')).length === 0;
  const document = layout({
    kind: input.kind,
    body,
    extras,
    facts,
    words,
    formats: formatsFor(input.subject.locale, facts.currency, { latin, cents: body.cents, timezone: input.subject.now.timezone }),
    locale: input.subject.locale,
    rtl: isRtl(input.subject.locale),
    authored: input.body !== undefined,
    narrow: input.paper === 'receipt-80mm',
    ...(input.copy === true ? { copy: true } : {}),
  });
  return { document, body, facts, words };
}

/** The characters of this document the PDF has no letter for: the very question a draw asks, without drawing. */
export function undrawnIn(input: RenderInput, options: DrawOptions = {}): readonly string[] {
  return undrawnCharacters(drawnText(laidOut(input, options).document));
}

export function renderSync(input: RenderInput, options: DrawOptions = {}): readonly RenderedDocument[] | DocumentError {
  if (!isKnownKind(input.kind)) {
    return {
      code: 'UNSUPPORTED_KIND',
      detail: `this add-on draws ${kinds()
        .map((kind) => `'${kind.id}'`)
        .join(', ')}`,
    };
  }

  if (input.body !== undefined && (typeof input.body !== 'object' || Array.isArray(input.body))) {
    // A body this provider cannot make sense of AT ALL. A body with a field
    // this release has not heard of is not this — `document.ts` decodes any
    // object leniently, because a renderer is handed documents stored months
    // ago by older versions of the surface and its job is to draw them.
    return { code: 'INVALID_SUBJECT', detail: 'the authored body is not an object' };
  }

  const refusal = refuseSubject(input.kind, input.subject);
  if (refusal !== null) return refusal;

  const { document, body, facts, words } = laidOut(input, options);
  if (facts.ownWrong.length > 0) return heldPlain(facts.ownWrong.map((code) => reasonOf(code)));
  const written = options.spell === undefined ? document : options.spell(document, words);
  // A statement is in no series: it is named by the day it runs to. A signed
  // copy is in none either, and is named by the work — never by a code.
  const fileNumber =
    input.kind === 'statement'
      ? facts.statement.periodTo !== '' ? facts.statement.periodTo : facts.today
      : input.kind === SIGNED_COPY
        ? facts.signedCopy.work
        : body.number;
  const named = input.copy === true ? `${fileNumber}-copy` : fileNumber;
  const kind = kinds().find((entry) => entry.id === input.kind)!;
  let formats = input.formats.filter((format) => kind.formats.includes(format));
  const warnings: string[] = [];

  if (formats.includes('pdf')) {
    const dropped = undrawnCharacters(drawnText(written));
    if (dropped.length > 0) {
      /*
       * Asked for the PDF ALONE, the answer is the typed refusal, naming the
       * glyphs (the contract's own case). Asked for both, the print copy is
       * still a complete document in every language — so it is returned, and
       * the missing PDF is said in the warning, in the document's language:
       * "use Print and choose Save as PDF". A refusal of both would leave an
       * Arabic or Chinese client with nothing to open.
       */
      if (!formats.includes('html')) {
        return {
          code: 'LATIN_ONLY',
          detail:
            'this add-on draws PDF in the base-14 fonts, which cover Latin scripts only; ' +
            'the same document renders in HTML in every language',
          dropped,
        };
      }
      formats = formats.filter((format) => format !== 'pdf');
      warnings.push(words.noPdf);
    }
  }

  // A cancellation prints its own number, not the one it was handed (`asCancellation`), and the host's list says the same.
  const printed = body.number.trim();
  const numbered = facts.cancels && printed !== '' && printed.length <= 60 && printed !== input.subject.number ? { number: printed } : {};
  const documents: RenderedDocument[] = [];
  for (const format of formats) {
    documents.push(
      format === 'html'
        ? {
            format: 'html',
            filename: filenameFor(input.kind, named, 'html'),
            mediaType: 'text/html; charset=utf-8',
            bytes: renderHtml(document, input.paper),
            locale: input.subject.locale,
            warnings,
            ...numbered,
          }
        : {
            format: 'pdf',
            filename: filenameFor(input.kind, named, 'pdf'),
            mediaType: 'application/pdf',
            bytes: renderPdf(written, input.paper, options.seal),
            locale: input.subject.locale,
            // The comp's five image slots are `data:` URIs. HTML carries one
            // directly; a PDF would need an XObject, a decoder for whatever
            // the URI holds and a position on the image formats — all of
            // which is a runtime dependency this package refuses.
            // So the letterhead is drawn as text, and the caller is TOLD,
            // rather than finding a missing mark on a printed invoice.
            warnings: [
              ...(imageIn(document) ? ['the letterhead image is drawn in HTML only'] : []),
              // A picture the host handed over that this writer cannot draw (an
              // image too large to decode, say) is left off the PDF, and said.
              ...(undrawnPicture(document) ? ['the signature picture is drawn in HTML only'] : []),
            ],
            ...numbered,
          },
    );
  }
  return documents;
}

/** Whether the letterhead carries an image, which the HTML draws and the PDF cannot. */
function imageIn(document: Document): boolean {
  return document.blocks.some((block) => block.kind === 'letterhead' && block.image !== '');
}

