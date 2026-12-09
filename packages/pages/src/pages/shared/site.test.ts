/**
 * A PAGE AS ADMINIUM KEEPS IT: made empty, read for its heading, copied into
 * another language.
 */
import { describe, expect, it } from 'vitest';

import { blankPage, documentOf, inLanguage, isSitePage, siteHeading, wordText } from './site.ts';

const text = (id: string, key: string, level?: number) => ({ id, kind: 'text', as: 'heading', ...(level === undefined ? {} : { level }), text: key });
const site = (sections: unknown[], words: Record<string, unknown>) => ({ v: 2, rev: 3, defaultLanguage: 'en-US', languages: ['en-US'], pages: [{ id: 'page', title: 'page.title', description: 'page.description', sections }], words: { 'en-US': { 'page.title': 'The title', ...words } } });

describe('a new page', () => {
  it('is an empty one-page site document in its language, titled with its name, with no address of its own', () => {
    expect(blankPage('Spring open day', 'de-DE')).toEqual({
      v: 2,
      rev: 0,
      defaultLanguage: 'de-DE',
      languages: ['de-DE'],
      pages: [{ id: 'page', title: 'page.title', description: 'page.description', sections: [] }],
      words: { 'de-DE': { 'page.title': 'Spring open day', 'page.description': '' } },
    });
  });

  it('keeps its title to the site format’s length, and is never untitled', () => {
    const words = (doc: Record<string, unknown>) => (doc['words'] as Record<string, Record<string, string>>)['en-US'];
    expect(words(blankPage('x'.repeat(90), 'en-US'))?.['page.title']).toHaveLength(70);
    expect(words(blankPage('  ', 'en-US'))?.['page.title']).toBe('-');
  });
});

describe('a site page’s heading', () => {
  it('is its level-1 heading, wherever it is in the tree', () => {
    const doc = site([{ id: 's1', kind: 'section', children: [text('a', 'a.heading', 2), { id: 'g', kind: 'grid', children: [text('b', 'b.heading', 1)] }] }], { 'a.heading': 'Second', 'b.heading': [{ text: 'Main ' }, { text: 'one', bold: true }] });
    expect(siteHeading(doc)).toBe('Main one');
  });

  it('else its first heading, else its title', () => {
    expect(siteHeading(site([{ id: 's1', kind: 'section', children: [text('a', 'a.heading', 2)] }], { 'a.heading': 'Second' }))).toBe('Second');
    expect(siteHeading(site([], {}))).toBe('The title');
    expect(siteHeading({ v: 2 })).toBe('');
    expect(siteHeading(null)).toBe('');
  });

  it('reads plain words and runs of words, and nothing else', () => {
    expect(wordText('Plain')).toBe('Plain');
    expect(wordText([{ text: 'A' }, { link: 'x' }, { text: 'B' }])).toBe('AB');
    expect(wordText(7)).toBe('');
  });
});

describe('a copy in another language', () => {
  it('keeps the page and its words, under the new language', () => {
    const copy = inLanguage(JSON.stringify(site([], { 'a.heading': 'Hello' })), 'fr-FR') as Record<string, unknown>;
    expect(copy).toMatchObject({ v: 2, rev: 3, defaultLanguage: 'fr-FR', languages: ['fr-FR'], words: { 'fr-FR': { 'page.title': 'The title', 'a.heading': 'Hello' } } });
    expect(Object.keys(copy['words'] as object)).toEqual(['fr-FR']);
  });

  it('copies a page in no format this knows as it is', () => {
    const old = { v: 1, title: 'T', blocks: [] };
    expect(inLanguage(old, 'fr-FR')).toBe(old);
    expect(isSitePage(old)).toBe(false);
  });

  it('reads a stored copy handed back as text, and broken text as nothing', () => {
    expect(documentOf('{"v":2}')).toEqual({ v: 2 });
    expect(documentOf('{')).toBeNull();
  });
});
