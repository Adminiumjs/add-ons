/** THE BUILT BYTES, READ BACK: every file the manifest names and no other, each of the kind Adminium can run. */
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { impuritiesIn } from '@adminium/add-on-host/testing';

import manifest from '../manifest.json' with { type: 'json' };
import translations from '../translations/index.json' with { type: 'json' };
import { BUILT_FILES } from '../vite.config.ts';
import { buildForReal, buildTranslated, DIST } from './testing/build.ts';
import { bannedHitsIn } from './testing/lexicon.ts';
import { builtProvider, builtServer, FILE_MAX_BYTES } from './testing/vm.ts';

/** What a screen may weigh, languages and all: a phone at the back door loads it on a weak signal. */
const PAGE_MAX_BYTES = 260_000;
/** How many languages Adminium speaks. */
const LANGUAGES = 8;

const built = (dir = DIST): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? built(path) : [path];
  });
const codeOf = (bytes: string): string => bytes.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');

beforeAll(() => {
  buildForReal();
}, 180_000);

describe('the build writes what the manifest promises', () => {
  it('a file for every entry the manifest names, and no other', () => {
    const named = [...manifest.addOn.provides.map((one) => one.server), ...manifest.addOn.pages.map((one) => one.client)];
    expect([...named].sort()).toEqual([...BUILT_FILES].sort());
    for (const path of named) expect(existsSync(join(DIST, '..', path)), path).toBe(true);
    expect(built().map((file) => `dist/${relative(DIST, file)}`).sort()).toEqual([...BUILT_FILES].sort());
  });

  it('no banned word in what ships', () => {
    for (const file of built()) expect(bannedHitsIn(readFileSync(file, 'utf8')).slice(0, 3), relative(DIST, file)).toEqual([]);
  });

  it('a screen is one file with everything in it but the host, and keeps nothing in the browser', () => {
    for (const { client } of manifest.addOn.pages) {
      const code = codeOf(readFileSync(join(DIST, '..', client), 'utf8'));
      expect(code, client).not.toMatch(/^\s*import\s[^;]*\bfrom\b|^\s*import\s*['"]|\bimport\s*\(/m);
      expect(code, client).not.toMatch(/sessionStorage|document\.cookie/);
      expect(statSync(join(DIST, '..', client)).size, client).toBeLessThan(PAGE_MAX_BYTES);
      expect(code, client).not.toMatch(/\n {2,}\S/);
    }
  });

  it('a screen still is small enough in eight languages: those not written yet are made up, each as long as the longest there is', () => {
    const missing = LANGUAGES - translations.languages.length;
    // With all of them written, the sizes above are the whole truth.
    if (missing <= 0) return;
    const folder = mkdtempSync(join(tmpdir(), 'staff-rota-'));
    try {
      buildTranslated(folder, missing);
      for (const { client } of manifest.addOn.pages) {
        const [now, then] = [join(DIST, '..', client), join(folder, client.slice('dist/'.length))].map((path) => statSync(path).size);
        expect(then, client).toBeGreaterThan(now!);
        expect(then, client).toBeLessThan(PAGE_MAX_BYTES);
      }
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});

describe('the file that decides', () => {
  it('is a classic script that asks for nothing and reads no clock', () => {
    const code = codeOf(builtServer());
    expect(code).toContain('module.exports');
    expect(code).not.toMatch(/\brequire\s*\(|\bimport\s*[({'"]|^\s*export\s/m);
    expect(impuritiesIn(code)).toEqual([]);
    expect(Buffer.byteLength(builtServer())).toBeLessThanOrEqual(FILE_MAX_BYTES);
  });

  it('answers in the bare context, and an action nobody declared is a fault', () => {
    const input = { contract: 'posting-rows@1', phase: 'post', mode: 'save', reads: {}, settings: {}, lines: [], source: { table: 'taps', row: '1' }, now: '2026-12-14T08:00:00.000Z', zone: 'Europe/Berlin' };
    expect(() => builtProvider().rows({ ...input, ledger: 'hours', action: 'pay' } as never)).toThrow('no such action');
    // A tap answers even when nothing it was given makes sense.
    expect(builtProvider().rows({ ...input, ledger: 'hours', action: 'tap' } as never)).toEqual({ rows: [] });
  });
});
