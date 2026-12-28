/**
 * What a PDF needs to be an ARCHIVE file with data inside (PDF/A-3): its fonts
 * and its colours in the file itself, a description a machine reads, and the
 * attached file. A plain document has none of it and is written as before.
 *
 * Types only, so the page half can name them without carrying a font.
 */
import type { FontWeight } from './helvetica.ts';

/** A TrueType font cut to the letters the writer draws. */
export interface EmbeddedFont {
  /** The name it goes by in the file: six letters, a plus, and a name of its own. */
  readonly name: string;
  /** The font file, deflated. */
  readonly data: Uint8Array;
  /** Its length before that. */
  readonly length: number;
  readonly bbox: readonly [number, number, number, number];
  readonly ascent: number;
  readonly descent: number;
  readonly capHeight: number;
  readonly stem: number;
  /** The width of each byte from 0x20 to 0xFF, in thousandths; 0 for a byte it does not draw. */
  readonly widths: readonly number[];
}

export interface Seal {
  /** By weight, and by face: a file carries the Central European letters only when it draws one. */
  readonly fonts: Readonly<Record<FontWeight, { readonly winansi: EmbeddedFont; readonly central: EmbeddedFont }>>;
  /** The colour profile every colour in the file is meant in, deflated, and its length before that. */
  readonly colours: { readonly data: Uint8Array; readonly length: number };
  /** The XMP packet, whole. */
  readonly description: Uint8Array;
  readonly attachment: { readonly name: string; readonly about: string; readonly mediaType: string; readonly data: Uint8Array; /** A PDF date. */ readonly at: string };
  /** Sixteen bytes in hex that tell this file from any other. */
  readonly id: string;
}
