/**
 * THE RULES THAT ARE EASIER TO BREAK THAN TO NOTICE, each about an absence or
 * a sameness: no address outside the declared list, no raw control byte, no
 * word a language lacks, no place in a sentence a translation dropped, no
 * English left standing in another language unless it is that language's
 * word too, and no word of a paid grade anywhere a person reads.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { impuritiesIn, offendingAddresses, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';

import manifest from '../manifest.json' with { type: 'json' };
import { COMPANY_MARKS, INERT_ORIGINS, NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import { bannedHitsIn, tieringHitsIn } from './testing/lexicon.ts';

const SRC = new URL('.', import.meta.url).pathname;
const ROOT = join(SRC, '..');
const walk = (dir: string): string[] => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const SHIPPED = walk(SRC).filter((file) => /\.(ts|tsx)$/.test(file) && !file.includes('.test.') && !file.includes('/testing/'));
const read = (file: string) => readFileSync(file, 'utf8');
const code = (file: string) => read(file).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/[^\n]*/g, '$1 ');

const LOCALES = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'];
const words = (part: string, tag: string): Record<string, string> => JSON.parse(read(join(ROOT, 'translations', part, `${tag}.json`))) as Record<string, string>;
const places = (sentence: string): string[] => [...sentence.matchAll(/\{(\w+)\}/g)].map((match) => match[1]!).sort();

/**
 * Words a language says as English does, each because it is that language's
 * own word too: German, Danish and Czech say "Video", Danish "Tags",
 * "Upload" and "Download", French "Document" and "Source".
 */
const SAME_AS_ENGLISH: Readonly<Record<string, readonly string[]>> = {
  'de-DE': ['media.video', 'media.videos', 'Video'],
  'fr-FR': ['media.document', 'media.documents', 'media.source', 'Document', 'Source'],
  'da-DK': ['media.video', 'media.upload', 'media.download', 'media.tagFilter', 'media.fieldTags', 'Video', 'Tags'],
  'cs-CZ': ['media.video', 'Video'],
  'ar-EG': [],
  'zh-CN': [],
  'zh-TW': [],
};

describe('the sources', () => {
  it('use no raw directional control characters', () => {
    expect(SHIPPED.flatMap((file) => rawControlOffences(file, read(file))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });

  it('name no address but the ones declared', () => {
    for (const file of SHIPPED) expect(offendingAddresses(read(file), INERT_ORIGINS), relative(ROOT, file)).toEqual([]);
  });

  it('read no clock and mint nothing random in what decides a file’s kind, its title, its tags and what the list asks for', () => {
    const model = SHIPPED.filter((file) => file.endsWith('/model.ts') || file.endsWith('/words.ts'));
    expect(model.length).toBe(2);
    for (const file of model) expect(impuritiesIn(code(file)), relative(ROOT, file)).toEqual([]);
  });

  it('read every visible word from the words folder: no sentence is written in a screen', () => {
    // A screen's text is `{w.…}`; a sentence of letters between two tags would be English in every language.
    for (const file of SHIPPED.filter((one) => one.endsWith('.tsx'))) {
      const text = read(file).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
      expect(text.match(/>\s*[A-Za-z][A-Za-z ,.'’]{2,}\s*</g) ?? [], relative(ROOT, file)).toEqual([]);
    }
  });
});

describe('what the package declares', () => {
  it('holds no secret, names no company and reaches no address', () => {
    expect(NEVER_IN_A_BROWSER).toEqual([]);
    expect(COMPANY_MARKS).toEqual([]);
    expect(INERT_ORIGINS).toEqual([]);
    expect(manifest.addOn.connect.kind).toBe('none');
  });
});

describe.each(['staff', 'manifest'])('the %s words', (part) => {
  const english = words(part, 'en-US');

  it('are there in all eight languages, each with every key of the English and no other', () => {
    for (const tag of LOCALES) expect(Object.keys(words(part, tag)).sort(), tag).toEqual(Object.keys(english).sort());
  });

  it('keep every place a sentence fills, in every language', () => {
    for (const tag of LOCALES) {
      const own = words(part, tag);
      for (const [key, sentence] of Object.entries(english)) expect(places(own[key] ?? ''), `${tag} ${key}`).toEqual(places(sentence));
    }
  });

  it('are translated: none is empty, and none is the English but a word the language shares', () => {
    for (const tag of LOCALES.filter((one) => one !== 'en-US')) {
      const own = words(part, tag);
      const same = Object.keys(english).filter((key) => own[key] === english[key]);
      expect(same.sort(), tag).toEqual(SAME_AS_ENGLISH[tag]!.filter((key) => key in english).sort());
      for (const [key, value] of Object.entries(own)) expect(value.trim(), `${tag} ${key}`).not.toBe('');
    }
  });

  it('say no word of a paid grade, in any language', () => {
    for (const tag of LOCALES) {
      const text = Object.values(words(part, tag)).join('\n');
      expect(bannedHitsIn(text), tag).toEqual([]);
      expect(tieringHitsIn(text), tag).toEqual([]);
    }
  });
});

describe('the manifest', () => {
  it('says no word of a paid grade', () => {
    const text = read(join(ROOT, 'manifest.json'));
    expect(bannedHitsIn(text)).toEqual([]);
    expect(tieringHitsIn(text)).toEqual([]);
  });
});
