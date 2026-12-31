/**
 * An e-invoice as it was read, whichever of the two languages it was written
 * in: what the European standard names, in words and figures as they stood in
 * the file.
 *
 * ── AS IT STOOD, AND NOTHING LEFT OUT ──────────────────────────────────────
 *
 * Nothing here is worked out, put right or filled in. A figure that is none, a
 * day that does not exist, an element given twice: each is kept as a `Doubt`,
 * and the page says it. What the file holds beyond the fields below stands in
 * `rest`, by its name in the file. Both matter for the same reason: the data
 * is the invoice, and whoever reads it here has to see what the accounting
 * program will see.
 */
import type { XmlElement } from './xml.ts';

export interface ReadParty {
  readonly name: string;
  /** The name it trades under, or the registered one, where that is a second name. */
  readonly otherName: string;
  readonly ids: readonly string[];
  readonly legalId: string;
  readonly legalForm: string;
  readonly vatId: string;
  readonly taxNumber: string;
  readonly contact: string;
  readonly phone: string;
  readonly email: string;
  /** Where e-invoices reach it. */
  readonly endpoint: string;
  readonly street: readonly string[];
  readonly postcode: string;
  readonly city: string;
  readonly region: string;
  readonly country: string;
}

export interface ReadChange {
  /** Something added; otherwise something taken off. */
  readonly added: boolean;
  readonly amount: string;
  readonly percent: string;
  readonly of: string;
  readonly reason: string;
  readonly code: string;
  readonly category: string;
  readonly rate: string;
}

export interface ReadLine {
  readonly id: string;
  readonly name: string;
  readonly about: string;
  readonly notes: readonly string[];
  /** Numbers and traits of the item, each with what it is. */
  readonly traits: readonly { readonly what: Trait | string; readonly value: string }[];
  readonly from: string;
  readonly to: string;
  readonly quantity: string;
  readonly unit: string;
  readonly price: string;
  /** How many units the price is for; `''` for one. */
  readonly per: string;
  /** What unit that is, where the file says; it need not be the quantity's. */
  readonly perUnit: string;
  /** The price before something was taken off it or put on it, and what that was; the price is what counts. */
  readonly fullPrice: string;
  readonly priceOff: string;
  /** What changed the price was put on it, not taken off. */
  readonly priceUp: boolean;
  readonly changes: readonly ReadChange[];
  readonly amount: string;
  readonly category: string;
  readonly rate: string;
  /** Not part of the sum: a heading over other lines, or a remark. */
  readonly apart: boolean;
}

export type Trait = 'seller-id' | 'buyer-id' | 'standard-id' | 'origin' | 'class' | 'order-line' | 'object' | 'account';

export interface ReadTax {
  readonly category: string;
  readonly rate: string;
  readonly net: string;
  readonly tax: string;
  readonly reason: string;
  readonly code: string;
}

export interface ReadPayment {
  /** The standard's code of the way to pay. */
  readonly code: string;
  readonly words: string;
  readonly iban: string;
  readonly holder: string;
  readonly bic: string;
  readonly card: string;
  readonly mandate: string;
  /** The customer's account it is taken from. */
  readonly debited: string;
}

export interface ReadPaper {
  readonly id: string;
  readonly about: string;
  readonly name: string;
  readonly type: string;
  /** As it stands in the file, base64; `''` where there is only an address. */
  readonly data: string;
  readonly address: string;
}

/** Everything that is one value with a name. */
export type Fact = 'buyer-reference' | 'order' | 'sales-order' | 'contract' | 'project' | 'tender' | 'object' | 'despatch' | 'receipt' | 'account' | 'process' | 'tax-point' | 'tax-point-code' | 'creditor' | 'title';

export interface Doubt {
  readonly what:
    /** A figure that is none. */
    | 'figure'
    /** A day that is none. */
    | 'day'
    /** An element of which there is one, given again. */
    | 'twice'
    /** Marks that turn text around, or letters nobody sees in a number. */
    | 'hidden'
    /** A text longer than is shown. */
    | 'long';
  /** The element's name in the file. */
  readonly where: string;
  readonly value: string;
}

