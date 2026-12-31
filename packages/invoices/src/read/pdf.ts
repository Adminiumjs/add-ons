/**
 * The files attached to a PDF, and nothing else of it.
 *
 * ── WHAT IS READ, AND WHAT IS LEFT ALONE ───────────────────────────────────
 *
 * An e-invoice inside a PDF is a file attached to it. To find it one needs
 * the PDF's table of contents, its catalogue, and the list of attached files.
 * Pages, pictures, scripts, forms and links are never looked at.
 *
 * The table of contents is followed the way every program follows it: from
 * the end of the file, newest first. Looking through the bytes for something
 * that resembles an invoice would be shorter, and could find one that the
 * customer's accounting program does not: an older version, or one put there
 * to be found. Only where the table is broken is the file read through once
 * from front to back, as other readers do too, and `repaired` says so.
 *
 * Every pointer in here was written by somebody else. Each is held against the
 * file's length, each loop has a place where it has been before, and all of it
 * draws on one `Budget`.
 */
import { Budget, Refused } from './refused.ts';

export interface AttachedFile {
  readonly name: string;
  /** `null` where it is damaged, or packed in a way not read here. */
  readonly data: Uint8Array | null;
}

export interface AttachedFiles {
  readonly files: readonly AttachedFile[];
  /** The PDF's own table was broken and was made anew. */
  readonly repaired: boolean;
}

class Name {
  readonly name: string;
  constructor(name: string) {
    this.name = name;
  }
}
class Ref {
  readonly number: number;
  constructor(number: number) {
    this.number = number;
  }
}
class Stream {
  readonly dict: Dict;
  readonly from: number;
  readonly to: number;
  constructor(dict: Dict, from: number, to: number) {
    this.dict = dict;
    this.from = from;
    this.to = to;
  }
}
type Dict = Map<string, Value>;
type Value = null | boolean | number | string | Name | Ref | Stream | Dict | Value[];

const isDict = (value: Value | undefined): value is Dict => value instanceof Map;
const nameOf = (value: Value | undefined): string => (value instanceof Name ? value.name : '');
const whole = (value: Value | undefined): number | null => (typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null);

const NESTED_MOST = 40;
const OBJECTS_MOST = 1_000_000;
const FILES_MOST = 50;

const isSpace = (byte: number | undefined): boolean => byte === 32 || byte === 10 || byte === 13 || byte === 9 || byte === 12 || byte === 0;
const isDigit = (byte: number | undefined): boolean => byte !== undefined && byte >= 48 && byte <= 57;
/** `( ) < > [ ] { } / %` */
const isDelimiter = (byte: number): boolean => byte === 40 || byte === 41 || byte === 60 || byte === 62 || byte === 91 || byte === 93 || byte === 123 || byte === 125 || byte === 47 || byte === 37;
const hexOf = (byte: number | undefined): number => {
  if (byte === undefined) return -1;
  if (byte >= 48 && byte <= 57) return byte - 48;
  const lower = byte | 32;
  return lower >= 97 && lower <= 102 ? lower - 87 : -1;
};

/**
 * A place that says nothing a PDF can say. Caught where the table is read, which is then made anew.
 *
 * One is dear next to a step: a file of a million such places would be read for minutes at five steps each. So it is
 * paid for where it is made, with what was read in vain before it.
 */
class Damaged extends Error {
  constructor(budget: Budget, read = 0) {
    super();
    budget.spend(300 + read);
  }
}

/** Reads the PDF's words off some bytes, from a place on. */
class Words {
  readonly bytes: Uint8Array;
  private readonly budget: Budget;
  at: number;
  constructor(bytes: Uint8Array, at: number, budget: Budget) {
    this.bytes = bytes;
    this.budget = budget;
    this.at = at;
  }

  space(): void {
    const from = this.at;
    for (;;) {
      const byte = this.bytes[this.at];
      if (isSpace(byte)) this.at += 1;
      else if (byte === 37) {
        while (this.at < this.bytes.length && this.bytes[this.at] !== 10 && this.bytes[this.at] !== 13) this.at += 1;
      } else break;
    }
    this.budget.spend(1 + this.at - from);
  }

  /** Whether the next letters are these; past them if so. */
  is(word: string): boolean {
    for (let i = 0; i < word.length; i += 1) if (this.bytes[this.at + i] !== word.charCodeAt(i)) return false;
    this.at += word.length;
    return true;
  }

