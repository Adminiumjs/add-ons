/**
 * AMOUNTS, DAYS AND TIMES as the reader's language writes them. An amount
 * arrives in whole minor units and is only written here, never worked out.
 */

/** Arabic with the digits a till, a bank and the books themselves write. */
export const tagForFigures = (tag: string): string => (/^ar\b/.test(tag) && !tag.includes('-u-') ? `${tag}-u-nu-latn` : tag);

/** How many digits a currency has after its point. One that nobody knows has two. */
export function digitsOf(currency: string): number {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/** Whole minor units as a decimal figure, digit by digit: no number is divided on the way. */
export function decimalOf(minor: number, digits: number): string {
  const all = String(Math.abs(Math.trunc(minor))).padStart(digits + 1, '0');
  const at = all.length - digits;
  return `${minor < 0 ? '-' : ''}${all.slice(0, at)}${digits === 0 ? '' : `.${all.slice(at)}`}`;
}

export function amount(minor: number, currency: string, tag: string, decimals?: number): string {
  const digits = decimals ?? digitsOf(currency);
  const figure = decimalOf(minor, digits) as unknown as number;
  const shown = { minimumFractionDigits: digits, maximumFractionDigits: digits } as const;
  try {
    return new Intl.NumberFormat(tagForFigures(tag), { style: 'currency', currency, ...shown }).format(figure);
  } catch {
    return `${new Intl.NumberFormat(tagForFigures(tag), shown).format(figure)} ${currency}`.trim();
  }
}

/** Hundredths of a percent. */
/** A name of the books' own inside a control, kept in its own direction where the page reads from the right: "200 Sales", not "Sales 200". */
export const ownWay = (text: string, tag: string): string => (/^ar\b/.test(tag) ? `\u2068${text}\u2069` : text);

/** A count, in the figures the dashboard writes everything else in. */
export const count = (value: number, tag: string): string => new Intl.NumberFormat(tagForFigures(tag)).format(value);
export const percent = (bp: number, tag: string): string => new Intl.NumberFormat(tagForFigures(tag), { style: 'percent', maximumFractionDigits: 2 }).format(bp / 10_000);

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A day of the calendar is the same day everywhere: it is never moved into a zone. */
function written(day: string, tag: string, options: Intl.DateTimeFormatOptions): string {
  return DAY.test(day) ? new Intl.DateTimeFormat(tagForFigures(tag), { ...options, timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)) : day;
}
/** "14 June", with its year where that is not the year of `today`. */
export const dayWord = (day: string, tag: string, today: string): string => written(day, tag, { day: 'numeric', month: 'long', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
export const dayShort = (day: string, tag: string, today: string): string => written(day, tag, { day: 'numeric', month: 'short', ...(day.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) });
export const weekday = (day: string, tag: string): string => written(day, tag, { weekday: 'long' });
export const monthWord = (month: string, tag: string): string => written(`${month}-01`, tag, { month: 'long', year: 'numeric' });

/** A moment is said in the reader's own zone. */
export const localDay = (at: number): string => {
  const moment = new Date(at);
  return `${String(moment.getFullYear())}-${String(moment.getMonth() + 1).padStart(2, '0')}-${String(moment.getDate()).padStart(2, '0')}`;
};
export const clock = (at: number, tag: string): string => new Intl.DateTimeFormat(tagForFigures(tag), { hour: '2-digit', minute: '2-digit' }).format(new Date(at));