/** Something the file holds for which there is no field. */
export interface ReadRest {
  /** The names of the elements it stands in. */
  readonly where: string;
  readonly value: string;
  /** Only the beginning of it. */
  readonly cut: boolean;
}

export interface ReadInvoice {
  readonly language: 'cii' | 'ubl';
  /** What the file says it follows. */
  readonly guideline: string;
  readonly type: string;
  readonly number: string;
  readonly issued: string;
  readonly due: string;
  readonly from: string;
  readonly to: string;
  readonly delivered: string;
  readonly currency: string;
  readonly facts: readonly { readonly what: Fact; readonly value: string }[];
  readonly notes: readonly { readonly code: string; readonly text: string }[];
  readonly before: readonly { readonly number: string; readonly issued: string }[];
  readonly seller: ReadParty;
  readonly buyer: ReadParty;
  readonly payee: ReadParty | null;
  readonly agent: ReadParty | null;
  readonly shipTo: ReadParty | null;
  readonly payments: readonly ReadPayment[];
  /** What to write on the transfer. */
  readonly reference: string;
  readonly terms: readonly string[];
  readonly lines: readonly ReadLine[];
  readonly changes: readonly ReadChange[];
  readonly taxes: readonly ReadTax[];
  readonly totals: {
    readonly lines: string;
    readonly less: string;
    readonly more: string;
    readonly net: string;
    readonly tax: string;
    readonly gross: string;
    readonly paid: string;
    readonly rounding: string;
    readonly due: string;
  };
  /** What is collected here for somebody else, a fee or a deposit: it is in no sum but the amount to pay (profile EXTENDED). */
  readonly collected: readonly { readonly reason: string; readonly amount: string }[];
  /** The tax once more in the currency of the seller's tax office. */
  readonly taxElsewhere: { readonly currency: string; readonly amount: string } | null;
  readonly papers: readonly ReadPaper[];
  /** The currencies written beside amounts. */
  readonly currencies: readonly string[];
  readonly doubts: readonly Doubt[];
  readonly rest: readonly ReadRest[];
}

const LONG = 10_000;
const DOUBTS_MOST = 200;
/** So many of the values without a field are kept, and so much of each. */
export const REST_MOST = 500;
const REST_LONG = 300;

/** Marks that turn the text after them around. */
const TURNING = /[\u202a-\u202e\u2066-\u2069]/;
/** What nobody sees and no sentence needs; the two joiners of some scripts are not among them. */
const UNSEEN = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\u007f-\u009f]|[\u{e0000}-\u{e0fff}]/gu;
const JOINERS = /[\u200c\u200d]/g;

/** Takes values off a file, and remembers what was odd about them. */
export class Taker {
  readonly doubts: Doubt[] = [];
  readonly currencies = new Set<string>();
  private readonly family: string;
  /** `family` is what the addresses of this language's elements begin with. */
  constructor(family: string) {
    this.family = family;
  }

  doubt(what: Doubt['what'], where: string, value = ''): void {
    if (this.doubts.length < DOUBTS_MOST && !this.doubts.some((one) => one.what === what && one.where === where && one.value === value)) this.doubts.push({ what, where, value: value.length > 80 ? `${value.slice(0, 80)} …` : value });
  }

  all(from: XmlElement | null, name: string): XmlElement[] {
    return from === null ? [] : from.inside.filter((one) => one.name === name && one.space.startsWith(this.family));
  }

  /** The one element of this name; the first where there are more, and that is said. */
  one(from: XmlElement | null, ...path: readonly string[]): XmlElement | null {
    let at = from;
    for (const name of path) {
      const found = this.all(at, name);
      if (found.length > 1) this.doubt('twice', name, found[1]!.text.replace(UNSEEN, '').replace(JOINERS, '').replace(/\s+/g, ' ').trim());
      at = found[0] ?? null;
    }
    return at;
  }

  /** Its text, for reading. */
  text(from: XmlElement | null, ...path: readonly string[]): string {
    const one = this.one(from, ...path);
    if (one === null) return '';
    one.read = true;
    return this.clean(one.text, one.name, false);
  }

  texts(from: XmlElement | null, name: string, ...path: readonly string[]): string[] {
    return this.all(from, name).map((one) => this.text(one, ...path)).filter((text) => text !== '');
  }

