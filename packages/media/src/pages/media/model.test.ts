import { describe, expect, it } from 'vitest';

import { asKind, canSave, draftOf, fileAddress, fileIdOf, filtersFor, hasTag, isChanged, isChosen, isYes, kindOf, NO_CHOICE, parseTags, tagsIn, tableWords, tagsText, TAGS_MAX, titleFromName, TITLE_MAX, valuesOf } from './model.ts';
import { fill, PAGE_WORDS, pageWords } from './words.ts';

const FILE = 'file_01JH8Z3Q4R5S6T7V8W9X0Y1Z2A';

describe('the kind of a file', () => {
  it('is read from its type', () => {
    expect(kindOf('image/png')).toBe('picture');
    expect(kindOf('image/jpeg')).toBe('picture');
    expect(kindOf('image/webp')).toBe('picture');
    expect(kindOf('image/gif')).toBe('picture');
    expect(kindOf('video/mp4')).toBe('video');
    expect(kindOf('video/webm')).toBe('video');
    expect(kindOf('application/pdf')).toBe('document');
    expect(kindOf('IMAGE/PNG; charset=binary')).toBe('picture');
  });

  it('is read from the name only when the browser named no type', () => {
    expect(kindOf('', 'Summer sale.JPG')).toBe('picture');
    expect(kindOf('application/octet-stream', 'clip.webm')).toBe('video');
    expect(kindOf('', 'menu.pdf')).toBe('document');
    // A type the browser did name is believed: a PDF ending on a Word file is still a Word file.
    expect(kindOf('application/msword', 'menu.pdf')).toBeNull();
  });

  it('is none for a file the column does not take', () => {
    for (const type of ['image/heic', 'image/svg+xml', 'image/tiff', 'video/quicktime', 'audio/mpeg', 'text/plain']) expect(kindOf(type, 'x.png'), type).toBeNull();
    expect(kindOf('', 'notes.txt')).toBeNull();
    expect(kindOf('', 'no-ending')).toBeNull();
  });

  it('is read back from a row only when it is one of the three', () => {
    expect(asKind('video')).toBe('video');
    expect(asKind('audio')).toBeNull();
    expect(asKind(null)).toBeNull();
  });
});

describe('a new upload’s title', () => {
  it('is the file’s name without its ending, its dashes and underscores as spaces', () => {
    expect(titleFromName('summer-sale_banner.png', 'Media')).toBe('summer sale banner');
    expect(titleFromName('  Brochure 2027.pdf ', 'Media')).toBe('Brochure 2027');
    expect(titleFromName('.png', 'Media')).toBe('.png');
    expect(titleFromName('', 'Medien')).toBe('Medien');
  });

  it('is cut to the column’s length', () => {
    expect(titleFromName(`${'a'.repeat(300)}.png`, 'Media')).toHaveLength(TITLE_MAX);
  });
});

describe('tags', () => {
  it('are split at commas, trimmed, and each kept once whatever its case', () => {
    expect(parseTags(' summer, Sale ,, summer ,SALE, instagram post ')).toEqual(['summer', 'Sale', 'instagram post']);
    expect(parseTags(null)).toEqual([]);
    expect(parseTags('x'.repeat(60))).toEqual(['x'.repeat(40)]);
  });

  it('are written as the column keeps them, none as empty, and never longer than the column', () => {
    expect(tagsText(['summer', 'sale'])).toBe('summer, sale');
    expect(tagsText([])).toBeNull();
    const many = Array.from({ length: 40 }, (_, index) => `tag number ${String(index)}`);
    expect(tagsText(many)!.length).toBeLessThanOrEqual(TAGS_MAX);
  });

  it('match a row only by a whole tag, whatever its case', () => {
    const row = { tags: 'summertime, Sale' };
    expect(hasTag(row, 'sale')).toBe(true);
    expect(hasTag(row, 'summer')).toBe(false);
    expect(hasTag(row, '')).toBe(true);
    expect(hasTag({ tags: null }, 'sale')).toBe(false);
  });

  it('are listed once each, in alphabetical order', () => {
    expect(tagsIn([{ tags: 'b, a' }, { tags: 'A, c' }, { tags: null }])).toEqual(['a', 'b', 'c']);
  });
});

