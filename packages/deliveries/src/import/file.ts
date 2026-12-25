/** A FILE, WHATEVER IT IS CALLED, INTO LINES. It is read where it was chosen, in the browser, and never sent anywhere as a file. */
import { lettersOf, type Letters } from './letters.ts';
import { linesOf, type Line } from './table.ts';
import { NotASheet, sheetsOf, type Sheet } from './xlsx.ts';

export const MOST_BYTES = 8 * 1024 * 1024;
export const MOST_LINES = 5000;
export type FileTrouble = 'empty' | 'large' | 'oldSheet' | 'notAList' | 'locked';
export class FileRefused extends Error {
  readonly why: FileTrouble;
  constructor(why: FileTrouble) {
    super(why);
    this.why = why;
  }
}

export interface Opened {
  name: string;
  /** A spreadsheet's sheets, or the one list a text file is. */
  sheets: Sheet[];
  /** How the letters were read, for a text file. */
  letters: Letters | null;
  sure: boolean;
  /** More lines than are taken at once. */
  over: number;
}

const starts = (bytes: Uint8Array, ...with_: number[]): boolean => with_.every((one, at) => bytes[at] === one);
const cut = (lines: Line[]): Line[] => lines.slice(0, MOST_LINES + 1);

export async function openList(name: string, bytes: Uint8Array, letters?: Letters): Promise<Opened> {
  if (bytes.length === 0) throw new FileRefused('empty');
  if (bytes.length > MOST_BYTES) throw new FileRefused('large');
  // An old spreadsheet, or a new one with a password on it: both lie in the same kind of box.
  if (starts(bytes, 0xd0, 0xcf, 0x11, 0xe0)) throw new FileRefused(/\.xls[xmb]$/i.test(name) ? 'locked' : 'oldSheet');
  if (starts(bytes, 0x50, 0x4b)) {
    let sheets: Sheet[];
    try {
      sheets = await sheetsOf(bytes);
    } catch (caught) {
      throw new FileRefused(caught instanceof NotASheet && caught.message === 'too large' ? 'large' : 'notAList');
    }
    if (sheets.length === 0) throw new FileRefused('empty');
    return { name, sheets: sheets.map((one) => ({ ...one, lines: cut(one.lines) })), letters: null, sure: true, over: Math.max(0, sheets[0]!.lines.length - MOST_LINES - 1) };
  }
  // A document or a picture; a list has no such letters in it.
  if (starts(bytes, 0x25, 0x50, 0x44, 0x46) || starts(bytes, 0x89, 0x50, 0x4e, 0x47) || starts(bytes, 0xff, 0xd8, 0xff) || starts(bytes, 0x7b, 0x5c, 0x72, 0x74, 0x66)) throw new FileRefused('notAList');
  const read = lettersOf(bytes, letters);
  const zeros = (read.text.slice(0, 4000).match(/\u0000/g) ?? []).length;
  if (letters === undefined && (zeros > 2 || /^\s*(?:<!doctype html|<html|<\?xml|\{\s*")/i.test(read.text))) throw new FileRefused('notAList');
  const { lines } = linesOf(read.text);
  if (lines.length === 0) throw new FileRefused('empty');
  return { name, sheets: [{ name: '', lines: cut(lines) }], letters: read.as, sure: read.sure, over: Math.max(0, lines.length - MOST_LINES - 1) };
}
