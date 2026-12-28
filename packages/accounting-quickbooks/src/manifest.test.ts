/** WHAT THE PACKAGE PROMISES, read from its manifest, its words and its sources. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { impuritiesIn, offendingAddresses, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';
import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { COMPANY_MARKS, INERT_ORIGINS, NEVER_IN_A_BROWSER } from './add-on-facts.ts';
import { QUICKBOOKS } from './service.ts';
import { API, QUICKBOOKS_KEY } from './wire.ts';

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
    expect(accessUrl).toMatch(/^https:\/\/[a-z0-9.]+\.intuit\.com\//);
    const result = validateManifest({ ...manifest, addOn: { ...manifest.addOn, connect } });
    expect(result.ok ? [] : result.issues.map((issue) => String(issue.path))).toEqual([]);
  });
  it('provides the books from the file the build writes, and the four pages in every language', () => {
    expect(manifest.addOn.provides).toEqual([{ contract: 'accounting-provider', version: 1, server: 'dist/server.js' }]);
    expect(manifest.addOn.pages.map((page) => page.ref)).toEqual(['start', 'documents', 'matching', 'switches'].map((page) => `${QUICKBOOKS.key}-${page}`));
    for (const page of manifest.addOn.pages) expect(Object.keys(page.titles).sort(), page.ref).toEqual(LOCALES);
    expect([manifest.key, QUICKBOOKS.key]).toEqual([QUICKBOOKS_KEY, QUICKBOOKS_KEY]);
  });
  it('asks for the books and for who signed in, and takes the company from the sign-in', () => {
    expect(manifest.addOn.connect.scopes).toEqual(['openid', 'com.intuit.quickbooks.accounting']);
    expect(manifest.addOn.connect.requiredScopes).toEqual(['com.intuit.quickbooks.accounting']);
    expect(manifest.addOn.connect.identity.subject).toBe('realmid');
  });
  it('reaches Intuit\'s four hosts and nothing else, and no practice company', () => {
    const { allow } = manifest.addOn.network;
    expect(allow).toEqual(['appcenter.intuit.com', 'oauth.platform.intuit.com', 'developer.api.intuit.com', 'quickbooks.api.intuit.com']);
    expect(API).toBe('https://quickbooks.api.intuit.com');
    const { authorizeUrl, tokenUrl, revokeUrl } = manifest.addOn.connect;
    for (const host of [API, authorizeUrl, tokenUrl, revokeUrl].map((url) => new URL(url).host)) expect(allow).toContain(host);
    expect(manifest.addOn.publicSettings).toEqual([]);
  });
  it('names two marks, and holds no secret', () => {
    expect(COMPANY_MARKS.map((one) => one.mark)).toEqual(['QuickBooks', 'Intuit']);
    expect(NEVER_IN_A_BROWSER).toEqual([]);
  });
});

describe('the sources', () => {
  it('carry no raw control byte', () => {
    const files = [...walk(SRC), ...walk(join(ROOT, 'translations'))].filter((file) => /\.(ts|tsx|json)$/.test(file));
    expect(files.flatMap((file) => rawControlOffences(file, read(file))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });
  it('talk to QuickBooks without a clock, dice, a network of their own or a Node module', () => {
    expect(SERVER.length).toBeGreaterThan(8);
    for (const file of SERVER) {
      expect(impuritiesIn(code(file)), relative(ROOT, file)).toEqual([]);
      expect(/\bfetch\(|from 'node:|console\./.test(code(file)), relative(ROOT, file)).toBe(false);
    }
  });
  it('name no address but Intuit\'s and the pages a person opens', () => {
    const called = manifest.addOn.network.allow.map((host) => ({ origin: `https://${host}`, why: 'Called by the server half.' }));
    for (const file of SHIPPED) expect(offendingAddresses(read(file), [...INERT_ORIGINS, ...called]), relative(ROOT, file)).toEqual([]);
  });
});