  /** A number, a code, an account: on one line, and any letter nobody sees in it is said. */
  id(from: XmlElement | null, ...path: readonly string[]): string {
    const one = this.one(from, ...path);
    if (one === null) return '';
    one.read = true;
    return this.clean(one.text, one.name, true).replace(/\s+/g, ' ');
  }

  attribute(one: XmlElement | null, name: string): string {
    return one === null ? '' : this.clean(one.attributes.get(name) ?? '', name, true).trim();
  }

  private clean(raw: string, where: string, strict: boolean): string {
    let text = raw.replace(UNSEEN, '');
    if (strict) text = text.replace(JOINERS, '');
    if (text !== raw && (strict || TURNING.test(raw))) this.doubt('hidden', where, text);
    if (text.length <= LONG) return text.trim();
    this.doubt('long', where);
    return `${text.slice(0, LONG)} …`;
  }

  /** A figure as decimal text; `''` for none, and for what is not one. */
  figure(from: XmlElement | null, ...path: readonly string[]): string {
    const one = this.one(from, ...path);
    if (one === null) return '';
    const currency = this.attribute(one, 'currencyID');
    if (currency !== '') this.currencies.add(currency);
    const text = this.id(one);
    if (text === '') return '';
    if (/^[+-]?(?:\d{1,20}(?:\.\d{0,12})?|\.\d{1,12})$/.test(text)) return text.replace(/^\+/, '');
    this.doubt('figure', one.name, text);
    return '';
  }

  /** An amount that stands in another currency by right: that currency is no surprise there, and still is one anywhere else. */
  figureElsewhere(one: XmlElement | null, currency: string): string {
    const known = this.currencies.has(currency);
    const figure = this.figure(one);
    if (!known) this.currencies.delete(currency);
    return figure;
  }

  /** Whether something is put on (`true`) or taken off, as it says itself. */
  put(from: XmlElement | null, ...path: readonly string[]): boolean {
    return /^(?:true|1)$/i.test(this.id(from, ...path));
  }

  /** A day as `YYYY-MM-DD`; as it stands where it is none. */
  day(from: XmlElement | null, ...path: readonly string[]): string {
    const one = this.one(from, ...path);
    if (one === null) return '';
    const text = this.id(one);
    if (text === '') return '';
    const compact = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
    const day = compact === null ? text.replace(/(?:Z|[+-]\d{2}:\d{2})$/, '') : `${compact[1]!}-${compact[2]!}-${compact[3]!}`;
    if (isDay(day)) return day;
    this.doubt('day', one.name, text);
    return text;
  }

  /** What nobody took: the ends of the tree that hold something, by their names. */
  rest(root: XmlElement): ReadRest[] {
    const out: ReadRest[] = [];
    const todo: { readonly one: XmlElement; readonly above: string }[] = [{ one: root, above: '' }];
    while (todo.length > 0 && out.length < REST_MOST) {
      const { one, above } = todo.pop()!;
      const where = above === '' ? one.name : `${above} › ${one.name}`;
      if (one.text !== '' && !one.read) {
        const value = one.text.replace(UNSEEN, '');
        out.push({ where: where.split(' › ').slice(-3).join(' › '), value: value.slice(0, REST_LONG), cut: value.length > REST_LONG });
      }
      for (let at = one.inside.length - 1; at >= 0; at -= 1) todo.push({ one: one.inside[at]!, above: where });
    }
    return out;
  }
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const at = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(at.getTime()) && at.toISOString().slice(0, 10) === value;
}

/** For `filter`: of those that come to the same words, the first. The words are kept in a set, for a file may bring a hundred thousand. */
export function first<T>(words: (one: T) => string): (one: T) => boolean {
  const been = new Set<string>();
  return (one) => {
    const said = words(one);
    if (been.has(said)) return false;
    been.add(said);
    return true;
  };
}

/** The values that say something, with what they are. */
export function said<T extends string>(all: readonly (readonly [T, string])[]): { readonly what: T; readonly value: string }[] {
  return all.filter(([, value]) => value !== '').map(([what, value]) => ({ what, value }));
}
