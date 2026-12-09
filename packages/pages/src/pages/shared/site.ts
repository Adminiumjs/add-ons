/**
 * A PAGE AS ADMINIUM KEEPS IT: ONE PAGE OF A SITE DOCUMENT.
 *
 * A page's `draft` and `published` columns hold a site document in the
 * `landing` profile: `{ v: 2, rev, defaultLanguage, languages, pages: [one
 * page], words }`. Its sections are a tree of elements, and every text in it
 * is a word key whose words live in `words[language][key]`. Adminium owns the
 * format, checks it on every publish and draws it; the canvas that edits it
 * is Adminium's too. So the add-on reads a document only where a screen shows
 * a line of it (a card's heading), and writes one only where it makes a page
 * (a new one, a copy in another language): leniently, keeping whatever it
 * does not know as it is.
 *
 * A page made before the site format (`v: 1`, a list of blocks) is still
 * read: Adminium converts it when it opens on the canvas.
 */

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** The format a page is written in. */
export const SITE_VERSION = 2;
/** The one page's id in a document the add-on makes, and the word keys of its title and description. */
export const PAGE_ID = 'page';
export const TITLE_WORD = 'page.title';
export const DESCRIPTION_WORD = 'page.description';
/** The longest a page's title is, in the site format. */
export const TITLE_MAX = 70;

/**
 * An empty page in `language`, titled `name`: no sections yet. Its address is
 * left out: the row's own address is the page's, wherever it moves.
 */
export function blankPage(name: string, language: string): Record<string, unknown> {
  const title = name.trim() === '' ? '-' : name.trim().slice(0, TITLE_MAX);
  return {
    v: SITE_VERSION,
    rev: 0,
    defaultLanguage: language,
    languages: [language],
    pages: [{ id: PAGE_ID, title: TITLE_WORD, description: DESCRIPTION_WORD, sections: [] }],
    words: { [language]: { [TITLE_WORD]: title, [DESCRIPTION_WORD]: '' } },
  };
}

/** A word as text: plain, or its runs put back together. */
export function wordText(word: unknown): string {
  if (typeof word === 'string') return word;
  if (Array.isArray(word)) return word.map((run) => (isRecord(run) && typeof run['text'] === 'string' ? run['text'] : '')).join('');
  return '';
}

/** The words of a document's first language that has any: its default language first. */
function wordsOf(doc: Record<string, unknown>): Record<string, unknown> {
  const words = isRecord(doc['words']) ? doc['words'] : {};
  const first = typeof doc['defaultLanguage'] === 'string' ? words[doc['defaultLanguage']] : undefined;
  if (isRecord(first)) return first;
  return Object.values(words).find(isRecord) ?? {};
}

/** Every element of a tree, depth first, in the order a visitor reads them. */
function* elements(nodes: unknown): Generator<Record<string, unknown>> {
  if (!Array.isArray(nodes)) return;
  for (const node of nodes) {
    if (!isRecord(node)) continue;
    yield node;
    yield* elements(node['children']);
  }
}

/**
 * The main heading of a site document: its level-1 heading, else its first
 * heading, else its page's title; empty when it has none of them.
 */
export function siteHeading(document: unknown): string {
  if (!isRecord(document)) return '';
  const page = Array.isArray(document['pages']) ? document['pages'].find(isRecord) : undefined;
  if (page === undefined) return '';
  const words = wordsOf(document);
  const said = (key: unknown): string => (typeof key === 'string' ? wordText(words[key]) : '');
  const headings = [...elements(page['sections'])].filter((node) => node['kind'] === 'text' && node['as'] === 'heading');
  const main = headings.find((node) => node['level'] === 1) ?? headings[0];
  const heading = main === undefined ? '' : said(main['text']);
  return heading !== '' ? heading : said(page['title']);
}

/** A stored copy as a value: a database may hand a JSON column back as text. */
export function documentOf(stored: unknown): unknown {
  if (typeof stored !== 'string') return stored;
  try {
    return JSON.parse(stored) as unknown;
  } catch {
    return null;
  }
}

/** Whether a stored copy is in the site format. */
export const isSitePage = (document: unknown): boolean => isRecord(document) && document['v'] === SITE_VERSION;

/**
 * A copy of a page to be written in `language`: its words are kept under the
 * new language, so the copy starts as the page was and is written over in
 * that language. A page in no format this knows is copied as it is.
 */
export function inLanguage(stored: unknown, language: string): unknown {
  const document = documentOf(stored);
  if (!isSitePage(document)) return document;
  const doc = document as Record<string, unknown>;
  return { ...doc, defaultLanguage: language, languages: [language], words: { [language]: { ...wordsOf(doc) } } };
}