  digits(): number | null {
    this.space();
    let value = 0;
    const from = this.at;
    while (isDigit(this.bytes[this.at])) {
      if (this.at - from >= 12) throw new Damaged(this.budget);
      value = value * 10 + this.bytes[this.at]! - 48;
      this.at += 1;
    }
    return this.at === from ? null : value;
  }

  value(depth = 0): Value {
    if (depth > NESTED_MOST) throw new Refused('heavy');
    this.budget.spend(5);
    this.space();
    const { bytes } = this;
    const byte = bytes[this.at];
    if (byte === undefined) throw new Damaged(this.budget);
    if (byte === 47) return this.name();
    if (byte === 40) return this.text();
    if (byte === 91) {
      this.at += 1;
      const list: Value[] = [];
      for (;;) {
        this.space();
        if (bytes[this.at] === 93) break;
        list.push(this.value(depth + 1));
      }
      this.at += 1;
      return list;
    }
    if (byte === 60) {
      if (bytes[this.at + 1] !== 60) return this.hexText();
      this.at += 2;
      const dict: Dict = new Map();
      for (;;) {
        this.space();
        if (this.is('>>')) return dict;
        if (bytes[this.at] !== 47) throw new Damaged(this.budget);
        const key = this.name().name;
        const value = this.value(depth + 1);
        // Of a name given twice the later one counts, here as in most readers.
        dict.set(key, value);
      }
    }
    if (isDigit(byte) || byte === 43 || byte === 45 || byte === 46) return this.number();
    if (this.is('true')) return true;
    if (this.is('false')) return false;
    if (this.is('null')) return null;
    throw new Damaged(this.budget);
  }

  private name(): Name {
    this.at += 1;
    let name = '';
    for (;;) {
      const byte = this.bytes[this.at];
      if (byte === undefined || isSpace(byte) || isDelimiter(byte)) break;
      if (name.length > 300) throw new Damaged(this.budget, name.length);
      const high = byte === 35 ? hexOf(this.bytes[this.at + 1]) : -1;
      const low = high < 0 ? -1 : hexOf(this.bytes[this.at + 2]);
      name += String.fromCharCode(low < 0 ? byte : high * 16 + low);
      this.at += low < 0 ? 1 : 3;
    }
    this.budget.spend(name.length);
    return new Name(name);
  }

  /** A number; or, where two whole ones and an `R` follow each other, what they point to. */
  private number(): number | Ref {
    const from = this.at;
    while (this.at < this.bytes.length && !isSpace(this.bytes[this.at]) && !isDelimiter(this.bytes[this.at]!)) {
      if (this.at - from >= 40) throw new Damaged(this.budget);
      this.at += 1;
    }
    const text = String.fromCharCode(...this.bytes.subarray(from, this.at));
    const value = Number(text);
    if (!Number.isFinite(value)) throw new Damaged(this.budget);
    if (!/^\d{1,10}$/.test(text)) return value;
    const after = this.at;
    this.space();
    if (isDigit(this.bytes[this.at])) {
      let second = this.at;
      while (isDigit(this.bytes[second]) && second - this.at < 6) second += 1;
      const start = second;
      while (isSpace(this.bytes[second]) && second - start < 8) second += 1;
      const end = this.bytes[second + 1];
      if (second > start && this.bytes[second] === 82 && (end === undefined || isSpace(end) || isDelimiter(end))) {
        this.at = second + 1;
        return new Ref(value);
      }
    }
    this.at = after;
    return value;
  }

  private text(): string {
    const { bytes } = this;
    const out: number[] = [];
    const from = this.at;
    const put = (byte: number): void => {
      if (out.length < TEXT_MOST) out.push(byte);
    };
    let open = 1;
    this.at += 1;
    for (;;) {
      const byte = bytes[this.at];
      if (byte === undefined) throw new Damaged(this.budget, this.at - from);
      this.at += 1;
      if (byte === 40) open += 1;
      else if (byte === 41) {
        open -= 1;
        if (open === 0) break;
      } else if (byte === 92) {
        const next = bytes[this.at];
        this.at += 1;
        const known = next === undefined ? -1 : 'nrtbf'.indexOf(String.fromCharCode(next));
        if (known >= 0) put([10, 13, 9, 8, 12][known]!);
        else if (next !== undefined && next >= 48 && next <= 55) {
          let code = next - 48;
          for (let i = 0; i < 2 && bytes[this.at]! >= 48 && bytes[this.at]! <= 55; i += 1, this.at += 1) code = code * 8 + bytes[this.at]! - 48;
          put(code & 255);
        } else if (next === 13) {
          if (bytes[this.at] === 10) this.at += 1;
        } else if (next !== undefined && next !== 10) put(next);
        continue;
      }
      put(byte);
    }
    this.budget.spend(this.at - from);
    return said(out);
  }

