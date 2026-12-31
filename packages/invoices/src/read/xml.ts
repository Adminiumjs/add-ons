/**
 * XML, as much of it as an invoice is written in.
 *
 * ── WHY NOT THE BROWSER'S OWN READER ───────────────────────────────────────
 *
 * The files come from strangers. What makes XML dangerous (a document type,
 * entities that name other files or unfold into gigabytes) belongs to the
 * language, so a reader of the whole language brings it along, and each
 * browser stops it somewhere else. This one never learned it: a document type
 * is refused where it begins, the five entities XML itself has are the only
 * ones, and nothing a file says is ever looked up anywhere.
 *
 * What it reads it reads strictly. A file that is not well formed is refused
 * rather than repaired: the accounting program next door would repair it
 * differently, and then two people read two invoices.
 *
 * It goes through the text once, from left to right, without calling itself,
 * and counts: levels, elements, attributes.
 */
import { Refused } from './refused.ts';

const DEPTH_MOST = 40;
const ELEMENTS_MOST = 300_000;
const ATTRIBUTES_MOST = 40;

export interface XmlElement {
  /** The address its prefix stands for, or `''`. */
  readonly space: string;
  /** Its name without the prefix. */
  readonly name: string;
  readonly attributes: ReadonlyMap<string, string>;
  readonly inside: XmlElement[];
  /** The text directly inside, its ends trimmed. */
  text: string;
  /** Set by whoever read it: what is never read is told to the person. */
  read: boolean;
}

interface Open {
  readonly element: XmlElement;
  /** The name as it is written, which the closing tag repeats. */
  readonly written: string;
  readonly spaces: ReadonlyMap<string, string> | null;
  readonly texts: string[];
}

const NAME = /[A-Za-z_\u00c0-\u02ff\u0370-\u1fff\u3001-\ud7ff][-\w.\u00b7-\u02ff\u0370-\u1fff\u3001-\ud7ff]*(?::[A-Za-z_\u00c0-\u02ff\u0370-\u1fff\u3001-\ud7ff][-\w.\u00b7-\u02ff\u0370-\u1fff\u3001-\ud7ff]*)?/y;
const SPACE = /[ \t\r\n]*/y;
const VALUE = /"[^"<]*"|'[^'<]*'/y;
/** Characters XML 1.0 has no way to hold, and halves of a pair. */
// eslint-disable-next-line no-control-regex
const UNHELD = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|\p{Cs}/u;

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Text as it was meant: the five entities, and characters given by number. */
function meant(raw: string): string {
  if (!raw.includes('&')) return raw;
  return raw.replace(/&([^;&]{0,12});?/g, (whole: string, name: string) => {
    if (!whole.endsWith(';')) throw new Refused('broken');
    const known = ENTITIES[name];
    if (known !== undefined) return known;
    const number = /^#(?:x([0-9A-Fa-f]{1,6})|(\d{1,7}))$/.exec(name);
    if (number === null) throw new Refused('broken');
    const code = number[1] === undefined ? Number(number[2]) : Number.parseInt(number[1], 16);
    if (code > 0x10ffff) throw new Refused('broken');
    const character = String.fromCodePoint(code);
    if (UNHELD.test(character)) throw new Refused('broken');
    return character;
  });
}

const XML_SPACE = 'http://www.w3.org/XML/1998/namespace';

