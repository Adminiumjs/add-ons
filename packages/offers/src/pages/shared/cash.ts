/**
 * MONEY AND FIGURES AS A SENTENCE SAYS THEM, in the reader's language and the
 * place's own currency. Where the owner has set no currency an amount is
 * written without a sign, as every other screen of this add-on writes it.
 */
import { money } from './host.ts';

/** An amount with its sign: "€2.11". */
export function cash(value: number | string | null | undefined, locale: string, currency: string | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  const amount = Number(value);
  if (!Number.isFinite(amount)) return String(value);
  if (currency === null || currency === undefined) return money(amount.toFixed(2), locale);
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
}

/** A round amount without its places: "€100". */
export function roundCash(value: number, locale: string, currency: string | null | undefined): string {
  if (currency === null || currency === undefined) return new Intl.NumberFormat(locale).format(value);
  return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0, minimumFractionDigits: 0 }).format(value);
}

/** The currency's own sign, for the end of a field. */
export function signOf(locale: string, currency: string | null | undefined): string {
  if (currency === null || currency === undefined) return '';
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(1).find((part) => part.type === 'currency')?.value ?? currency;
}

export const count = (value: unknown, locale: string): string => new Intl.NumberFormat(locale).format(Number(value ?? 0) || 0);
/** A change of points, with its sign: "+62", "-23". */
export const change = (value: unknown, locale: string): string => new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }).format(Number(value ?? 0) || 0);

/** A day of the calendar, whatever clock the reader is on. */
export function dayOf(value: unknown, locale: string, style: 'long' | 'short' | 'month' = 'long'): string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(value)) return '';
  const [year = 0, month = 1, date = 1] = value.slice(0, 10).split('-').map(Number);
  const options: Intl.DateTimeFormatOptions = style === 'long' ? { day: 'numeric', month: 'long', year: 'numeric' } : style === 'month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'short' };
  return new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' }).format(new Date(Date.UTC(year, month - 1, date)));
}
/** A moment, on the reader's own clock: its day, and its time. */
export function momentOf(value: unknown, locale: string): { day: string; long: string; time: string; date: Date } | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  return {
    day: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) }).format(date),
    long: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric' }).format(date),
    time: new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(date),
    date,
  };
}
/** Today where the reader sits, as a day. */
export function today(now: Date = new Date()): string {
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}