  private hexText(): string {
    const from = this.at;
    this.at += 1;
    const out: number[] = [];
    let high = -1;
    for (;;) {
      const byte = this.bytes[this.at];
      if (byte === undefined) throw new Damaged(this.budget, this.at - from);
      this.at += 1;
      if (byte === 62) break;
      const digit = hexOf(byte);
      if (digit < 0) {
        if (isSpace(byte)) continue;
        throw new Damaged(this.budget, this.at - from);
      }
      if (high < 0) high = digit;
      else {
        if (out.length < TEXT_MOST) out.push(high * 16 + digit);
        high = -1;
      }
    }
    if (high >= 0) out.push(high * 16);
    this.budget.spend(this.at - from);
    return said(out);
  }
}

/** Of a text only its beginning is kept: the texts read here are names. */
const TEXT_MOST = 4096;

/** A PDF's text: UTF-16 or UTF-8 where it begins with their marks, else a letter a byte. */
function said(bytes: readonly number[]): string {
  const data = Uint8Array.from(bytes);
  if (data[0] === 0xfe && data[1] === 0xff) return new TextDecoder('utf-16be').decode(data);
  if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data);
  if (data[0] === 0xef && data[1] === 0xbb && data[2] === 0xbf) return new TextDecoder().decode(data);
  return new TextDecoder('windows-1252').decode(data);
}

const alike = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, at) => byte === b[at]);

function indexOf(all: Uint8Array, word: string, from: number, budget: Budget, to = all.length): number {
  const first = word.charCodeAt(0);
  // Only the part that is searched: `indexOf` itself knows no end, and would look through the rest of the file each time.
  const bytes = to === all.length ? all : all.subarray(0, to);
  let at = from;
  for (;;) {
    const next = bytes.indexOf(first, at);
    if (next < 0 || next + word.length > to) {
      // Native and quick, and still not free: a file could ask for it at every object.
      budget.spend(Math.max(0, to - at) >> 3);
      return -1;
    }
    budget.spend(1 + ((next - at) >> 3));
    let same = 1;
    while (same < word.length && bytes[next + same] === word.charCodeAt(same)) same += 1;
    if (same === word.length) return next;
    at = next + 1;
  }
}

/** Objects packed together in one stream. */
interface Bundle {
  readonly bytes: Uint8Array;
  readonly numbers: readonly number[];
  readonly starts: readonly number[];
}

/** Where an object is: at a place in the file, or the n-th inside another one. */
type Place = { readonly at: number } | { readonly within: number; readonly nth: number };

class Pdf {
  private readonly bytes: Uint8Array;
  private readonly budget: Budget;
  private places = new Map<number, Place | null>();
  private readonly known = new Map<number, Value>();
  private readonly packed = new Map<number, Bundle | null>();
  private trailer: Dict = new Map();
  repaired = false;

  constructor(bytes: Uint8Array, budget: Budget) {
    this.bytes = bytes;
    this.budget = budget;
  }

  open(): Dict {
    try {
      this.follow();
      const root = this.root();
      if (root !== null) return root;
    } catch (error) {
      if (!(error instanceof Damaged)) throw error;
    }
    return this.anew();
  }

  /** The table made anew; the same answer again where that has been done. */
  anew(): Dict {
    if (!this.repaired) this.rebuild();
    const root = this.root();
    if (root === null) throw new Refused('broken');
    return root;
  }

  private root(): Dict | null {
    if (this.trailer.has('Encrypt') && this.get(this.trailer.get('Encrypt')) !== null) throw new Refused('locked');
    const root = this.get(this.trailer.get('Root'));
    return isDict(root) && nameOf(this.get(root.get('Type'))) === 'Catalog' ? root : null;
  }

  // ── the table of contents ─────────────────────────────────────────────────

