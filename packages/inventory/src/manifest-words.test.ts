/**
 * THE MANIFEST'S WORDS, IN EIGHT LANGUAGES.
 *
 * The manifest is where a reader's screen gets a table's name, a column's
 * heading, a status, a button, a card's title and an email's sentences — and
 * Adminium reads each for the reader's own language tag, exactly, falling
 * back to English. So every text is there eight times or it is English to
 * somebody. The labels' other languages are changed in
 * `translations/manifest/<tag>.json`, keyed by their English, and the build
 * writes them into the manifest (`scripts/words/sync.mjs`). This suite holds
 * the manifest to that folder, its English to `src/i18n/labels.ts`, and the
 * folder to the rules a translation has to keep.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// @ts-expect-error — a build script, plain JavaScript with no types of its own.
import { labelMaps } from '../../../scripts/words/manifest-words.mjs';
// @ts-expect-error — a build script, plain JavaScript with no types of its own.
import { manifestState } from '../../../scripts/words/sync.mjs';
import manifest from '../manifest.json' with { type: 'json' };
import index from '../translations/index.json' with { type: 'json' };
import { COLUMNS, TABLES, VALUES } from './i18n/labels.ts';
import { bannedHitsIn } from './testing/lexicon.ts';

type Words = Record<string, string>;
const PACKAGE = fileURLToPath(new URL('..', import.meta.url));
const TAGS = index.languages;
const OTHERS = TAGS.slice(1);
const folder = Object.fromEntries(TAGS.map((tag) => [tag, JSON.parse(readFileSync(`${PACKAGE}translations/manifest/${tag}.json`, 'utf8')) as Words]));
/** The second word a language keeps for one English, where the manifest uses two (`manifest.split.json`). */
const split = JSON.parse(readFileSync(`${PACKAGE}manifest.split.json`, 'utf8')) as Record<string, Record<string, string[]>>;
const english = new Set((labelMaps(manifest) as Words[]).map((map) => map['en-US']!));

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Every map of languages in the manifest, with where it stands. */
function maps(node: unknown, path: string, out: [string, Words][] = []): [string, Words][] {
  if (Array.isArray(node)) node.forEach((entry, n) => maps(entry, `${path}[${String(n)}]`, out));
  else if (isRecord(node)) {
    if (typeof node['en-US'] === 'string') out.push([path, node as Words]);
    else for (const [key, value] of Object.entries(node)) maps(value, `${path}.${key}`, out);
  }
  return out;
}
const placeholders = (text: string): string[] => [...text.matchAll(/\{\{[^}]*\}\}|\{[a-z]+\}/g)].map((found) => found[0]).sort();
/** Each word a language says for one English: the folder's, and any second one the manifest keeps. */
const said = (tag: string): [string, string][] => Object.entries(folder[tag]!).flatMap(([key, word]) => [[key, word] as [string, string], ...(split[key]?.[tag] ?? []).map((other) => [key, other] as [string, string])]);

