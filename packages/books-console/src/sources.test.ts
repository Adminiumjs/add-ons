/** The rules a diff cannot show: what the shipped code does not do. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { impuritiesIn, RAW_CONTROL_EXPLANATION, rawControlOffences } from '@adminium/add-on-host/testing';
import { describe, expect, it } from 'vitest';

const SRC = new URL('.', import.meta.url).pathname;
const walk = (dir: string): string[] => readdirSync(dir).flatMap((entry) => {
  const full = join(dir, entry);
  return statSync(full).isDirectory() ? walk(full) : [full];
});
const code = (file: string): string => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|[^:])\/\/.*$/gm, '$1');
const files = walk(SRC).filter((file) => /\.(ts|tsx)$/.test(file) && !/\.test\.|\/(testing|sample|contract)\//.test(file));

describe('the sources', () => {
  it('carry no raw control byte', () => {
    expect(walk(SRC).flatMap((file) => rawControlOffences(file, readFileSync(file, 'utf8'))), RAW_CONTROL_EXPLANATION).toEqual([]);
  });
  it('keep what the screens work out free of clocks and dice', () => {
    expect(['model.ts', 'service.ts', 'words/message.ts'].flatMap((name) => impuritiesIn(code(join(SRC, name))))).toEqual([]);
  });
  it('never add two amounts', () => {
    // The server says every sum. The sums made here are counts.
    const adding = files.flatMap((file) => code(file).split('\n').filter((line) => /reduce\(/.test(line) && /\b(total|net|tax|minor|amount)\b/.test(line)).map((line) => `${file}: ${line.trim()}`));
    expect(adding).toEqual([]);
  });
  it('name no left or right', () => {
    const sided = files.flatMap((file) => code(file).split('\n').filter((line) => /(margin|padding|border)-?(left|right|Left|Right)|text-align:\s*(left|right)/.test(line)).map((line) => `${file}: ${line.trim()}`));
    expect(sided).toEqual([]);
  });
});