  private follow(): void {
    const { bytes, budget } = this;
    let start = -1;
    for (let at = Math.max(0, bytes.length - 2048); ; ) {
      const next = indexOf(bytes, 'startxref', at, budget);
      if (next < 0) break;
      start = next;
      at = next + 9;
    }
    if (start < 0) throw new Damaged(budget);
    const been = new Set<number>();
    const todo: number[] = [new Words(bytes, start + 9, budget).digits() ?? -1];
    while (todo.length > 0) {
      const at = todo.shift()!;
      if (been.has(at)) continue;
      been.add(at);
      if (at < 0 || at >= bytes.length || been.size > 2000) throw new Damaged(budget);
      const words = new Words(bytes, at, budget);
      words.space();
      const dict = words.is('xref') ? this.table(words) : this.tableStream(at);
      if (this.trailer.size === 0) this.trailer = dict;
      // The part for older programs, then what it adds for newer ones, then the version before.
      for (const more of ['XRefStm', 'Prev']) {
        const to = dict.get(more);
        if (to !== undefined) todo.push(whole(to) ?? -1);
      }
    }
  }

  /** The newest says where an object is; what an older table says of it no longer counts. */
  private put(number: number, place: Place | null): void {
    if (this.places.has(number)) return;
    if (this.places.size >= OBJECTS_MOST) throw new Refused('heavy');
    this.places.set(number, place);
  }

  private table(words: Words): Dict {
    for (;;) {
      const first = words.digits();
      if (first === null) break;
      const count = words.digits();
      if (count === null) throw new Damaged(this.budget);
      for (let i = 0; i < count; i += 1) {
        const at = words.digits();
        const generation = words.digits();
        words.space();
        const used = words.is('n');
        if (at === null || generation === null || (!used && !words.is('f'))) throw new Damaged(this.budget);
        this.put(first + i, used ? { at } : null);
      }
    }
    if (!words.is('trailer')) throw new Damaged(this.budget);
    const dict = words.value();
    if (!isDict(dict)) throw new Damaged(this.budget);
    return dict;
  }

  private tableStream(at: number): Dict {
    const stream = this.objectAt(at, null);
    if (!(stream instanceof Stream) || nameOf(stream.dict.get('Type')) !== 'XRef') throw new Damaged(this.budget);
    const { dict } = stream;
    const widths = dict.get('W');
    if (!Array.isArray(widths) || widths.length < 3) throw new Damaged(this.budget);
    const [kind, second, third] = widths.map((width) => whole(width) ?? 99) as [number, number, number];
    const size = kind + second + third;
    if (kind > 1 || second > 6 || third > 6 || size === 0) throw new Damaged(this.budget);
    const data = this.data(stream);
    if (data === null) throw new Damaged(this.budget);
    const index = dict.get('Index');
    const parts = Array.isArray(index) ? index : [0, dict.get('Size') ?? 0];
    let from = 0;
    const field = (width: number): number => {
      let value = 0;
      for (let i = 0; i < width; i += 1, from += 1) value = value * 256 + data[from]!;
      return value;
    };
    for (let part = 0; part + 1 < parts.length; part += 2) {
      const first = whole(parts[part]);
      const count = whole(parts[part + 1]);
      if (first === null || count === null) throw new Damaged(this.budget);
      for (let i = 0; i < count && from + size <= data.length; i += 1) {
        const type = kind === 0 ? 1 : field(kind);
        const a = field(second);
        const b = field(third);
        this.budget.spend(1);
        this.put(first + i, type === 1 ? { at: a } : type === 2 ? { within: a, nth: b } : null);
      }
    }
    return dict;
  }

