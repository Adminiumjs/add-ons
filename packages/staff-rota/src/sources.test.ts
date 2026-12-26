/**
 * THE SOURCES, READ AS TEXT.
 *
 * What ships is built from these files, and the words in them reach an
 * operator's screen through the manifest. This suite reads them the way the
 * release sweep reads the built bytes: no banned word, no company named, no
 * address called, no clock read in the file that decides, and no raw control
 * character that would make a file invisible to every other scan.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

import { impuritiesIn, offendingAddresses, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';

import manifest from '../manifest.json' with { type: 'json' };
import { COMPANY_MARKS, INERT_ORIGINS, NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import { bareNamesIn, marksIn } from './testing/fixed-words.ts';
import { bannedHitsIn } from './testing/lexicon.ts';

const SRC = new URL('.', import.meta.url).pathname;
const ROOT = join(SRC, '..');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

const read = (file: string) => readFileSync(file, 'utf8');
const ALL = walk(SRC).filter((file) => /\.(ts|tsx)$/.test(file));
/** Neither a test's own helper nor the runs against a real server is built into anything. */
const SHIPPED = ALL.filter((file) => !file.includes('.test.') && !file.includes(`${'testing'}/`) && !file.includes('/contract/'));
/** The files whose code is compiled into the file that decides: its entry, and the folders it is built from. */
const DECIDING = ['ledger/', 'shared/'];
const SERVER = SHIPPED.filter((file) => relative(SRC, file) === 'server.ts' || DECIDING.some((folder) => relative(SRC, file).startsWith(folder)));

describe('the sources carry nothing that may not ship', () => {
  it('finds the sources it is about to read', () => {
    // A walk that finds nothing asserts nothing, loudly green.
    expect(SHIPPED.length).toBeGreaterThan(1);
    expect(SERVER.length).toBeGreaterThan(0);
  });

  it('uses no banned word, in the sources or in the manifest', () => {
    for (const file of [...SHIPPED, join(ROOT, 'manifest.json')]) {
      const hits = bannedHitsIn(read(file));
      const shown = hits
        .slice(0, 5)
        .map((hit) => `${hit.word} at ${String(hit.at)}`)
        .join(', ');
      expect(hits, `${relative(ROOT, file)}: ${shown}`).toEqual([]);
    }
  });

  it('uses no raw directional control characters', () => {
    /*
     * The gate that protects every other scan in this file: one raw control
     * byte makes a file `data` to a text search, which then matches nothing in
     * it and exits clean.
     */
    const offences = SHIPPED.flatMap((file) => rawControlOffences(file, read(file)));
    expect(offences, RAW_CONTROL_EXPLANATION).toEqual([]);
  });

  it('calls no address', () => {
    expect(INERT_ORIGINS.map((one) => one.origin)).toEqual(['https://github.com']);
    // The publisher's own address is written into the manifest and is called by nothing.
    for (const file of SHIPPED.filter((one) => !one.endsWith('/manifest/index.ts'))) {
      expect(offendingAddresses(read(file), INERT_ORIGINS), relative(ROOT, file)).toEqual([]);
    }
  });

  it('reads no clock and mints nothing random in the file that decides', () => {
    for (const file of SERVER) {
      const code = read(file)
        .replace(/\/\*[\s\S]*?\*\//g, ' ')
        .replace(/\/\/[^\n]*/g, ' ');
      expect(impuritiesIn(code), relative(ROOT, file)).toEqual([]);
    }
  });
});

describe('what stands between the words comes from the language', () => {
  /** The screens; not their styles, and not the file that writes the marks down once for every language. */
  const SCREENS = SHIPPED.filter((file) => relative(SRC, file).startsWith('pages/') && !file.endsWith('look.tsx') && !file.endsWith('shared/marks.ts'));
  /** "Paul W.", the short form of a name, is the same in every language; and a list that somebody brings is read with the marks of all of them. */
  const NOT_SHOWN = ['pages/setup/names.ts', 'pages/setup/bring.ts'];

  it('no quotation mark, colon, comma or arrow is written in the code of a screen', () => {
    expect(SCREENS.length).toBeGreaterThan(40);
    const found = SCREENS.filter((file) => !NOT_SHOWN.includes(relative(SRC, file))).flatMap((file) => marksIn(file, read(file)).map((one) => `${relative(SRC, file)}:${String(one.line)} ${one.text}`));
    expect(found, 'take it from src/pages/shared/marks.ts').toEqual([]);
  });

  it('a name stands in a piece of its own, so that its point stays on its side in Arabic', () => {
    const found = SCREENS.flatMap((file) => bareNamesIn(file, read(file)).map((one) => `${relative(SRC, file)}:${String(one.line)} ${one.text}`));
    expect(found, 'put it into <bdi>').toEqual([]);
  });

  it('and finds them where they are', () => {
    const marks = (code: string): number => marksIn('one.tsx', `const a = <p>${code}</p>;`).length;
    for (const code of ['“{x}”', '{a}, {b}', '{a}: <b>{b}</b>', '{`${a}, ${b}`}', "{list.join(', ')}", '{a} → {b}', "{`${a}.`}"]) expect(marks(code), code).toBeGreaterThan(0);
    for (const code of ["{t('week.x', 'One, two: “three”')}", '{`${h}:${m}`}', '{a} · {b}', '{a}–{b}']) expect(marks(code), code).toBe(0);
    expect(bareNamesIn('one.tsx', 'const a = <b>{who === null ? null : member.name}</b>;')).toHaveLength(1);
    expect(bareNamesIn('one.tsx', 'const a = `${member.name} ${day}`;')).toHaveLength(1);
    expect(bareNamesIn('one.tsx', 'const a = <b><bdi>{member.name}</bdi></b>;')).toEqual([]);
  });
});

describe('there is nothing to keep out of a browser, and no company to name', () => {
  it('declares no secret, because the manifest declares none', () => {
    expect(NEVER_IN_A_BROWSER).toEqual([]);
    expect(manifest.addOn.connect.kind).toBe('none');
  });

  it('names no company', () => {
    expect(COMPANY_MARKS).toEqual([]);
  });
});