describe('the manifest\'s words', () => {
  it('says what translations/manifest says (run `npm run build`, or `node ../../scripts/words/sync.mjs`, when behind)', () => {
    // An Adminium that does not read the folder yet reads these labels, so the two never differ.
    const { now, next } = manifestState(PACKAGE) as { now: string; next: string };
    expect(now === next, 'manifest.json is behind translations/manifest').toBe(true);
  });

  it('every text said in several languages is said in all eight', () => {
    const found = maps(manifest, '');
    expect(found.length).toBeGreaterThan(600);
    for (const [path, words] of found) expect(Object.keys(words), path).toEqual(TAGS);
  });

  it('every table, column and choice has a name, and no name is written for one that is not there', () => {
    const tables = manifest.requiredSchema.tables as unknown as { ref: string; label?: Words; labelPlural?: Words; columns: { ref: string; role?: string; type: string; enum?: string[]; label?: Words; rules?: { enumLabels?: { labels: Record<string, Words> } } }[] }[];
    const used = new Set<string>();
    for (const table of tables) {
      expect(table.label?.['en-US'], table.ref).toBe(TABLES[table.ref]?.[0]);
      expect(table.labelPlural?.['en-US'], table.ref).toBe(TABLES[table.ref]?.[1]);
      for (const column of table.columns) {
        if (column.role === 'pk') continue;
        const own = `${table.ref}.${column.ref}`;
        used.add(COLUMNS[own] === undefined ? column.ref : own);
        expect(column.label?.['en-US'], own).toBe(COLUMNS[own] ?? COLUMNS[column.ref]);
        for (const value of column.enum ?? []) {
          const mine = `${own}.${value}`;
          used.add(VALUES[mine] === undefined ? `${column.ref}.${value}` : mine);
          expect(column.rules?.enumLabels?.labels[value]?.['en-US'], mine).toBe(VALUES[mine] ?? VALUES[`${column.ref}.${value}`]);
        }
      }
    }
    expect(Object.keys(TABLES).sort()).toEqual(tables.map((table) => table.ref).sort());
    // A name nobody reads is a name that drifts: each entry of the two lists is some column's or some choice's.
    expect([...Object.keys(COLUMNS), ...Object.keys(VALUES)].filter((key) => !used.has(key))).toEqual([]);
  });

  it('a page, a card and a toolbar link carry their other languages beside the English', () => {
    const pages = manifest.pages as unknown as { ref: string; title: { fallback: string }; titles?: Words; config?: { layout?: { toolbar?: { links?: { label: string; labels?: Words }[] }; items?: { config: Record<string, unknown> }[] } } }[];
    for (const page of pages) {
      expect(page.titles?.['en-US'], page.ref).toBe(page.title.fallback);
      for (const link of page.config?.layout?.toolbar?.links ?? []) expect(link.labels?.['en-US'], link.label).toBe(link.label);
      for (const item of page.config?.layout?.items ?? []) {
        const config = item.config;
        for (const [plain, many] of [['title', 'titles'], ['subtitle', 'subtitles'], ['metricLabel', 'metricLabels']] as const) {
          if (typeof config[plain] === 'string') expect((config[many] as Words | undefined)?.['en-US'], `${page.ref} ${String(config[plain])}`).toBe(config[plain]);
        }
        const empty = config['emptyState'] as { titleKey?: string; titles?: Words } | undefined;
        if (empty?.titleKey !== undefined) expect(empty.titles?.['en-US']).toBe(empty.titleKey);
      }
    }
  });

  it('an email is written in all eight, with the same blocks and the same placeholders', () => {
    const templates = manifest.emailTemplates as unknown as { key: string; locales: Record<string, { subject: string; blocks: { block: string; data: Record<string, unknown> }[] }> }[];
    expect(templates.length).toBe(2);
    for (const template of templates) {
      expect(Object.keys(template.locales), template.key).toEqual(TAGS);
      const english = template.locales['en-US']!;
      for (const tag of OTHERS) {
        const other = template.locales[tag]!;
        expect(other.blocks.map((block) => block.block), `${template.key} ${tag}`).toEqual(english.blocks.map((block) => block.block));
        expect(placeholders(JSON.stringify(other)), `${template.key} ${tag}`).toEqual(placeholders(JSON.stringify(english)));
        expect(other.subject, `${template.key} ${tag}`).not.toBe(english.subject);
      }
    }
  });
});

describe('translations/manifest', () => {
  it.each(TAGS)('%s says every label of the manifest, and nothing else', (tag) => {
    expect(Object.keys(folder[tag]!).sort()).toEqual([...english].sort());
  });

  it('keeps a second word only where the manifest uses one', () => {
    for (const [key, byTag] of Object.entries(split)) {
      expect(english.has(key), key).toBe(true);
      for (const tag of Object.keys(byTag)) expect(OTHERS, `${key} ${tag}`).toContain(tag);
    }
  });

  it.each(OTHERS)('%s keeps every placeholder as it is written', (tag) => {
    for (const [key, word] of said(tag)) expect(placeholders(word), `${tag} ${key}`).toEqual(placeholders(key));
  });

  it.each(OTHERS)('%s holds no word the release sweep refuses', (tag) => {
    const hits = said(tag).flatMap(([key, word]) => bannedHitsIn(word).map((hit) => `${key} → ${word} (${hit.word})`));
    expect(hits).toEqual([]);
  });

  it.each(OTHERS)('%s says a label in about the room the English takes', (tag) => {
    // A column heading three times the English breaks a list's layout; a sentence may run longer.
    const wide = tag.startsWith('zh') || tag === 'ar-EG' ? 1.6 : 2.6;
    const labels = said(tag).filter(([key]) => key.length <= 24 && !/[.?!]$/.test(key));
    const long = labels.filter(([key, word]) => word.length > Math.max(20, key.length * wide + 8));
    expect(long.map(([key, word]) => `${key} → ${word}`)).toEqual([]);
  });

  it('none of the seven is English left in place, but for the few words that are the same', () => {
    for (const tag of OTHERS) {
      const same = Object.entries(folder[tag]!).filter(([key, word]) => word === key);
      expect(same.length, `${tag}: ${same.map(([key]) => key).slice(0, 12).join(' · ')}`).toBeLessThan(18);
    }
  });
});