  /** From front to back: of two objects with one number the later one counts. */
  private rebuild(): void {
    const { bytes, budget } = this;
    this.repaired = true;
    this.places = new Map();
    this.known.clear();
    this.packed.clear();
    let trailer: Dict | null = null;
    const bundles: number[] = [];
    let catalogue: number | null = null;
    for (let at = 0; ; ) {
      const next = indexOf(bytes, 'obj', at, budget);
      const end = indexOf(bytes, 'trailer', at, budget, next < 0 ? bytes.length : next);
      if (end >= 0) {
        try {
          const dict = new Words(bytes, end + 7, budget).value();
          if (isDict(dict) && dict.has('Root')) trailer = dict;
        } catch (error) {
          if (!(error instanceof Damaged)) throw error;
        }
      }
      if (next < 0) break;
      at = next + 3;
      const head = this.headBefore(next);
      if (head === null) continue;
      this.places.delete(head.number);
      this.put(head.number, { at: head.at });
      try {
        const value = this.objectAt(head.at, head.number);
        // Past what a stream holds: an object written in there is not one of this file's.
        if (value instanceof Stream) at = Math.max(at, value.to);
        const dict = value instanceof Stream ? value.dict : value;
        if (!isDict(dict)) continue;
        const type = nameOf(dict.get('Type'));
        if (type === 'ObjStm') bundles.push(head.number);
        if (type === 'XRef' && dict.has('Root')) trailer = dict;
        if (type === 'Catalog') catalogue = head.number;
      } catch (error) {
        if (!(error instanceof Damaged)) throw error;
      }
    }
    for (const bundle of bundles) {
      const held = this.bundle(bundle);
      held?.numbers.forEach((number, nth) => this.put(number, { within: bundle, nth }));
    }
    this.trailer = trailer ?? new Map(catalogue === null ? [] : [['Root', new Ref(catalogue)]]);
  }

  /** The two numbers before `obj`. */
  private headBefore(at: number): { readonly number: number; readonly at: number } | null {
    this.budget.spend(20);
    const from = Math.max(0, at - 24);
    const found = /(?:^|[^\d])(\d{1,10})\s{1,4}\d{1,5}\s{1,4}$/.exec(String.fromCharCode(...this.bytes.subarray(from, at)));
    if (found === null) return null;
    return { number: Number(found[1]), at: from + found.index + found[0].indexOf(found[1]!) };
  }

  // ── objects ───────────────────────────────────────────────────────────────

  /** What a value is: what it points to, where it points. */
  get(value: Value | undefined): Value {
    let now: Value = value ?? null;
    for (let step = 0; now instanceof Ref; step += 1) {
      if (step > 20) throw new Damaged(this.budget);
      this.budget.spend(1);
      now = this.object(now.number);
    }
    return now;
  }

  private object(number: number): Value {
    const known = this.known.get(number);
    if (known !== undefined) return known;
    const place = this.places.get(number);
    if (place === undefined || place === null) return null;
    this.known.set(number, null);
    let value: Value = null;
    if ('at' in place) value = this.objectAt(place.at, number);
    else {
      const bundle = this.bundle(place.within);
      const start = bundle?.starts[place.nth];
      if (bundle === null || start === undefined || bundle.numbers[place.nth] !== number) throw new Damaged(this.budget);
      value = new Words(bundle.bytes, start, this.budget).value();
    }
    this.known.set(number, value);
    return value;
  }

  private objectAt(at: number, number: number | null): Value {
    const words = new Words(this.bytes, at, this.budget);
    const said = words.digits();
    if (said === null || words.digits() === null || (number !== null && said !== number)) throw new Damaged(this.budget);
    words.space();
    if (!words.is('obj')) throw new Damaged(this.budget);
    const value = words.value();
    if (!isDict(value)) return value;
    words.space();
    if (!words.is('stream')) return value;
    if (this.bytes[words.at] === 13) words.at += 1;
    if (this.bytes[words.at] === 10) words.at += 1;
    const from = words.at;
    // The length it gives itself, if the end is where it says.
    const length = whole(this.lengthOf(value.get('Length')));
    if (length !== null && from + length <= this.bytes.length) {
      const after = new Words(this.bytes, from + length, this.budget);
      after.space();
      if (after.is('endstream')) return new Stream(value, from, from + length);
    }
    const end = indexOf(this.bytes, 'endstream', from, this.budget);
    if (end < 0) throw new Damaged(this.budget);
    return new Stream(value, from, end);
  }

  private lengthOf(value: Value | undefined): Value {
    if (!(value instanceof Ref)) return value ?? null;
    try {
      return this.get(value);
    } catch (error) {
      if (error instanceof Damaged) return null;
      throw error;
    }
  }

