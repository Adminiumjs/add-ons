/** Moments, as the tables hold them and as a driver reads them: always 06:00 to 24:00, in the time of the phone. */

/** A moment out of a row: one database writes a zone, another none and means UTC. */
export function momentOf(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') return value;
  const text = String(value);
  const at = Date.parse(/([zZ]|[+-]\d{2}:?\d{2})$/.test(text) ? text : `${text.replace(' ', 'T')}Z`);
  return Number.isNaN(at) ? null : at;
}
export const isoOf = (at: number): string => new Date(at).toISOString();

export function clockOf(at: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at);
}
/** `13:00–15:00`, or the one end there is. */
export function windowOf(from: number | null, to: number | null, locale: string): string {
  return [from, to].filter((one): one is number => one !== null).map((one) => clockOf(one, locale)).join('–');
}
/** A day as a column holds it (`2027-03-11`), which has no zone and must not be given one. */
export function dayOf(day: string, locale: string): string {
  const at = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(at) ? '' : new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(at);
}
/** The phone's own day. */
export const todayOf = (now: number): string => {
  const at = new Date(now);
  return `${String(at.getFullYear())}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
};
