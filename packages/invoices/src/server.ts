/**
 * The `document-render@1` provider — the module Adminium loads when a document
 * profile names this add-on (`manifest.addOn.provides[].server`).
 *
 * It is the SERVER half for the reason `barcode-labels` grew one: not to keep
 * a secret out of a browser — this add-on has no secret, no egress and no
 * account — but because the engine's `document.render` job runs in Node and
 * has to import something. The drawing itself is `draw.ts`, which the page
 * half uses too. What only this half holds is the ORIGINAL of an invoice: the
 * one file Adminium keeps and hands out for ever, with the invoice as data
 * inside it (`einvoice/original.ts`), and the fonts that file has to carry.
 */

import type {
  DocumentError,
  DocumentKind,
  DocumentOutline,
  DocumentReason,
  DocumentRenderer,
  RenderInput,
  RenderedDocument,
} from '@adminium/add-on-host/contracts';

import { renderSync } from './draw.ts';
import { ORIGINAL_KINDS } from './einvoice/decide.ts';
import { heldBack, renderOriginal } from './einvoice/original.ts';
import { tidy } from './einvoice/tidy.ts';
import { describe, kinds } from './kinds.ts';

const KEY = 'invoices';

export class InvoiceDocumentRenderer implements DocumentRenderer {
  readonly key = KEY;

  kinds(): readonly DocumentKind[] {
    return kinds();
  }

  describe(kind: string): DocumentOutline {
    return describe(kind);
  }

  originals(): readonly { readonly kind: string; readonly when: 'issued' | 'void' }[] {
    return ORIGINAL_KINDS;
  }

  /**
   * The contract's async member — a thin wrapper, and the asynchrony is the
   * CONTRACT's rather than this renderer's. Nothing here awaits anything: no
   * network, no disk, no font to load.
   */
  render(input: RenderInput): Promise<readonly RenderedDocument[] | DocumentError> {
    if (input.original !== undefined) return Promise.resolve(renderOriginal(input));
    // A copy stands beside an original, and spells everything as that does.
    return Promise.resolve(renderSync(input.copy === true ? tidy(input) : input));
  }

  /** What would hold an e-invoice back, so a screen can say it before the invoice is issued. */
  check(input: RenderInput): Promise<readonly DocumentReason[]> {
    return Promise.resolve(heldBack(input));
  }
}

export { renderSync };

export default new InvoiceDocumentRenderer();