  private bundle(number: number): Bundle | null {
    const known = this.packed.get(number);
    if (known !== undefined) return known;
    // Remembered before it is read: one that cannot be read is not tried again for each object in it.
    this.packed.set(number, null);
    const place = this.places.get(number);
    // A bundle lies in the file itself, never in another bundle.
    if (place === undefined || place === null || !('at' in place)) return null;
    const stream = this.objectAt(place.at, number);
    if (!(stream instanceof Stream)) return null;
    const count = whole(this.lengthOf(stream.dict.get('N')));
    const first = whole(this.lengthOf(stream.dict.get('First')));
    const bytes = this.data(stream);
    if (bytes === null || count === null || first === null) return null;
    const words = new Words(bytes, 0, this.budget);
    const starts: number[] = [];
    const numbers: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const one = words.digits();
      const offset = words.digits();
      if (one === null || offset === null) break;
      numbers.push(one);
      starts.push(first + offset);
    }
    const held = { bytes, numbers, starts };
    this.packed.set(number, held);
    return held;
  }

  /** What a stream holds, unpacked; `null` where it is packed in a way not read here, or damaged. */
  data(stream: Stream): Uint8Array | null {
    const listed = (value: Value): Value[] => (Array.isArray(value) ? value : value === null ? [] : [value]);
    const filters = listed(this.get(stream.dict.get('Filter')));
    const settings = listed(this.get(stream.dict.get('DecodeParms')));
    if (filters.length > 4) return null;
    let bytes: Uint8Array | null = this.bytes.subarray(stream.from, stream.to);
    for (const [at, filter] of filters.entries()) {
      const name = nameOf(this.get(filter));
      if (name === 'FlateDecode' || name === 'Fl') {
        // A line end that belongs to `endstream` may still be behind it; the reader stops at the checksum.
        bytes = this.budget.unpack(bytes);
        if (bytes === null) return null;
        const parms = this.get(settings[at]);
        if (isDict(parms)) bytes = this.unpredicted(bytes, parms);
      } else if (name === 'ASCIIHexDecode' || name === 'AHx') bytes = fromHex(bytes, this.budget);
      else if (name === 'ASCII85Decode' || name === 'A85') bytes = from85(bytes, this.budget);
      else return null;
      if (bytes === null) return null;
    }
    return bytes;
  }

  /** The rows of a table as they were before each was written as its difference from the one above. */
  private unpredicted(bytes: Uint8Array, parms: Dict): Uint8Array | null {
    const given = (key: string, otherwise: number): number => whole(this.get(parms.get(key))) ?? otherwise;
    const predictor = given('Predictor', 1);
    if (predictor === 1) return bytes;
    if (predictor < 10) return null;
    const perPixel = Math.max(1, Math.ceil((given('Colors', 1) * given('BitsPerComponent', 8)) / 8));
    const row = Math.ceil((given('Colors', 1) * given('BitsPerComponent', 8) * given('Columns', 1)) / 8);
    if (row < 1 || row > 1_000_000 || perPixel > row) return null;
    const rows = Math.floor(bytes.length / (row + 1));
    this.budget.spend(rows);
    const out = new Uint8Array(rows * row);
    for (let line = 0; line < rows; line += 1) {
      const kind = bytes[line * (row + 1)]!;
      const from = line * (row + 1) + 1;
      const to = line * row;
      for (let i = 0; i < row; i += 1) {
        const left = i >= perPixel ? out[to + i - perPixel]! : 0;
        const up = line > 0 ? out[to + i - row]! : 0;
        const corner = line > 0 && i >= perPixel ? out[to + i - row - perPixel]! : 0;
        let add = 0;
        if (kind === 1) add = left;
        else if (kind === 2) add = up;
        else if (kind === 3) add = (left + up) >> 1;
        else if (kind === 4) {
          const guess = left + up - corner;
          const [a, b, c] = [Math.abs(guess - left), Math.abs(guess - up), Math.abs(guess - corner)];
          add = a <= b && a <= c ? left : b <= c ? up : corner;
        } else if (kind !== 0) return null;
        out[to + i] = (bytes[from + i]! + add) & 255;
      }
    }
    return out;
  }

  // ── attached files ────────────────────────────────────────────────────────

  attached(root: Dict): AttachedFile[] {
    const specs: Value[] = [];
    // Both lists name the same files in a file written well: each is taken once.
    const been = new Set<Value>();
    const add = (value: Value | undefined): void => {
      const spec = this.get(value);
      if (!isDict(spec) || been.has(spec)) return;
      been.add(spec);
      if (specs.length >= FILES_MOST) throw new Refused('heavy');
      specs.push(spec);
    };
    const listed = this.get(root.get('AF'));
    if (Array.isArray(listed)) listed.forEach(add);
    const names = this.get(root.get('Names'));
    const todo: { readonly node: Value; readonly depth: number }[] = isDict(names) ? [{ node: this.get(names.get('EmbeddedFiles')), depth: 0 }] : [];
    const nodes = new Set<Value>();
    while (todo.length > 0) {
      const { node, depth } = todo.pop()!;
      this.budget.spend(1);
      if (!isDict(node) || nodes.has(node)) continue;
      if (depth > NESTED_MOST) throw new Refused('heavy');
      nodes.add(node);
      const pairs = this.get(node.get('Names'));
      // One list may hang on any number of branches, and is gone through at each.
      if (Array.isArray(pairs)) {
        this.budget.spend(pairs.length);
        for (let at = 1; at < pairs.length; at += 2) add(pairs[at]);
      }
      const kids = this.get(node.get('Kids'));
      if (Array.isArray(kids)) {
        this.budget.spend(kids.length * 5);
        for (const kid of kids) todo.push({ node: this.get(kid), depth: depth + 1 });
      }
    }

    const files: AttachedFile[] = [];
    const taken = new Set<number>();
    for (const spec of specs as Dict[]) {
      const inside = this.get(spec.get('EF'));
      if (!isDict(inside)) continue;
      const names = [spec.get('UF'), spec.get('F')].map((value) => this.get(value)).filter((name) => typeof name === 'string');
      const name = names.find((one) => /\.xml$/i.test(one)) ?? names[0] ?? '';
      // The same file is named twice, for newer programs and for older ones. Where the two are not the same file, each
      // program shows another one, so both are handed on.
      let same: Uint8Array | null = null;
      for (const key of ['UF', 'F']) {
        const stream = this.get(inside.get(key));
        if (!(stream instanceof Stream) || taken.has(stream.from)) continue;
        if (files.length >= FILES_MOST) throw new Refused('heavy');
        taken.add(stream.from);
        const data = this.data(stream);
        // Some programs write the file out twice, once for each of the two.
        if (same !== null && data !== null) {
          this.budget.spend(data.length >> 3);
          if (alike(same, data)) continue;
        }
        same = data;
        files.push({ name, data });
      }
    }
    return files;
  }
}

