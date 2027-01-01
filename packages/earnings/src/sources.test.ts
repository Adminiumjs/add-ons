/**
 * The sources carry nothing that may not ship: no banned word, no raw
 * directional control character, no address, and — in the file that decides —
 * no clock and nothing random.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { impuritiesIn, offendingAddresses, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';

import { COMPANY_MARKS, INERT_ORIGINS, NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import manifest from '../manifest.json' with { type: 'json' };
import { bannedHitsIn, manifestToSweep } from './testing/lexicon.ts';

const SRC = new URL('.', import.meta.url).pathname;
const ROOT = join(SRC, '..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const read = (file: string) => readFileSync(file, 'utf8');
const SHIPPED = walk(SRC).filter((file) => /\.(ts|tsx)$/.test(file) && !file.includes('.test.') && !file.includes(`${'testing'}/`) && !file.endsWith('cases.ts'));
const DECIDING = SHIPPED.filter((file) => ['server.ts', 'rows.ts', 'decimals.ts'].includes(relative(SRC, file)));

describe('the sources carry nothing that may not ship', () => {
  it('finds the sources it is about to read', () => {
    expect(DECIDING.length).toBe(3);
  });

  it('uses no banned word, in the sources, the manifest or the readme', () => {
    for (const file of [...SHIPPED, join(ROOT, 'README.md')]) {
      expect(bannedHitsIn(read(file)), relative(ROOT, file)).toEqual([]);
    }
    expect(bannedHitsIn(manifestToSweep(manifest)), 'manifest.json').toEqual([]);
  });

  it('uses no raw directional control characters', () => {
    expect(SHIPPED.flatMap((file) => rawControlOffences(file, read(file))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });

  it('calls no address, hides nothing and names no company', () => {
    expect([INERT_ORIGINS, NEVER_IN_A_BROWSER, COMPANY_MARKS]).toEqual([[], [], []]);
    for (const file of SHIPPED) expect(offendingAddresses(read(file), INERT_ORIGINS), relative(ROOT, file)).toEqual([]);
  });

  it('reads no clock and mints nothing random in the file that decides', () => {
    for (const file of DECIDING) {
      const code = read(file)
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/[^\n]*/g, ' ');
      expect(impuritiesIn(code), relative(ROOT, file)).toEqual([]);
    }
  });
});
