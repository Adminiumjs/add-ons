/**
 * A SPREADSHEET'S OWN FILE, READ IN THE BROWSER. Only what a list needs: the
 * sheets by name, their cells as text, and dates as days. The file is opened
 * here and goes nowhere.
 */
import type { Line } from './table.ts';

export class NotASheet extends Error {}
/** Unpacked, a list of addresses is far below this. A file that swells further was made to. */
const MOST_UNPACKED = 80 * 1024 * 1024;
const MOST_LINES = 20_000;
const MOST_CELLS = 200;

interface Packed {
  how: number;
  from: number;
  size: number;
}

/** What lies in a zip file, by name. */
function packedIn(bytes: Uint8Array): Map<string, Packed> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  const lowest = Math.max(0, end - 65_535);
  while (end >= lowest && view.getUint32(end, true) !== 0x06054b50) end -= 1;
  if (end < lowest) throw new NotASheet('no directory');
  const out = new Map<string, Packed>();
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left -= 1) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new NotASheet('a broken directory');
    const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + view.getUint16(at + 28, true)));
    const local = view.getUint32(at + 42, true);
    const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    out.set(name, { how: view.getUint16(at + 10, true), from, size: view.getUint32(at + 20, true) });
    at += 46 + view.getUint16(at + 28, true) + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  return out;
}

async function unpack(bytes: Uint8Array, one: Packed, room: { left: number }): Promise<string> {
  const held = bytes.slice(one.from, one.from + one.size);
  if (one.how === 0) {
    room.left -= held.length;
    return new TextDecoder().decode(held);
  }
  if (one.how !== 8) throw new NotASheet('packed in another way');
  const reader = new Blob([held]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const letters = new TextDecoder();
  let out = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return out + letters.decode();
    room.left -= value.length;
    if (room.left < 0) {
      await reader.cancel();
      throw new NotASheet('too large');
    }
    out += letters.decode(value, { stream: true });
  }
}

const NAMED: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = (text: string): string =>
  text
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, name: string) => {
      const code = name.startsWith('#x') ? Number.parseInt(name.slice(2), 16) : name.startsWith('#') ? Number(name.slice(1)) : Number.NaN;
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : (NAMED[name] ?? whole);
    })
    .replace(/_x([\da-f]{4})_/gi, (_whole, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)));

