/** WHAT THE PACKAGE PROMISES, read from its manifest, its words and its sources. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { validateManifest } from '@adminiumjs/manifest';
import { impuritiesIn, offendingAddresses, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { BUILT_FILES, OUTPUT } from '../vite.config.ts';
import { COMPANY_MARKS, INERT_ORIGINS, NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import { DATEV_WORDS } from './screens/words.ts';
import { DATEV } from './screens/service.ts';

const SRC = new URL('.', import.meta.url).pathname;
const ROOT = join(SRC, '..');
const LOCALES = ['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW'];
const walk = (dir: string): string[] => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const read = (file: string): string => readFileSync(file, 'utf8');
const code = (file: string): string => read(file).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
const SHIPPED = walk(SRC).filter((file) => /\.tsx?$/.test(file) && !file.includes('.test.') && !/\/(testing|contract)\//.test(file));
/** What the server loads. */
const SERVER = ['contract.ts', 'charts.ts', 'settings.ts', 'table.ts', 'writer.ts', 'server.ts'].map((name) => join(SRC, name));

describe('the manifest', () => {
  it('has one thing the released validator does not know yet: the contract of the files', () => {
    const result = validateManifest(manifest);
    expect(result.ok ? [] : result.issues.map((issue) => String(issue.path))).toEqual(['addOn.provides.0.contract']);
  });

  it('provides accounting-file@1 from the file the build writes, and the five pages', () => {
    expect(manifest.addOn.provides).toEqual([{ contract: 'accounting-file', version: 1, server: OUTPUT.server }]);
    expect(manifest.addOn.pages.map((page) => page.client)).toEqual([...OUTPUT.pages]);
    expect(manifest.addOn.pages.map((page) => page.ref)).toEqual(['start', 'documents', 'matching', 'switches', 'files'].map((page) => `${DATEV.key}-${page}`));
    expect([...BUILT_FILES]).toEqual([OUTPUT.server, ...manifest.addOn.pages.map((page) => page.client)]);
    for (const page of manifest.addOn.pages) expect(Object.keys(page.titles).sort(), page.ref).toEqual(LOCALES);
  });

  it('may reach nothing, signs in nowhere, and shows nothing to the public', () => {
    expect(manifest.addOn).not.toHaveProperty('network');
    expect(manifest.addOn.connect).toEqual({ kind: 'none' });
    expect(manifest.addOn.publicSettings).toEqual([]);
    expect(manifest.capabilities).toEqual([]);
  });

  it('chooses no number beforehand that only the adviser can know', () => {
    expect(manifest.settings.map((one) => one.key)).toEqual(['adviser_number', 'client_number', 'account_digits', 'chart', 'year_month', 'first_day', 'day_account', 'customers_account', 'agreed_accounts']);
    for (const setting of manifest.settings) expect(setting, setting.key).not.toHaveProperty('default');
  });

  it('names one mark, and holds no address and no secret', () => {
    expect(COMPANY_MARKS.map((one) => one.mark)).toEqual(['DATEV']);
    expect([...INERT_ORIGINS, ...NEVER_IN_A_BROWSER]).toEqual([]);
  });
});

describe('the words', () => {
  it('are there in all eight languages, the same ones, and none is empty', () => {
    expect(Object.keys(DATEV_WORDS).sort()).toEqual(LOCALES);
    const english = Object.keys(DATEV_WORDS['en-US']!).sort();
    for (const [tag, words] of Object.entries(DATEV_WORDS)) {
      expect(Object.keys(words).sort(), tag).toEqual(english);
      expect(Object.entries(words).filter(([, text]) => text.trim() === ''), tag).toEqual([]);
    }
  });

  it('take the same values in every language', () => {
    const slots = (text: string): string[] => [...new Set([...text.matchAll(/\{([a-z])[},]/g)].map((one) => one[1]!))].sort();
    for (const [tag, words] of Object.entries(DATEV_WORDS))
      for (const [key, text] of Object.entries(words)) expect(slots(text), `${tag} ${key}`).toEqual(slots(DATEV_WORDS['en-US']![key as 'title']));
  });
});

describe('the sources', () => {
  it('carry no raw control byte', () => {
    const files = [...walk(SRC), ...walk(join(ROOT, 'translations'))].filter((file) => /\.(ts|tsx|json)$/.test(file));
    expect(files.flatMap((file) => rawControlOffences(file, read(file))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });

  it('write a file without a clock, dice, the network or a Node module', () => {
    for (const file of SERVER) {
      const text = code(file);
      expect(impuritiesIn(text), relative(ROOT, file)).toEqual([]);
      expect(/\bfetch\(|from 'node:/.test(text), relative(ROOT, file)).toBe(false);
    }
  });

  it('name no address at all', () => {
    for (const file of SHIPPED) expect(offendingAddresses(read(file), INERT_ORIGINS), relative(ROOT, file)).toEqual([]);
  });
});
