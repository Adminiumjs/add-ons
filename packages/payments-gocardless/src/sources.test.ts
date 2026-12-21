/**
 * THE RULES A DIFF CANNOT SHOW: what the shipped code does not do.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { impuritiesIn, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';

import { NODE_IMPORTS } from '../vite.config.ts';
import { GOCARDLESS_HOSTS } from './wire.ts';

const SRC = new URL('.', import.meta.url).pathname;
const ROOT = join(SRC, '..');
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
const SHIPPED = walk(SRC).filter((file) => file.endsWith('.ts') && !file.includes('.test.') && !file.includes('/testing/'));
const codeOf = (file: string) =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
const name = (file: string) => file.slice(SRC.length);

describe('what the shipped code does not do', () => {
  it('makes no call of its own, writes no log and reads no environment', () => {
    expect(SHIPPED.map(name)).toContain('transport.ts');
    expect(SHIPPED.filter((file) => /\bfetch\s*\(|XMLHttpRequest|require\(|process\.|console\./.test(codeOf(file))).map(name)).toEqual([]);
  });

  it('imports only its own files, the contract mirror and node:crypto', () => {
    const allowed = new Set<string>(['@adminium/add-on-host/contracts', ...NODE_IMPORTS]);
    const imports = SHIPPED.flatMap((file) => [...codeOf(file).matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]!));
    expect(imports.filter((one) => !one.startsWith('./') && !allowed.has(one))).toEqual([]);
  });

  it('names no address but the API of its two modes', () => {
    const named = SHIPPED.flatMap((file) => [...codeOf(file).matchAll(/https?:\/\/[^\s'"`)]+/g)].map((m) => new URL(m[0]).origin));
    expect(new Set(named)).toEqual(new Set([GOCARDLESS_HOSTS.test.api, GOCARDLESS_HOSTS.live.api]));
  });

  it('knows no word for a bank account, a fee of its own, or signing in to somebody else’s account', () => {
    for (const file of SHIPPED) expect(codeOf(file), name(file)).not.toMatch(/iban|account_number|bank_code|branch_code|customer_bank_accounts|app_fee|connect\.gocardless|client_secret/i);
  });

  it('has nothing a browser could draw', () => {
    expect(walk(SRC).filter((file) => /\.(?:tsx|css|html)$/.test(file))).toEqual([]);
  });

  it('keeps the money, word, date and signature files pure, and reads the clock only as the injectable default', () => {
    for (const file of ['money.ts', 'locale.ts', 'wire.ts', 'terms.ts', 'signature.ts', 'news.ts', 'client.ts']) expect(impuritiesIn(codeOf(join(SRC, file))), file).toEqual([]);
    expect(SHIPPED.flatMap((file) => impuritiesIn(codeOf(file)).map((why) => `${name(file)}: ${why}`))).toEqual(['subscriptions.ts: Date.now() — the real clock', 'transport.ts: Date.now() — the real clock']);
  });

  it('carries no raw control byte in any file', () => {
    expect(walk(SRC).flatMap((file) => rawControlOffences(name(file), readFileSync(file, 'utf8'))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });

  it('writes no mark in the possessive, in code, manifest or README', () => {
    const texts = [...SHIPPED.map((file) => [name(file), codeOf(file)] as const), ...['manifest.json', 'README.md'].map((file) => [file, readFileSync(join(ROOT, file), 'utf8')] as const)];
    expect(texts.filter(([, text]) => /\bGoCardless(?:['’]s?\b|['’](?=\s))/.test(text)).map(([file]) => file)).toEqual([]);
  });
});
