/**
 * THE BUILT BYTES, READ BACK: what ships is `dist/pages/media.js`, so this
 * builds it for real and reads it as a release and a browser would.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { beforeAll, describe, expect, it } from 'vitest';

import { BUILT_FILES, OUTPUT } from '../vite.config.ts';
import { buildForReal, DIST, ROOT } from './testing/build.ts';
import { bannedHitsIn, tieringHitsIn } from './testing/lexicon.ts';
import GERMAN from '../translations/staff/de-DE.json' with { type: 'json' };
import CHINESE from '../translations/staff/zh-TW.json' with { type: 'json' };

/** The page and eight languages of its words. */
const PAGE_MAX_BYTES = 120 * 1024;

const files = (dir = DIST): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? files(full) : [full];
  });

beforeAll(() => buildForReal(), 180_000);

describe('dist/', () => {
  it('holds the one file the build writes, and nothing else', () => {
    expect(files().map((file) => relative(ROOT, file)).sort()).toEqual([...BUILT_FILES].sort());
  });
});

describe('the page', () => {
  const bytes = (): string => readFileSync(join(ROOT, OUTPUT.pages.media), 'utf8');

  it('imports nothing (the host is read through the shims), with no sourcemap, under its size', () => {
    expect([...bytes().matchAll(/\bfrom\s*['"]([^'"\n]+)['"]/g)].map((m) => m[1])).toEqual([]);
    expect(bytes()).not.toMatch(/\bimport\s*\(/);
    expect(bytes()).not.toContain('sourceMappingURL');
    expect(bytes().length).toBeLessThan(PAGE_MAX_BYTES);
  });

  it('exports the page as its default, as the dashboard loads it', () => {
    expect(bytes()).toMatch(/export\s*\{[^}]*\bas default\b/);
  });

  it('carries every language of its words, and no test code', () => {
    expect(bytes()).toContain(GERMAN['media.emptyTitle']);
    expect(bytes()).toContain(CHINESE['media.emptyTitle']);
    for (const never of ['vitest', 'testing-library', 'resetWorld']) expect(bytes(), never).not.toContain(never);
  });
});

describe('the release word sweep, over every byte that ships', () => {
  const shipped = (): { name: string; bytes: string }[] => [
    ...BUILT_FILES.map((file) => ({ name: file, bytes: readFileSync(join(ROOT, file), 'utf8') })),
    { name: 'manifest.json', bytes: readFileSync(join(ROOT, 'manifest.json'), 'utf8') },
  ];

  it('holds no word of a paid grade', () => {
    const offenders: string[] = [];
    for (const { name, bytes } of shipped()) for (const { word, at } of bannedHitsIn(bytes)) offenders.push(`${name} · "${word}" · …${bytes.slice(Math.max(0, at - 60), at + 60)}…`);
    expect(offenders).toEqual([]);
  });

  it('matches no language’s pattern for a paid grade', () => {
    const offenders: string[] = [];
    for (const { name, bytes } of shipped()) for (const { pattern, at } of tieringHitsIn(bytes)) offenders.push(`${name} · /${pattern}/ · …${bytes.slice(Math.max(0, at - 60), at + 60)}…`);
    expect(offenders).toEqual([]);
  });
});