describe('what the list asks for', () => {
  it('is everything, newest first, when nothing is chosen', () => {
    expect(filtersFor(NO_CHOICE)).toEqual([]);
    expect(isChosen(NO_CHOICE)).toBe(false);
  });

  it('is the kind, the tag and the title typed', () => {
    expect(filtersFor({ kind: 'video', tag: ' sale ', search: ' spring ' })).toEqual([
      { column: 'kind', op: 'eq', value: 'video' },
      { column: 'tags', op: 'contains', value: 'sale' },
      { column: 'title', op: 'contains', value: 'spring' },
    ]);
    expect(isChosen({ ...NO_CHOICE, search: 'x' })).toBe(true);
  });
});

describe('a stored file', () => {
  it('is named by its id, and nothing else', () => {
    expect(fileIdOf(FILE)).toBe(FILE);
    expect(fileIdOf(` ${FILE} `)).toBe(FILE);
    for (const value of [null, '', 'https://example.test/x.png', '../file_x', 42]) expect(fileIdOf(value)).toBeNull();
  });

  it('is read from the dashboard’s own files route, shown or downloaded', () => {
    expect(fileAddress(FILE, false)).toBe(`/api/v1/files/${FILE}/content`);
    expect(fileAddress(FILE, true)).toBe(`/api/v1/files/${FILE}/content?inline=true`);
  });
});

describe('the detail form', () => {
  const row = { id: 'm1', title: 'Spring', alt: 'A shop window', caption: null, tags: 'spring, sale', made_with_ai: 1 };

  it('starts from the row', () => {
    expect(draftOf(row)).toEqual({ title: 'Spring', alt: 'A shop window', caption: '', tags: 'spring, sale' });
    expect(draftOf(null)).toEqual({ title: '', alt: '', caption: '', tags: '' });
  });

  it('writes trimmed values, empties as none, tags once each, and alt text only for a picture', () => {
    const draft = { title: ' Spring sale ', alt: '  ', caption: ' Hello ', tags: 'sale, Sale, new' };
    expect(valuesOf(draft, 'picture')).toEqual({ title: 'Spring sale', alt: null, caption: 'Hello', tags: 'sale, new' });
    expect(valuesOf(draft, 'video')).toEqual({ title: 'Spring sale', caption: 'Hello', tags: 'sale, new' });
  });

  it('is changed only when a save would write something new', () => {
    expect(isChanged(draftOf(row), row, 'picture')).toBe(false);
    expect(isChanged({ ...draftOf(row), tags: 'spring,  sale ' }, row, 'picture')).toBe(false);
    expect(isChanged({ ...draftOf(row), caption: 'New' }, row, 'picture')).toBe(true);
    // Alt text is not written for a video, so typing it changes nothing.
    expect(isChanged({ ...draftOf(row), alt: 'x' }, row, 'video')).toBe(false);
  });

  it('is saved only with a title', () => {
    expect(canSave(draftOf(row))).toBe(true);
    expect(canSave({ ...draftOf(row), title: '   ' })).toBe(false);
  });

  it('reads a yes the way each database says it', () => {
    for (const yes of [true, 1, '1', 'true', 't']) expect(isYes(yes)).toBe(true);
    for (const no of [false, 0, '0', null, undefined, 'false']) expect(isYes(no)).toBe(false);
  });
});

describe('the words', () => {
  it('come in eight languages, a region falling back to its language and then to English', () => {
    expect(Object.keys(PAGE_WORDS).sort()).toEqual(['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW']);
    expect(pageWords('de-AT').title).toBe('Medien');
    expect(pageWords('pt-BR').title).toBe('Media');
  });

  it('fill their places, and leave a place with no value as written', () => {
    expect(fill('{name} was added to Media.', { name: 'a.png' })).toBe('a.png was added to Media.');
    expect(fill('{count} of {max}', { count: 3 })).toBe('3 of {max}');
  });
});

describe('a table named for people', () => {
  it('drops a schema prefix and underscores', () => {
    expect(tableWords('main.price_list')).toBe('Price list');
    expect(tableWords('categories')).toBe('Categories');
    expect(tableWords('')).toBe('');
  });
});