export function filesInPdf(file: Uint8Array, budget: Budget): AttachedFiles {
  // Some programs put a few letters before the PDF's first; its table counts from there.
  const start = indexOf(file.subarray(0, 1024), '%PDF-', 0, budget);
  if (start < 0) throw new Refused('kind');
  const pdf = new Pdf(file.subarray(start), budget);
  try {
    return { files: pdf.attached(pdf.open()), repaired: pdf.repaired };
  } catch (error) {
    if (!(error instanceof Damaged)) throw error;
  }
  try {
    return { files: pdf.attached(pdf.anew()), repaired: true };
  } catch (error) {
    throw error instanceof Damaged ? new Refused('broken') : error;
  }
}

function fromHex(bytes: Uint8Array, budget: Budget): Uint8Array | null {
  const out = new Uint8Array((bytes.length + 1) >> 1);
  budget.unpacked(out.length);
  let digits = 0;
  for (const byte of bytes) {
    if (byte === 62) break;
    if (isSpace(byte)) continue;
    const digit = hexOf(byte);
    if (digit < 0) return null;
    out[digits >> 1]! |= digits % 2 === 0 ? digit << 4 : digit;
    digits += 1;
  }
  return out.subarray(0, (digits + 1) >> 1);
}

function from85(bytes: Uint8Array, budget: Budget): Uint8Array | null {
  let zeros = 0;
  for (const byte of bytes) if (byte === 122) zeros += 1;
  const out = new Uint8Array(zeros * 4 + bytes.length);
  budget.unpacked(out.length);
  let to = 0;
  let value = 0;
  let count = 0;
  const write = (many: number): void => {
    for (let i = 0; i < many; i += 1, to += 1) out[to] = Math.floor(value / 256 ** (3 - i)) & 255;
    value = 0;
    count = 0;
  };
  for (const byte of bytes) {
    if (byte === 126) break;
    if (isSpace(byte)) continue;
    if (byte === 122 && count === 0) to += 4;
    else if (byte < 33 || byte > 117) return null;
    else {
      value = value * 85 + byte - 33;
      count += 1;
      if (count === 5) write(4);
    }
  }
  if (count === 1) return null;
  if (count > 1) {
    const many = count - 1;
    for (; count < 5; count += 1) value = value * 85 + 84;
    write(many);
  }
  return out.subarray(0, to);
}
