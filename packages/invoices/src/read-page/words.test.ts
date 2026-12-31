import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// @ts-expect-error: a build script, plain JavaScript with no types of its own.
import { gather, render, TARGET } from '../../scripts/page-strings.mjs';
import { CSS } from './look.tsx';
import { WORDS } from './messages.ts';

const HERE = new URL('.', import.meta.url).pathname;
const SCREENS = readdirSync(HERE).filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.')).map((file) => [file, readFileSync(join(HERE, file), 'utf8')] as const);

/** The names a sentence takes; a plural's branches are the sentence's own words. */
const names = (sentence: string): string[] => [...new Set([...sentence.matchAll(/\{(\w+)[,}]/g)].map((match) => match[1]!))].sort();

describe("the page's words", () => {
  const english = (gather as () => { read: Record<string, string> })().read;

  it('are the sentences written in the page, and the English file is not behind them', () => {
    expect(readFileSync(TARGET as string, 'utf8')).toBe((render as () => string)());
  });

  it('are never looked up by a key put together while the page runs', () => {
    for (const [file, code] of SCREENS) expect(code, file).not.toMatch(/\bt\(\s*[^'\s)]/);
  });

  it('are there in eight languages, each with the names the English sentence takes', () => {
    expect(Object.keys(WORDS).sort()).toEqual(['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW']);
    for (const [tag, words] of Object.entries(WORDS)) {
      expect(Object.keys(words).sort(), tag).toEqual(Object.keys(english).sort());
      for (const [key, sentence] of Object.entries(words)) {
        expect(names(sentence), `${tag} · ${key}`).toEqual(names(english[key]!));
        // A typed apostrophe opens a quoted stretch, and would swallow the name after it.
        expect(sentence, `${tag} · ${key}`).not.toContain("'");
        expect(sentence.trim(), `${tag} · ${key}`).not.toBe('');
        if (!sentence.includes(', plural,')) continue;
        for (const form of new Intl.PluralRules(tag).resolvedOptions().pluralCategories) if (form !== 'many' || tag === 'ar-EG') expect(sentence, `${tag} · ${key}`).toContain(`${form} {`);
      }
    }
  });
});

describe("the page's looks", () => {
  it('bring every class they use along, for the dashboard has none of them', () => {
    for (const [file, code] of SCREENS)
      for (const [, names] of code.matchAll(/className="([^"]+)"/g))
        for (const name of names!.split(/\s+/)) expect(CSS, `${file} · ${name}`).toContain(name === 'end' || name === 'wide' || name === 'grow' ? `.${name}` : `.rei`);
    const used = new Set(SCREENS.flatMap(([, code]) => [...code.matchAll(/\brei-[a-z]+/g)].map((match) => match[0])));
    for (const name of used) expect(CSS, name).toContain(name);
  });
});
