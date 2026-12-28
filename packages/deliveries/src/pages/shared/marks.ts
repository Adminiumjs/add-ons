/**
 * WHAT STANDS BETWEEN THE WORDS: commas, colons, quotation marks and arrows,
 * as the reader's language writes them, and names kept in one piece where
 * they stand in a line that runs from right to left.
 *
 * None of these is written in the code: `sources.test.ts` finds one that is.
 */
import type { AddOnTranslate } from './host.ts';

/** Whether the page runs from right to left. */
export const rightToLeft = (): boolean => typeof document !== 'undefined' && document.documentElement.dir === 'rtl';

const [LEFT, RIGHT, END] = ['\u2066', '\u2067', '\u2069'];

/**
 * A piece of text put into a line of the other direction. "Tom R." in an
 * Arabic line would else show its point on the wrong side of the name.
 */
export function kept(text: string): string {
  // A place where a part is drawn in later is no text yet.
  if (!rightToLeft() || /^[⟦{]/.test(text)) return text;
  if (/[\u0590-\u08ff\u2066-\u2068]/.test(text)) return `${RIGHT}${text}${END}`;
  // "030 23125 110", "+49 5571 1", "3718*": figures in groups change places with each other, a plain "08:00" does not.
  return /\p{L}/u.test(text) || /^[\d\s()/+*,.#-]*[\s()/+*#-][\d\s()/+*,.#-]*$/.test(text) ? `${LEFT}${text}${END}` : text;
}

/**
 * One kind of digits on a page. The times are written 08:30 in every
 * language, so the dates and counts beside them are too. What somebody typed
 * (it stands between the marks `kept` puts) stays as it is.
 */
export function oneKindOfDigits(text: string): string {
  let depth = 0;
  return text.replace(/[\u2066-\u2069\u0660-\u0669]/g, (letter) => {
    const code = letter.charCodeAt(0);
    if (code >= 0x2066) {
      depth += code === 0x2069 ? -1 : 1;
      return letter;
    }
    return depth > 0 ? letter : String(code - 0x0660);
  });
}

/** The language a date is written in: the reader's, with those digits. */
export const tagForDates = (locale: string): string => (/^ar\b/.test(locale) && !locale.includes('-u-') ? `${locale}-u-nu-latn` : locale);

/** Between two things that belong together: "Mon 14 Jun, 08:00". */
export const comma = (t: AddOnTranslate): string => t('shared.mark.comma', '{a}, {b}', { a: '', b: '' });
/** Between things of one kind: "Counter, Café". */
export const listComma = (t: AddOnTranslate): string => t('shared.mark.list', '{a}, {b}', { a: '', b: '' });
/** Between stretches that have commas of their own. */
export const semicolon = (t: AddOnTranslate): string => t('shared.mark.semicolon', '{a}; {b}', { a: '', b: '' });
/** After what the rest is about: "Mia: 12:00". */
export const colon = (t: AddOnTranslate): string => t('shared.mark.colon', '{a}: {b}', { a: '', b: '' });
/** The end of a sentence whose words come from somewhere else. */
export const stop = (t: AddOnTranslate): string => t('shared.mark.stop', '{text}.', { text: '' });
/** What somebody wrote. */
export const quoted = (t: AddOnTranslate, text: string): string => t('shared.mark.quoted', '“{text}”', { text });
/** What was, and what it becomes. */
export const turned = (t: AddOnTranslate, before: string, after: string): string => t('shared.mark.turned', '{before} → {after}', { before, after });

/** The arrow of `turned`, where its two sides are drawn apart. */
export const arrow = (t: AddOnTranslate): string => turned(t, '', '');

const filled = (parts: readonly (string | null | undefined)[]): string[] => parts.filter((one): one is string => typeof one === 'string' && one !== '').map(kept);
/** `Mon 14 Jun, 08:00–12:00, Counter`: whatever of it there is. */
export const joined = (t: AddOnTranslate, ...parts: readonly (string | null | undefined)[]): string => filled(parts).join(comma(t));
/** `Counter, Café, Bakehouse` */
export const listed = (t: AddOnTranslate, parts: readonly string[]): string => filled(parts).map(kept).join(listComma(t));
/** `Tom R. · 13 stops`: things that stand beside each other and belong to no sentence. */
export const dotted = (...parts: readonly (string | null | undefined)[]): string => filled(parts).join(' · ');
/** One sentence after the other. */
export const sentences = (t: AddOnTranslate, ...parts: readonly (string | null | undefined)[]): string => parts.filter((one) => typeof one === 'string' && one !== '').join(t('shared.mark.next', '{a} {b}', { a: '', b: '' }));
/** Between the parts of an address: the comma of the letters it is written in, not of the reader's language, so that it stands on a page as on the parcel. */
export const addressComma = (parts: readonly string[]): string => (/[\u0600-\u06ff]/.test(parts.join('')) ? '، ' : /[\u4e00-\u9fff]/.test(parts.join('')) ? '，' : ', ');
/** `Weg 3, 37170 Uslar`, in one piece. */
export const addressed = (...parts: readonly string[]): string => {
  const said = parts.filter((one) => one !== '');
  return kept(said.join(addressComma(said)));
};
/** Something said beside the rest: "Lilac (6)". */
export const bracketed = (t: AddOnTranslate, text: string): string => t('shared.mark.bracket', '({text})', { text });
