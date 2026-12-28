/** WHAT THE PACKAGE PROMISES, read from its manifest, its words and its sources. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { impuritiesIn, offendingAddresses, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';
import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { COMPANY_MARKS, INERT_ORIGINS, NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import { XERO } from './service.ts';
import { API, CONNECTIONS, XERO_KEY } from './wire.ts';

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
const SERVER = SHIPPED.filter((file) => file.endsWith('.ts') && !/(service|add-on-facts)\.ts$/.test(file));

describe('the manifest', () => {
  it('is one the released validator takes, but for `accessUrl`, which comes with its floor', () => {
    const { accessUrl, ...connect } = manifest.addOn.connect;
    expect(accessUrl).toMatch(/^https:\/\/[a-z0-9.]+\.xero\.com\//);
    const result = validateManifest({ ...manifest, addOn: { ...manifest.addOn, connect } });
    expect(result.ok ? [] : result.issues.map((issue) => String(issue.path))).toEqual([]);
  });
  it('provides the books from the file the build writes, and the four pages in every language', () => {
    expect(manifest.addOn.provides).toEqual([{ contract: 'accounting-provider', version: 1, server: 'dist/server.js' }]);
    expect(manifest.addOn.pages.map((page) => page.ref)).toEqual(['start', 'documents', 'matching', 'switches'].map((page) => `${XERO.key}-${page}`));
    for (const page of manifest.addOn.pages) expect(Object.keys(page.titles).sort(), page.ref).toEqual(LOCALES);
    expect([manifest.key, XERO.key]).toEqual([XERO_KEY, XERO_KEY]);
  });
  it('asks for the fewest rights: no reports, no bank lines, no writing of settings', () => {
    expect(manifest.addOn.connect.scopes).toEqual(['openid', 'email', 'offline_access', 'accounting.invoices', 'accounting.payments', 'accounting.contacts', 'accounting.settings.read']);
    expect(manifest.addOn.connect.requiredScopes).toEqual(manifest.addOn.connect.scopes.slice(3));
  });
  it('reaches Xero\'s three hosts and nothing else', () => {
    expect(manifest.addOn.network.allow).toEqual(['login.xero.com', 'identity.xero.com', 'api.xero.com']);
    for (const url of [API, CONNECTIONS, manifest.addOn.connect.authorizeUrl, manifest.addOn.connect.tokenUrl, manifest.addOn.connect.revokeUrl]) expect(manifest.addOn.network.allow).toContain(new URL(url).host);
    expect(manifest.addOn.publicSettings).toEqual([]);
  });
  it('names one mark, and holds no secret', () => {
    expect(COMPANY_MARKS.map((one) => one.mark)).toEqual(['Xero']);
    expect(NEVER_IN_A_BROWSER).toEqual([]);
  });
});

describe('the sources', () => {
  it('carry no raw control byte', () => {
    const files = [...walk(SRC), ...walk(join(ROOT, 'translations'))].filter((file) => /\.(ts|tsx|json)$/.test(file));
    expect(files.flatMap((file) => rawControlOffences(file, read(file))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });
  it('talk to Xero without a clock, dice, a network of their own or a Node module', () => {
    expect(SERVER.length).toBeGreaterThan(8);
    for (const file of SERVER) {
      expect(impuritiesIn(code(file)), relative(ROOT, file)).toEqual([]);
      expect(/\bfetch\(|from 'node:|console\./.test(code(file)), relative(ROOT, file)).toBe(false);
    }
  });
  it('name no address but Xero\'s and the pages a person opens', () => {
    const called = manifest.addOn.network.allow.map((host) => ({ origin: `https://${host}`, why: 'Called by the server half.' }));
    for (const file of SHIPPED) expect(offendingAddresses(read(file), [...INERT_ORIGINS, ...called]), relative(ROOT, file)).toEqual([]);
  });
});
