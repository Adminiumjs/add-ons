/**
 * From a file somebody was sent to the invoice in it, or to the reason why
 * there is none to show. Everything happens on the bytes handed in: nothing is
 * fetched, asked or kept.
 */
import { CII, readCii } from './cii.ts';
import type { ReadInvoice } from './model.ts';
import { filesInPdf } from './pdf.ts';
import { Budget, FILE_MOST, Refused } from './refused.ts';
import { readUbl, UBL } from './ubl.ts';
import { readXml, xmlText } from './xml.ts';

export interface Found {
  /** The attached file's name; `''` where the file itself is the invoice. */
  readonly name: string;
  readonly invoice: ReadInvoice;
}

export interface Opened {
  readonly from: 'xml' | 'pdf';
  /** One or more; the one the standard names comes first. */
  readonly found: readonly Found[];
  /** Files attached to the PDF that are no invoice. */
  readonly others: readonly string[];
  /** The attached file that is the invoice by its name and cannot be read, where another one is shown in its place. */
  readonly unread: string | null;
  /** The PDF's table was broken and was made anew. */
  readonly repaired: boolean;
}

/** Every step the file itself decides on is counted against this. */
const STEPS = 60_000_000;

/** What an attached invoice is called, the likeliest first. */
const NAMES: readonly string[] = ['factur-x.xml', 'xrechnung.xml', 'zugferd-invoice.xml'];

function invoiceIn(bytes: Uint8Array): ReadInvoice {
  const text = xmlText(bytes);
  // A web page is a kind of file of its own, not an XML file with a fault.
  if (/^\s*(?:<!doctype\s+html|<html)/i.test(text.slice(0, 300))) throw new Refused('kind');
  const root = readXml(text);
  if (root.name === 'CrossIndustryInvoice' && root.space.startsWith(CII)) return readCii(root);
  if ((root.name === 'Invoice' || root.name === 'CreditNote') && root.space.startsWith(UBL)) return readUbl(root);
  throw new Refused(root.name === 'CrossIndustryDocument' && root.space.startsWith('urn:ferd:') ? 'zugferd-1' : 'not-invoice');
}

export function openInvoice(bytes: Uint8Array): Opened {
  if (bytes.length > FILE_MOST) throw new Refused('big');
  const head = String.fromCharCode(...bytes.subarray(0, 1024));
  if (!head.includes('%PDF-')) {
    // Whatever its encoding, an XML file begins with this sign.
    if (!/^(?:\u00ef\u00bb\u00bf|\u00ff\u00fe|\u00fe\u00ff)?[\s\0]*</.test(head)) throw new Refused('kind');
    return { from: 'xml', found: [{ name: '', invoice: invoiceIn(bytes) }], others: [], unread: null, repaired: false };
  }

  const { files, repaired } = filesInPdf(bytes, new Budget(STEPS));
  const place = (name: string): number => {
    const at = NAMES.indexOf(name.toLowerCase());
    return at < 0 ? NAMES.length : at;
  };
  const found: Found[] = [];
  const others: string[] = [];
  let why: Refused | null = null;
  let unread: string | null = null;
  for (const { name, data } of [...files].sort((a, b) => place(a.name) - place(b.name))) {
    const named = place(name) < NAMES.length;
    if (!named && !/\.xml$/i.test(name)) {
      others.push(name);
      continue;
    }
    try {
      if (data === null) throw new Refused('broken');
      found.push({ name, invoice: invoiceIn(data) });
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      others.push(name);
      // The invoice by its name is there and cannot be read: that is the answer, not "no invoice".
      if (named) {
        why ??= error;
        unread ??= name;
      }
    }
  }
  if (found.length === 0) throw why ?? new Refused('plain-pdf');
  return { from: 'pdf', found, others, unread, repaired };
}
