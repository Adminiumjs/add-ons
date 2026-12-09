/**
 * A PAGE'S ROW, AS ADMINIUM'S CANVAS TAKES IT.
 *
 * The pages table holds the working copy and the published copy as JSON, and
 * a database hands a JSON column back as text or as an object depending on
 * which one it is: both are handed on as they came, and the canvas reads
 * either. Nothing here holds a copy to the format: Adminium does.
 */
import type { AddOnLandingPageRow, DataRow } from '../shared/host.ts';
import { LOCALE_TAGS } from '../strings/index.ts';

const textOf = (value: unknown): string => (typeof value === 'string' ? value : typeof value === 'number' ? String(value) : '');

/** The eight languages a page may be written in: the languages Adminium itself speaks. */
export const PAGE_LANGUAGES: readonly string[] = LOCALE_TAGS;

/** The language a new page starts in: the person's own, when it is one of the eight, else English. */
export function startingLanguage(locale: string): string {
  if (PAGE_LANGUAGES.includes(locale)) return locale;
  const base = locale.split('-')[0];
  return PAGE_LANGUAGES.find((tag) => tag.split('-')[0] === base) ?? 'en-US';
}

/** Whether a language is written right to left. */
export const isRightToLeft = (tag: string): boolean => tag.split('-')[0] === 'ar';

/** A language's own name ("English", "Deutsch", "العربية"), as the language writes itself. */
export function languageName(tag: string): string {
  const asked = tag === 'zh-CN' ? 'zh-Hans' : tag === 'zh-TW' ? 'zh-Hant' : (tag.split('-')[0] ?? tag);
  try {
    const name = new Intl.DisplayNames([tag], { type: 'language' }).of(asked);
    return name === undefined || name === asked ? tag : name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
  } catch {
    return tag;
  }
}

/** A moment as the row holds it, or null when it holds none. */
const momentOf = (value: unknown): string | null => (textOf(value) === '' ? null : textOf(value));

/** The row as the canvas takes it: its key, its own columns, and `updated_at` as the base of the canvas's next save. */
export function canvasRowOf(row: DataRow): AddOnLandingPageRow {
  const state = row['state'];
  return {
    key: textOf(row['id']),
    name: textOf(row['name']),
    slug: textOf(row['slug']),
    state: state === 'live' || state === 'off' ? state : 'draft',
    language: textOf(row['language']) === '' ? 'en-US' : textOf(row['language']),
    draft: row['draft'] ?? null,
    published: row['published'] ?? null,
    publishedAt: momentOf(row['published_at']),
    updatedAt: momentOf(row['updated_at']),
  };
}
