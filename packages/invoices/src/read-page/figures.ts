/**
 * The invoice's figures and days as the READER writes them. The file's own
 * digits are what is formatted, never a number made of them, and a value that
 * cannot be written nicely is written as it stands.
 */
import { currencyDigits, isCurrencyCode } from '../render/format.ts';
import { isDay } from '../read/model.ts';

type Formatter = { format(value: number | string): string };

export interface Figures {
  money(value: string, currency?: string): string;
  /** A price may have more decimals than money has. */
  price(value: string): string;
  plain(value: string): string;
  percent(value: string): string;
  day(value: string): string;
  country(code: string): string;
  size(bytes: number): string;
  /** Several in one sentence: "a, b and c". */
  list(parts: readonly string[]): string;
  /** The unit of a quantity by its code; the code itself where there is no word. */
  unit(code: string, words: UnitWords): string;
}

export interface UnitWords {
  readonly piece: string;
  readonly flat: string;
}

const UNITS: ReadonlyMap<string, string> = new Map(Object.entries({
  HUR: 'hour', MIN: 'minute', DAY: 'day', WEE: 'week', MON: 'month', ANN: 'year', SEC: 'second',
  KGM: 'kilogram', GRM: 'gram', LTR: 'liter', MLT: 'milliliter', MTR: 'meter', CMT: 'centimeter', MMT: 'millimeter', KMT: 'kilometer', P1: 'percent',
}));
const SIGNS: ReadonlyMap<string, string> = new Map(Object.entries({ MTK: 'm²', MTQ: 'm³', TNE: 't', KWH: 'kWh', MWH: 'MWh', KWT: 'kW' }));
const PIECES: ReadonlySet<string> = new Set(['H87', 'EA', 'NAR', 'PCE']);

export function figuresFor(locale: string, currency: string): Figures {
  const digits = currencyDigits(currency);
  const number = (options: Intl.NumberFormatOptions): Formatter => {
    try {
      return new Intl.NumberFormat(locale, options) as unknown as Formatter;
    } catch {
      return new Intl.NumberFormat('en-US', options) as unknown as Formatter;
    }
  };
  const money = (code: string, most: number): Formatter =>
    isCurrencyCode(code) ? number({ style: 'currency', currency: code, minimumFractionDigits: currencyDigits(code), maximumFractionDigits: Math.max(most, currencyDigits(code)) }) : number({ minimumFractionDigits: 2, maximumFractionDigits: Math.max(most, 2) });
  // Never rounded: what the file says to six places is shown to six.
  const own = money(currency, 12);
  const plain = number({ maximumFractionDigits: 12 });
  // Amounts of money bring this mark of their own in Arabic; without it a percent sign stands on the wrong side.
  const turn = /^(?:ar|fa|he|ur)\b/.test(locale) ? '\u200f' : '';
  const days = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  let countries: Intl.DisplayNames | null = null;
  try {
    countries = new Intl.DisplayNames(locale, { type: 'region' });
  } catch {
    countries = null;
  }
  return {
    money: (value, code) => (value === '' ? '' : code === undefined || code === currency ? own.format(value) : money(code, digits).format(value)),
    price: (value) => (value === '' ? '' : own.format(value)),
    plain: (value) => (value === '' ? '' : plain.format(value)),
    percent: (value) => (value === '' ? '' : `${turn}${plain.format(value)}\u00a0%`),
    day: (value) => (isDay(value) ? days.format(new Date(`${value}T00:00:00.000Z`)) : value),
    country: (code) => {
      try {
        return /^[A-Z]{2}$/.test(code) ? (countries?.of(code) ?? code) : code;
      } catch {
        return code;
      }
    },
    size: (bytes) => (bytes < 1_000_000 ? number({ style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 }).format(Math.max(1, Math.round(bytes / 1000))) : number({ style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(bytes / 1_000_000)),
    list: (parts) => new Intl.ListFormat(locale, { type: 'conjunction' }).format(parts),
    unit: (code, words) => {
      // "One" is a unit of its own in the list, and says nothing beside a number.
      if (code === '' || code === 'C62') return '';
      if (PIECES.has(code)) return words.piece;
      if (code === 'LS') return words.flat;
      const sign = SIGNS.get(code);
      if (sign !== undefined) return sign;
      const unit = UNITS.get(code);
      if (unit === undefined) return code;
      const part = new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).formatToParts(2).find((one) => one.type === 'unit');
      return part?.value ?? code;
    },
  };
}

/** An account number in fours, as it is written on paper. */
export const inFours = (account: string): string => {
  const whole = account.replace(/\s+/g, '');
  return /^[A-Za-z]{2}\d{2}[A-Za-z0-9]{8,}$/.test(whole) ? whole.replace(/(.{4})(?=.)/g, '$1 ') : account;
};
