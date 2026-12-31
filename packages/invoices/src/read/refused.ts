/**
 * WHY A FILE IS NOT READ. A stranger wrote it, so every way it can be wrong
 * ends here: in one of these words, which the page says in the reader's
 * language, and never in a page that stands still.
 */
import { unpack } from '../pdf/zlib.ts';

export type Refusal =
  /** Neither a PDF nor an XML file. */
  | 'kind'
  /** More than one file is allowed to be, as it lies there. */
  | 'big'
  /** It unpacks to more, nests deeper or takes more steps than any invoice does. */
  | 'heavy'
  /** Cut short or damaged. */
  | 'broken'
  /** The XML brings a document type, which can point outside the file. No invoice needs one. */
  | 'doctype'
  /** Text in an encoding that is not read here, or not in the one it names. */
  | 'letters'
  /** The PDF is locked. */
  | 'locked'
  /** A PDF with nothing attached that reads as an invoice. */
  | 'plain-pdf'
  /** XML, but of something else. */
  | 'not-invoice'
  /** ZUGFeRD 1, of 2014: no e-invoice under today's rules. */
  | 'zugferd-1';

export class Refused extends Error {
  readonly why: Refusal;
  constructor(why: Refusal) {
    super(why);
    this.name = 'Refused';
    this.why = why;
  }
}

/** The largest file that is opened. */
export const FILE_MOST = 30 * 1024 * 1024;
/** What everything unpacked out of one file may come to. */
export const UNPACKED_MOST = 60 * 1024 * 1024;

/**
 * What one file may cost in all, counted down as it is read. Every loop whose
 * length the FILE decides takes its steps from here, so that no order of
 * tables, streams and pointers can keep the page busy.
 */
export class Budget {
  private steps: number;
  private bytes = UNPACKED_MOST;
  private tables = 200_000_000;
  constructor(steps: number) {
    this.steps = steps;
  }
  spend(steps: number): void {
    this.steps -= steps;
    if (this.steps < 0) throw new Refused('heavy');
  }
  /** A packed stream's bytes, or `null` for a damaged one. What it cost counts either way. */
  unpack(packed: Uint8Array): Uint8Array | null {
    const { data, length, work, stopped } = unpack(packed, this.bytes, this.tables);
    if (stopped) throw new Refused('heavy');
    this.tables -= work;
    this.unpacked(length);
    this.spend(packed.length >> 3);
    return data;
  }
  unpacked(bytes: number): void {
    this.bytes -= bytes;
    if (this.bytes < 0) throw new Refused('heavy');
  }
}