/** The marks of an XML text one after the other, with the words between them. */
function* marks(xml: string): Generator<{ name: string; open: boolean; alone: boolean; has: (key: string) => string | null; text: string }> {
  const pattern = /<(\/?)(?:[\w.-]+:)?([\w.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>([^<]*)/g;
  for (let found = pattern.exec(xml); found !== null; found = pattern.exec(xml)) {
    const rest = found[3]!;
    yield {
      name: found[2]!,
      open: found[1] === '',
      alone: found[4] === '/',
      has: (key) => {
        const value = new RegExp(`(?:^|\\s)(?:[\\w.-]+:)?${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(rest);
        return value === null ? null : plain(value[1] ?? value[2] ?? '');
      },
      text: found[5]!,
    };
  }
}

/** The texts a workbook keeps once and points at. What is written above a word to say how it sounds is not part of it. */
function sharedTexts(xml: string): string[] {
  const out: string[] = [];
  let now = '';
  let sound = false;
  for (const one of marks(xml)) {
    if (one.name === 'si' && one.open) now = '';
    if (one.name === 'rPh') sound = one.open && !one.alone;
    if (one.name === 't' && one.open && !sound) now += plain(one.text);
    if (one.name === 'si' && (!one.open || one.alone)) out.push(now);
  }
  return out;
}

type Look = { kind: 'plain' } | { kind: 'date' } | { kind: 'zeros'; width: number };
const BUILT_IN_DATES = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 45, 46, 47, 50, 51, 52, 53, 54, 55, 56, 57, 58]);
/** How each style shows a number: as a day, as a postcode with its zeros in front, or as it is. */
function looks(xml: string): Look[] {
  const codes = new Map<number, string>();
  const out: Look[] = [];
  let inside = false;
  for (const one of marks(xml)) {
    if (one.name === 'numFmt' && one.open) codes.set(Number(one.has('numFmtId')), one.has('formatCode') ?? '');
    if (one.name === 'cellXfs') inside = one.open;
    if (one.name !== 'xf' || !one.open || !inside) continue;
    const id = Number(one.has('numFmtId') ?? 0);
    const code = codes.get(id);
    const bare = (code ?? '').replace(/"[^"]*"|\\.|\[(?!h|m|s)[^\]]*\]/gi, '');
    if (BUILT_IN_DATES.has(id) || (code !== undefined && /[dmyhs]/i.test(bare) && !/[0#?]{2}/.test(bare.replace(/s+[.,]0+/gi, '')))) out.push({ kind: 'date' });
    else if (/^0{2,}$/.test(bare)) out.push({ kind: 'zeros', width: bare.length });
    else out.push({ kind: 'plain' });
  }
  return out;
}

/** A day is a number of days since 1900, or since 1904 in files from an old Mac; what is behind the comma is the time. */
export function dayOfNumber(value: number, from1904: boolean): string {
  const days = Math.floor(value) + (from1904 ? 1462 : 0);
  const minutes = Math.round((value - Math.floor(value)) * 1440);
  const time = `${String(Math.floor(minutes / 60) % 24).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  if (value < 1 && !from1904) return time;
  const day = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000).toISOString().slice(0, 10);
  return minutes === 0 ? day : `${day} ${time}`;
}

/** A number without the tail of zeros and nines a spreadsheet drags along, and never as 4.9E+11. */
function numberText(text: string): string {
  const value = Number(text);
  if (!Number.isFinite(value)) return text;
  if (Number.isInteger(value) && Math.abs(value) < 1e21) return BigInt(value).toString();
  return String(Number(value.toPrecision(15)));
}

const columnOf = (ref: string): number => [...ref.replace(/\d+$/, '')].reduce((sum, one) => sum * 26 + (one.charCodeAt(0) - 64), 0) - 1;

function rowsIn(xml: string, texts: readonly string[], styles: readonly Look[], from1904: boolean): Line[] {
  const out: Line[] = [];
  let cells: string[] = [];
  let no = 0;
  let at = -1;
  let kind = '';
  let style = 0;
  let value = '';
  let taking = false;
  for (const one of marks(xml)) {
    if (one.name === 'row' && one.open) {
      no = Number(one.has('r') ?? no + 1);
      cells = [];
      at = -1;
    } else if (one.name === 'c' && one.open) {
      const ref = one.has('r');
      at = ref === null ? at + 1 : columnOf(ref);
      kind = one.has('t') ?? 'n';
      style = Number(one.has('s') ?? 0);
      value = '';
    }
    if ((one.name === 'v' || one.name === 't') && one.open) {
      taking = true;
      value += plain(one.text);
    } else if (taking) taking = false;
    if (one.name === 'c' && (!one.open || one.alone) && at >= 0 && at < MOST_CELLS && value !== '') {
      const look = styles[style];
      while (cells.length <= at) cells.push('');
      if (kind === 's') cells[at] = texts[Number(value)] ?? '';
      else if (kind === 'n') {
        const text = numberText(value.trim());
        cells[at] = look?.kind === 'date' && Number(text) >= 0 ? dayOfNumber(Number(text), from1904) : look?.kind === 'zeros' ? text.padStart(look.width, '0') : text;
      } else cells[at] = kind === 'e' ? '' : kind === 'd' ? value.replace('T', ' ').replace(/:\d{2}(\.\d+)?Z?$/, '') : value;
    }
    if (one.name === 'row' && (!one.open || one.alone) && cells.some((cell) => cell.trim() !== '')) {
      out.push({ no, cells });
      if (out.length > MOST_LINES) return out;
    }
  }
  return out;
}

export interface Sheet {
  name: string;
  lines: Line[];
}
/** Every sheet that has something in it and is not hidden. */
export async function sheetsOf(bytes: Uint8Array): Promise<Sheet[]> {
  let inside: Map<string, Packed>;
  try {
    inside = packedIn(bytes);
  } catch (caught) {
    throw caught instanceof NotASheet ? caught : new NotASheet('a broken file');
  }
  const room = { left: MOST_UNPACKED };
  const read = async (name: string): Promise<string> => {
    const one = inside.get(name) ?? [...inside].find(([other]) => other.toLowerCase() === name.toLowerCase())?.[1];
    return one === undefined ? '' : unpack(bytes, one, room);
  };
  const book = await read('xl/workbook.xml');
  if (book === '') throw new NotASheet('no workbook');
  const where = new Map<string, string>();
  for (const one of marks(await read('xl/_rels/workbook.xml.rels'))) if (one.name === 'Relationship') where.set(one.has('Id') ?? '', one.has('Target') ?? '');
  const texts = sharedTexts(await read('xl/sharedStrings.xml'));
  const styles = looks(await read('xl/styles.xml'));
  let from1904 = false;
  const named: { name: string; path: string }[] = [];
  for (const one of marks(book)) {
    if (one.name === 'workbookPr') from1904 = /^(1|true)$/i.test(one.has('date1904') ?? '');
    if (one.name !== 'sheet' || !one.open || (one.has('state') ?? 'visible') !== 'visible') continue;
    const target = where.get(one.has('id') ?? '') ?? '';
    named.push({ name: one.has('name') ?? '', path: target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}` });
  }
  const out: Sheet[] = [];
  for (const one of named) {
    const lines = rowsIn(await read(one.path), texts, styles, from1904);
    if (lines.length > 0) out.push({ name: one.name, lines });
  }
  return out;
}
