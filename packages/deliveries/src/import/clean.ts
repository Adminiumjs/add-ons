/** ONE CELL AT A TIME: what a stranger's list writes, as a stop holds it. What cannot be read is said, never guessed away. */
import { onceWritten } from './letters.ts';

/** A cell's letters: one kind of space, no signs that cannot be seen, digits as 0 to 9. */
export function tidy(text: string): string {
  return onceWritten(text)
    .normalize('NFC')
    .replace(/[\u0660-\u0669]/g, (one) => String(one.charCodeAt(0) - 0x660))
    .replace(/[\u06f0-\u06f9]/g, (one) => String(one.charCodeAt(0) - 0x6f0))
    .replace(/[\uff10-\uff19]/g, (one) => String(one.charCodeAt(0) - 0xff10))
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, (one) => (one === '\r' ? '\n' : ''))
    .replace(/[\p{Zs}\t]+/gu, ' ')
    .replace(/ ?\n[\n ]*/g, '\n')
    .trim()
    .replace(/^'(?=[\d+=@-])/, '')
    .replace(/^(?:-+|\/|n\/a|#n\/a|null|none|undefined)$/i, '');
}
export const oneLine = (text: string): string => text.replace(/\n/g, ', ').replace(/,\s*,/g, ',');
export const isBroken = (text: string): boolean => text.includes('\ufffd');

/* ── days ────────────────────────────────────────────────────────────── */

export type DayOrder = 'dmy' | 'mdy';
const LANGUAGES = ['en', 'de', 'fr', 'da', 'cs', 'es', 'nl', 'it', 'pl', 'ar', 'zh'];
let months: Map<string, number> | undefined;
/** Every month's names, short and long, as the languages lists come in write them. */
function monthNamed(word: string): number | null {
  if (months === undefined) {
    months = new Map();
    for (const language of LANGUAGES)
      for (const form of ['long', 'short'] as const)
        for (let month = 1; month <= 12; month += 1)
          for (const parts of [{ month: form }, { month: form, day: 'numeric' }] as const) {
            const name = new Intl.DateTimeFormat(language, { ...parts, timeZone: 'UTC' }).formatToParts(Date.UTC(2026, month - 1, 15)).find((one) => one.type === 'month')?.value;
            if (name !== undefined && /\p{L}/u.test(name)) months.set(plainWord(name), month);
          }
    for (const [word, month] of [['maerz', 3], ['mrz', 3], ['sept', 9], ['okt', 10], ['dez', 12]] as const) months.set(word, month);
  }
  return months.get(plainWord(word)) ?? null;
}
const plainWord = (word: string): string => word.toLowerCase().normalize('NFD').replace(/[\p{M}.]/gu, '');

const two = (value: number): string => String(value).padStart(2, '0');
function dayFrom(y: number, m: number, d: number): string | null {
  const year = y < 100 ? 2000 + y : y;
  const at = new Date(Date.UTC(year, m - 1, d));
  return m >= 1 && m <= 12 && at.getUTCMonth() === m - 1 && at.getUTCDate() === d && year > 1990 && year < 2200 ? `${String(year)}-${two(m)}-${two(d)}` : null;
}

const NUMBERS = /^(\d{1,2})[./ -]+(\d{1,2})[./ -]*(\d{4}|\d{2})?$/;
/** A day alone: without its weekday in front and its time behind, which is given back. */
function split(text: string): { day: string; time: string } {
  const bare = text.replace(/^\p{L}{2,12}\.?,? +(?=\d)/u, '');
  const found = /^(.*?\d)(?:T|,? +(?:um |at |à )?)(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?: ?[ap]\.?m\.?)?(?: ?(?:Uhr|h))?)$/i.exec(bare);
  // "12.03 2027" is a day; "12.03.2027 14:00" is a day and a time.
  if (found !== null && /\d{4}|\d[./-]\d{1,2}[./-]/.test(found[1]!)) return { day: found[1]!, time: found[2]! };
  return { day: bare, time: '' };
}

/** What a column says about its order: a first number over twelve is a day, a second one over twelve makes the first the month. Null where nothing decides. */
export function orderOf(cells: readonly string[]): DayOrder | null {
  let day = 0;
  let month = 0;
  for (const cell of cells) {
    const found = NUMBERS.exec(split(cell).day);
    if (found === null) continue;
    if (Number(found[1]) > 12 && Number(found[2]) <= 12) day += 1;
    if (Number(found[2]) > 12 && Number(found[1]) <= 12) month += 1;
  }
  return day > month ? 'dmy' : month > day ? 'mdy' : null;
}
/** Whether the order matters at all: 12.03. reads two ways, 14.03. does not, and dots are only written day first. */
export const isEither = (cells: readonly string[]): boolean =>
  cells.some((cell) => {
    const found = NUMBERS.exec(split(cell).day);
    return found !== null && !cell.includes('.') && Number(found[1]) <= 12 && Number(found[2]) <= 12 && found[1] !== found[2];
  });

export interface DayRead {
  day: string | null;
  /** A time that stood behind the day. */
  time: string;
}
/** `today` finds the year of a day that came without one: the next such day. */
export function dayOf(text: string, order: DayOrder, today: string): DayRead {
  const { day: bare, time } = split(text);
  const year = Number(today.slice(0, 4));
  const near = (m: number, d: number): string | null => {
    const now = dayFrom(year, m, d);
    // A list written yesterday is no list for next year.
    return now === null || now >= new Date(Date.parse(today) - 60 * 86_400_000).toISOString().slice(0, 10) ? now : dayFrom(year + 1, m, d);
  };
  const iso = /^(\d{4})[-/. ](\d{1,2})[-/. ](\d{1,2})\.?$/.exec(bare) ?? /^(\d{4})年 ?(\d{1,2})月 ?(\d{1,2})日?$/.exec(bare) ?? /^(20\d{2})(\d{2})(\d{2})$/.exec(bare);
  if (iso !== null) return { day: dayFrom(Number(iso[1]), Number(iso[2]), Number(iso[3])), time };
  const short = /^(\d{1,2})月 ?(\d{1,2})日?$/.exec(bare);
  if (short !== null) return { day: near(Number(short[1]), Number(short[2])), time };
  const numbers = NUMBERS.exec(bare);
  if (numbers !== null) {
    const [a, b] = [Number(numbers[1]), Number(numbers[2])];
    const first = (order === 'mdy' && !bare.includes('.')) || (b > 12 && a <= 12);
    const [d, m] = first && !(a > 12) ? [b, a] : [a, b];
    return { day: numbers[3] === undefined ? near(m, d) : dayFrom(Number(numbers[3]), m, d), time };
  }
  const worded = /^(\d{1,2})(?:\.|st|nd|rd|th|er)?(?: de)? ?-?(\p{L}[\p{L}\p{M}]*)\.?,?(?: de)?[ -]*(\d{4}|\d{2})?$/u.exec(bare) ?? null;
  const monthFirst = /^(\p{L}[\p{L}\p{M}]*)\.? +(\d{1,2})(?:st|nd|rd|th)?,?(?: +(\d{4}))?$/u.exec(text) ?? null;
  const [d, word, y] = worded !== null ? [worded[1], worded[2], worded[3]] : monthFirst !== null ? [monthFirst[2], monthFirst[1], monthFirst[3]] : [undefined, undefined, undefined];
  const month = word === undefined ? null : monthNamed(word);
  if (d === undefined || month === null) return { day: null, time: '' };
  return { day: y === undefined ? near(month, Number(d)) : dayFrom(Number(y), month, Number(d)), time };
}

/* ── times ───────────────────────────────────────────────────────────── */

export interface Span {
  from: string | null;
  to: string | null;
}
const CLOCK = String.raw`(\d{1,2})(?:[:.h](\d{2}))?(?:[:.]\d{2})? ?([ap])?\.?(?:m\.?)?`;
const BETWEEN = new RegExp(`^${CLOCK} ?(?:uhr|h|hrs|hours|heures|kl)? ?(?:-|–|—|~|bis|to|till|until|til|do|a|à|至|到|إلى|and|und|et|og) ?${CLOCK} ?(?:uhr|h|hrs|hours|heures|点)?$`, 'i');
const AFTER = new RegExp(`^(?:ab|from|after|von|dès|des|à partir de|fra|od|efter|nach|not before|frühestens|>=?) ?${CLOCK} ?(?:uhr|h|heures)?$`, 'i');
const BEFORE = new RegExp(`^(?:bis|before|until|till|by|vor|avant|jusqu'à|jusqu’à|til|inden|do|před|not after|spätestens|<=?) ?${CLOCK} ?(?:uhr|h|heures)?$`, 'i');
const ALONE = new RegExp(`^(?:um |at |à |kl\\.? )?${CLOCK} ?(?:uhr|h|heures|点)?$`, 'i');
function clock(hour: string | undefined, minute: string | undefined, half: string | undefined): string | null {
  let h = Number(hour);
  if (half !== undefined) h = (h % 12) + (/p/i.test(half) ? 12 : 0);
  const m = Number(minute ?? 0);
  return h <= 24 && m < 60 && !(h === 24 && m > 0) ? `${two(h === 24 ? 23 : h)}:${two(h === 24 ? 59 : m)}` : null;
}
/** "14–16 Uhr", "2pm to 4pm", "ab 14:00", "until 4 pm", "14:00". Null where it is none of these. */
export function spanOf(text: string): Span | null {
  const bare = text.replace(/^(?:zwischen|between|entre|mellem|mezi|von|from|de|fra|od|kl\.?) +(?=\d.*\D.*\d)/i, '').trim();
  const both = BETWEEN.exec(bare);
  if (both !== null) {
    // "2-4 pm": the half of the day is said once, for both.
    const half = both[3] ?? (both[6] !== undefined && Number(both[1]) <= Number(both[4]) && Number(both[4]) !== 12 ? both[6] : undefined);
    const from = clock(both[1], both[2], half);
    const to = clock(both[4], both[5], both[6]);
    return from === null || to === null || to <= from ? null : { from, to };
  }
  for (const [pattern, side] of [
    [AFTER, 'from'],
    [BEFORE, 'to'],
    [ALONE, 'from'],
  ] as const) {
    const found = pattern.exec(bare);
    const at = found === null ? null : clock(found[1], found[2], found[3]);
    if (at !== null) return side === 'from' ? { from: at, to: null } : { from: null, to: at };
  }
  return null;
}
/** A window from what was said: a side that is missing follows by the shop's own length. */
export function windowOf(said: Span, minutes: number): { from: string; to: string } | null {
  const at = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const back = (value: number): string => `${two(Math.floor(value / 60))}:${two(value % 60)}`;
  const from = said.from ?? (said.to === null ? null : back(Math.max(0, at(said.to) - minutes)));
  const to = said.to ?? (said.from === null ? null : back(Math.min(23 * 60 + 59, at(said.from) + minutes)));
  return from === null || to === null || to <= from ? null : { from, to };
}

/* ── numbers ─────────────────────────────────────────────────────────── */

const SIGNS: Readonly<Record<string, string>> = { '€': 'EUR', $: 'USD', '£': 'GBP', '¥': 'JPY', '₹': 'INR', '₺': 'TRY', '₴': 'UAH', '₽': 'RUB', 'Kč': 'CZK', 'zł': 'PLN', '元': 'CNY' };
export type Decimal = ',' | '.';
/** Which sign parts the cents, by a column that has any. */
export function decimalOf(cells: readonly string[]): Decimal | null {
  let comma = 0;
  let point = 0;
  for (const cell of cells) {
    const found = /([.,])(\d{1,2})(?!\d)[^\d]*$/.exec(cell);
    if (found !== null) found[1] === ',' ? (comma += 1) : (point += 1);
    const both = /[.,].*([.,])/.exec(cell.replace(/[^\d.,]/g, ''));
    if (both !== null && found === null) both[1] === ',' ? (point += 1) : (comma += 1);
  }
  return comma > point ? ',' : point > comma ? '.' : null;
}
export interface Amount {
  value: string;
  currency: string | null;
  /** 1.234 may be over a thousand or a little over one. */
  unsure: boolean;
}
export function amountOf(text: string, decimal: Decimal | null): Amount | null {
  const code = /\b([A-Z]{3})\b/.exec(text.toUpperCase())?.[1] ?? Object.entries(SIGNS).find(([sign]) => text.toLowerCase().includes(sign.toLowerCase()))?.[1] ?? null;
  let bare = text.replace(/\p{L}+\.?/gu, '').replace(/[\s'’€$£¥₹₺₴₽元]/g, '').replace(/[,.][-–—]+$/, '');
  if (!/^[+-]?[\d.,]*\d[\d.,]*-?$/.test(bare)) return null;
  const minus = bare.startsWith('-') || bare.endsWith('-');
  bare = bare.replace(/[+-]/g, '');
  const last = Math.max(bare.lastIndexOf(','), bare.lastIndexOf('.'));
  const signs = bare.replace(/\d/g, '');
  let cents = last;
  let unsure = false;
  if (last >= 0) {
    const behind = bare.length - last - 1;
    if (new Set(signs).size === 1) {
      // One kind of sign: several times it can only part thousands, once with three digits behind it is either.
      if (signs.length > 1) cents = -1;
      else if (behind === 3 && bare.length > 4 - 1 && last > 0 && last <= 3 && bare[0] !== '0') {
        if (decimal === null) unsure = true;
        cents = decimal === bare[last] ? last : -1;
      }
    }
  }
  const front = cents < 0 ? bare : bare.slice(0, cents);
  if (/[.,]/.test(front) && !/^\d{1,3}(?:[.,]\d{3})+$|^\d{1,3}(?:[.,]\d{2})*[.,]\d{3}$/.test(front)) return null;
  const whole = front.replace(/[.,]/g, '') || '0';
  const rest = cents < 0 ? '' : bare.slice(cents + 1);
  const value = `${whole.replace(/^0+(?=\d)/, '')}${rest === '' ? '' : `.${rest}`}`;
  return { value: minus && Number(value) !== 0 ? `-${value}` : value, currency: code, unsure };
}

export interface Thing {
  name: string;
  quantity: string;
  unit: string;
}
/** A cell with one thing or several: "2 x Bread; 1 Box", one below the other or behind each other. */
export function thingsOf(text: string): Thing[] {
  const parts = text.split(/\n|;| \| |,(?= ?\d+ ?[x×*])/).map((one) => one.trim()).filter((one) => one !== '');
  return parts.map((one) => {
    const front = /^(\d+(?:[.,]\d+)?) ?(?:[x×*] ?|(?=\p{L}))(.+)$/iu.exec(one);
    const behind = /^(.+?) ?(?:[x×*] ?|\()(\d+(?:[.,]\d+)?)\)?$/iu.exec(one);
    const [quantity, name] = front !== null ? [front[1]!, front[2]!] : behind !== null ? [behind[2]!, behind[1]!] : ['1', one];
    return { name: name.trim(), quantity: quantity.replace(',', '.'), unit: '' };
  });
}

/* ── people ──────────────────────────────────────────────────────────── */

export const mailOf = (text: string): string | null => {
  const one = /(?:^|[\s<:;,(])([^\s@,;<>"():]+@[^\s@,;<>"()]+\.[^\s@,;<>"().]{2,})(?=$|[\s>;,)])/.exec(text)?.[1];
  return one !== undefined && one.length <= 254 ? one : null;
};
export interface Phone {
  value: string;
  mark: 'phoneLost' | 'phoneOdd' | 'phoneZero' | null;
}
export function phoneOf(text: string, country: string): Phone {
  const bare = text.replace(/^(?:tel|telefon|phone|mobil|mobile|handy|t|m)\.?:? +/i, '');
  // A spreadsheet that took it for a number and rounded it: the end is lost.
  if (/^\d[.,]\d+E\+?\d+$/i.test(bare)) return { value: '', mark: 'phoneLost' };
  const digits = bare.replace(/\D/g, '');
  if (digits.length < 5) return { value: '', mark: 'phoneOdd' };
  if (country === 'DE' && /^1[5-7]\d{8,9}$/.test(bare)) return { value: `0${bare}`, mark: 'phoneZero' };
  if (/^\d+$/.test(bare) && digits.startsWith('49') && digits.length > 11) return { value: `+${bare}`, mark: null };
  return { value: bare, mark: null };
}

/* ── places ──────────────────────────────────────────────────────────── */

const THREE: Readonly<Record<string, string>> = { DEU: 'DE', GER: 'DE', D: 'DE', BRD: 'DE', AUT: 'AT', A: 'AT', CHE: 'CH', SUI: 'CH', FRA: 'FR', F: 'FR', GBR: 'GB', UK: 'GB', ENGLAND: 'GB', SCOTLAND: 'GB', WALES: 'GB', USA: 'US', 'U.S.': 'US', 'U.S.A.': 'US', NLD: 'NL', HOLLAND: 'NL', BEL: 'BE', B: 'BE', LUX: 'LU', L: 'LU', DNK: 'DK', DAN: 'DK', CZE: 'CZ', POL: 'PL', ESP: 'ES', E: 'ES', ITA: 'IT', I: 'IT', SWE: 'SE', NOR: 'NO', IRL: 'IE', EGY: 'EG', CHN: 'CN', TWN: 'TW', KSA: 'SA', UAE: 'AE' };
let countries: Map<string, string> | undefined;
/** Two letters for a country named in one of the languages lists come in. */
export function countryOf(text: string): string | null {
  const up = text.trim().toUpperCase();
  if (THREE[up] !== undefined) return THREE[up];
  const names = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
  if (/^[A-Z]{2}$/.test(up)) return names.of(up) === undefined ? null : up;
  if (countries === undefined) {
    countries = new Map();
    const letters = Array.from({ length: 26 }, (_, at) => String.fromCharCode(65 + at));
    // A country that is gone is said under the name of the one that came after it.
    const codes = letters.flatMap((a) => letters.map((b) => a + b)).filter((code) => new Intl.Locale(`und-${code}`).region === code);
    for (const language of LANGUAGES) {
      const said = new Intl.DisplayNames(language, { type: 'region', fallback: 'none' });
      for (const code of codes) {
        const name = said.of(code);
        if (name !== undefined && !countries.has(plainWord(name))) countries.set(plainWord(name), code);
      }
    }
  }
  return countries.get(plainWord(text.trim())) ?? null;
}

const DIGITS: Readonly<Record<string, number>> = { DE: 5, FR: 5, IT: 5, ES: 5, US: 5, CZ: 5, AT: 4, CH: 4, DK: 4, BE: 4, LU: 4, NO: 4 };
export interface Postcode {
  value: string;
  country: string | null;
  mark: 'postcodeZero' | 'postcodeOdd' | null;
}
export function postcodeOf(text: string, country: string): Postcode {
  let value = text.replace(/\.0+$/, '').replace(/^['"]|['"]$/g, '').trim();
  const fore = /^([A-Z]{1,2})[- ](?=\d)/i.exec(value);
  const said = fore === null ? null : countryOf(fore[1]!);
  if (said !== null) value = value.slice(fore![0].length);
  const at = said ?? country;
  const wide = DIGITS[at];
  if (wide === undefined) return { value, country: said, mark: null };
  const bare = value.replace(/\s/g, '');
  // A spreadsheet that took 01067 for a number wrote 1067.
  if (wide === 5 && /^\d{4}$/.test(bare)) return { value: `0${bare}`, country: said, mark: 'postcodeZero' };
  if (at === 'US' && /^\d{5}-?\d{4}$/.test(bare)) return { value, country: said, mark: null };
  return { value: at === 'CZ' ? value : bare, country: said, mark: bare.length === wide && /^\d+$/.test(bare) ? null : 'postcodeOdd' };
}

export interface Door {
  line1: string;
  line2: string;
  postcode: string;
  town: string;
  country: string;
}
const CODE_TOWN = /^(?:([A-Z]{1,2})[- ])?(\d{3} \d{2}|\d{4,6}|\d{4} ?[A-Z]{2}|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})[, ]+(\p{L}.*)$/iu;
const TOWN_CODE = /^(\p{L}[\p{L}\p{M} .'’-]*?)[, ]+(?:([A-Z]{2}) )?(\d{5}(?:-\d{4})?|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/iu;
/** "37170 Uslar" or "Uslar 37170". */
export function codeTown(text: string): Pick<Door, 'postcode' | 'town'> & { country: string } | null {
  const front = CODE_TOWN.exec(text);
  if (front !== null) return { postcode: front[2]!, town: front[3]!.trim(), country: front[1] === undefined ? '' : (countryOf(front[1]) ?? '') };
  const behind = TOWN_CODE.exec(text);
  return behind === null ? null : { postcode: behind[3]!, town: behind[1]!.trim(), country: '' };
}
/** A whole address in one cell, its parts behind commas or below each other. What stands before the street is a name. Null where no postcode and town are found. */
export function doorOf(text: string): (Door & { name: string }) | null {
  const parts = text.split(/\n|,|;/).map((one) => one.trim()).filter((one) => one !== '');
  let country = '';
  if (parts.length > 1 && !/\d/.test(parts.at(-1)!)) {
    const found = countryOf(parts.at(-1)!);
    if (found !== null && parts.slice(0, -1).some((one) => codeTown(one) !== null || /\d{4}/.test(one))) {
      country = found;
      parts.pop();
    }
  }
  let at = parts.findIndex((one, index) => index > 0 && codeTown(one) !== null);
  let found = at < 0 ? null : codeTown(parts[at]!);
  if (found === null && parts.length >= 3) {
    // "Main Street 5, Uslar, 37170": the postcode in a part of its own.
    const alone = parts.findIndex((one, index) => index > 1 && /^(?:[A-Z]{2} )?(?:\d{4,6}|[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2})$/i.test(one));
    if (alone > 0) {
      found = { postcode: parts[alone]!.replace(/^[A-Z]{2} (?=\d)/i, ''), town: parts[alone - 1]!, country: '' };
      parts.splice(alone, 1);
      at = alone - 1;
    }
  }
  if (found === null && parts.length === 1) {
    const joined = /^(.*?\d+ ?[a-z]?) +((?:[A-Z]{1,2}-)?\d{4,5} +\p{L}.*)$/iu.exec(parts[0]!);
    const town = joined === null ? null : codeTown(joined[2]!);
    if (joined !== null && town !== null) return { name: '', line1: joined[1]!, line2: '', ...town };
  }
  if (found === null) return null;
  const before = parts.slice(0, at);
  // The street is the part with a number in it, the last one before the town.
  let street = before.length - 1;
  while (street > 0 && !/\d/.test(before[street]!)) street -= 1;
  if (!/\d/.test(before[street] ?? '')) street = before.length === 1 ? 0 : 1;
  return { name: before.slice(0, street).join(', '), line1: before[street] ?? '', line2: before.slice(street + 1).join(', '), postcode: found.postcode, town: found.town, country: found.country || country };
}

/** Two numbers, or a link from a map with them in it. */
export function pointOf(lat: string, lng: string): { lat: number; lng: number } | null {
  const number = (text: string): number => (/^[+-]?\d{1,3}[.,]\d+$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : Number.NaN);
  const [a, b] = [number(lat), number(lng)];
  return a >= -90 && a <= 90 && b >= -180 && b <= 180 && (a !== 0 || b !== 0) ? { lat: a, lng: b } : null;
}
export function pointIn(text: string): { lat: number; lng: number } | null {
  const found = /(-?\d{1,2}\.\d{3,})\s*(?:,|;|\s|%2C)\s*(-?\d{1,3}\.\d{3,})/i.exec(text) ?? /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(text) ?? /(-?\d{1,2},\d{3,})\s*[;\s]\s*(-?\d{1,3},\d{3,})/.exec(text);
  return found === null ? null : pointOf(found[1]!, found[2]!);
}

export const hasNumber = (street: string): boolean => /\d/.test(street);
/** A box at the post office, or a locker: no van can ring there. */
export const isPostBox = (street: string): boolean => /\b(?:postfach|packstation|paketbox|p\.? ?o\.? ?box|boîte postale|b\.? ?p\.? \d|postboks|p\.? ?o\.? ?p\.?box|apartado)\b/i.test(street);

/** "1.250": one and a quarter as "1.25", or twelve hundred and fifty as "1250.00", with the mark that was typed. */
export function bothWays(typed: string): { small: string; big: string } {
  const mark = typed.includes(',') ? ',' : '.';
  const [front = '', behind = ''] = typed.split(mark);
  const cents = Math.round(Number(`${front}.${behind}`) * 100);
  return { small: `${String(Math.floor(cents / 100))}${mark}${String(cents % 100).padStart(2, '0')}`, big: `${front}${behind}${mark}00` };
}