export function readXml(text: string): XmlElement {
  if (UNHELD.test(text)) throw new Refused('broken');
  const open: Open[] = [];
  let root: XmlElement | null = null;
  let elements = 0;
  let at = 0;

  const match = (pattern: RegExp): string | null => {
    pattern.lastIndex = at;
    const found = pattern.exec(text);
    if (found === null) return null;
    at += found[0].length;
    return found[0];
  };
  const name = (): string => {
    const found = match(NAME);
    if (found === null) throw new Refused('broken');
    return found;
  };
  const past = (end: string): string => {
    const to = text.indexOf(end, at);
    if (to < 0) throw new Refused('broken');
    const inside = text.slice(at, to);
    at = to + end.length;
    return inside;
  };
  /** Every level looks up through the ones above it; there are never more than `DEPTH_MOST`. */
  const spaceOf = (prefix: string, own: ReadonlyMap<string, string> | null): string => {
    if (prefix === 'xml') return XML_SPACE;
    const here = own?.get(prefix);
    if (here !== undefined) return here;
    for (let level = open.length - 1; level >= 0; level -= 1) {
      const above = open[level]!.spaces?.get(prefix);
      if (above !== undefined) return above;
    }
    if (prefix !== '') throw new Refused('broken');
    return '';
  };
  const say = (raw: string): void => {
    const into = open.at(-1);
    if (into !== undefined) into.texts.push(raw);
    else if (raw.trim() !== '') throw new Refused('broken');
  };
  const close = (): void => {
    const done = open.pop()!;
    done.element.text = done.texts.join('').trim();
  };

  while (at < text.length) {
    const next = text.indexOf('<', at);
    if (next < 0) {
      say(meant(text.slice(at)));
      break;
    }
    if (next > at) say(meant(text.slice(at, next)));
    at = next + 1;
    const mark = text[at];

    if (mark === '?') {
      at += 1;
      past('?>');
    } else if (mark === '!') {
      if (text.startsWith('!--', at)) {
        at += 3;
        past('-->');
      } else if (text.startsWith('![CDATA[', at) && open.length > 0) {
        at += 8;
        say(past(']]>'));
      } else {
        throw new Refused(text.slice(at, at + 8).toUpperCase() === '!DOCTYPE' ? 'doctype' : 'broken');
      }
    } else if (mark === '/') {
      at += 1;
      const written = name();
      match(SPACE);
      if (text[at] !== '>' || open.at(-1)?.written !== written) throw new Refused('broken');
      at += 1;
      close();
    } else {
      // One element holds all the others.
      if (root !== null && open.length === 0) throw new Refused('broken');
      elements += 1;
      if (elements > ELEMENTS_MOST || open.length >= DEPTH_MOST) throw new Refused('heavy');
      const written = name();
      const given = new Map<string, string>();
      let spaces: Map<string, string> | null = null;
      for (;;) {
        const gap = match(SPACE)!;
        if (text[at] === '>' || text[at] === '/') break;
        if (gap === '') throw new Refused('broken');
        const attribute = name();
        match(SPACE);
        if (text[at] !== '=') throw new Refused('broken');
        at += 1;
        match(SPACE);
        const quoted = match(VALUE);
        if (quoted === null || given.has(attribute)) throw new Refused('broken');
        if (given.size >= ATTRIBUTES_MOST) throw new Refused('heavy');
        const value = meant(quoted.slice(1, -1));
        given.set(attribute, value);
        if (attribute === 'xmlns') (spaces ??= new Map()).set('', value);
        else if (attribute.startsWith('xmlns:')) (spaces ??= new Map()).set(attribute.slice(6), value);
      }
      const colon = written.indexOf(':');
      const element: XmlElement = {
        space: spaceOf(colon < 0 ? '' : written.slice(0, colon), spaces),
        name: colon < 0 ? written : written.slice(colon + 1),
        attributes: given,
        inside: [],
        text: '',
        read: false,
      };
      open.at(-1)?.element.inside.push(element);
      root ??= element;
      open.push({ element, written, spaces, texts: [] });
      if (text[at] === '/') {
        at += 1;
        close();
      }
      if (text[at] !== '>') throw new Refused('broken');
      at += 1;
    }
  }
  if (root === null || open.length > 0) throw new Refused('broken');
  return root;
}

/** What an XML file may name as its encoding here, and what that is called by the reader of bytes. */
const ENCODINGS: Readonly<Record<string, string>> = {
  'utf-8': 'utf-8',
  utf8: 'utf-8',
  'us-ascii': 'utf-8',
  ascii: 'utf-8',
  'utf-16': 'utf-16',
  'iso-8859-1': 'windows-1252',
  'iso-8859-15': 'iso-8859-15',
  'windows-1252': 'windows-1252',
};

/** The text of an XML file, by its first bytes and by what it says of itself. Bytes that are not in that encoding are refused, not replaced. */
export function xmlText(bytes: Uint8Array): string {
  const mark = (...first: number[]): boolean => first.every((byte, at) => bytes[at] === byte);
  let encoding: string;
  if (mark(0xef, 0xbb, 0xbf)) encoding = 'utf-8';
  else if (mark(0xff, 0xfe) || mark(0x3c, 0)) encoding = 'utf-16le';
  else if (mark(0xfe, 0xff) || mark(0, 0x3c)) encoding = 'utf-16be';
  else {
    const head = String.fromCharCode(...bytes.subarray(0, 200));
    const said = /^\s*<\?xml[^>]*?\sencoding\s*=\s*["']([\w.-]{1,40})["']/.exec(head)?.[1]?.toLowerCase() ?? 'utf-8';
    const known = ENCODINGS[said];
    // UTF-16 without a mark and without a zero in its first letter is not UTF-16.
    if (known === undefined || known === 'utf-16') throw new Refused('letters');
    encoding = known;
  }
  try {
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
  } catch {
    throw new Refused('letters');
  }
}
