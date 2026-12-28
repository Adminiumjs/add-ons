/** WHAT SOMEBODY IS CALLED WHERE EVERYBODY READS IT, and hours as somebody types them. */

const tidy = (name: string): string => name.replace(/\s+/g, ' ').trim();
/** To compare two names by: no accents, no case, no dots. */
export const plain = (name: string): string => tidy(name).normalize('NFD').replace(/\p{M}/gu, '').replace(/[.,]/g, '').toLowerCase();

/** The short name for a full one: "Paul Weber" is "Paul W."; where that is taken, one letter more. */
export function shortOf(full: string, taken: readonly string[] = []): string {
  const words = tidy(full).split(' ');
  const first = words[0] ?? '';
  const last = words.length > 1 ? words[words.length - 1]! : '';
  const used = new Set(taken.map(plain));
  const letters = [...last.replace(/[^\p{L}\p{N}]/gu, '')];
  if (letters.length === 0) {
    if (!used.has(plain(first))) return first;
  } else {
    for (let count = 1; count <= letters.length; count += 1) {
      const whole = count === letters.length;
      const short = `${first} ${letters.slice(0, count).join('')}${whole ? '' : '.'}`;
      if (!used.has(plain(short))) return short;
    }
  }
  const stem = letters.length === 0 ? first : `${first} ${letters[0]!}.`;
  for (let number = 2; number < 100; number += 1) if (!used.has(plain(`${stem} ${String(number)}`))) return `${stem} ${String(number)}`;
  return stem;
}

/** The two names may be one person: the same name, or the short form of the other. */
export function maybeSame(a: { full: string; short: string }, b: { full: string; short: string }): boolean {
  if (a.full !== '' && b.full !== '') return plain(a.full) === plain(b.full);
  return plain(a.short) === plain(b.short) || plain(shortOf(a.full)) === plain(b.short) || plain(shortOf(b.full)) === plain(a.short);
}

/** `40`, `40:00`, `7:30`, `7,5`, `7.5`: hours, as minutes; nothing typed is null, and what is no number of hours is false. */
export function hoursOf(typed: string): number | null | false {
  const text = typed.trim();
  if (text === '') return null;
  const clock = /^(\d{1,3}):(\d{2})$/.exec(text);
  if (clock !== null) return Number(clock[2]) > 59 ? false : Number(clock[1]) * 60 + Number(clock[2]);
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(text)) return false;
  return Math.round(Number(text.replace(',', '.')) * 60);
}
/** Minutes as the column keeps them: hours with two digits. */
export const asHours = (minutes: number): number => Math.round((minutes / 60) * 100) / 100;
/** And back: 7.33 was 7:20. */
export const minutesIn = (hours: unknown): number | null => (hours === null || hours === undefined || hours === '' || !Number.isFinite(Number(hours)) ? null : Math.round(Number(hours) * 60));
