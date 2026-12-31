/**
 * Files with damage nobody thought of: bytes changed, cut out, doubled and
 * swapped by a small die that always falls the same way. Each has to end, soon,
 * in an invoice or in a reason.
 */
import { describe, expect, it } from 'vitest';

import { FOREIGN } from '../testing/foreign-invoices.ts';
import { pdfWith } from '../testing/pdf-with-files.ts';
import { check } from './check.ts';
import { openInvoice } from './open.ts';
import { Refused } from './refused.ts';

const ROUNDS = Number(process.env['DAMAGE_ROUNDS'] ?? 1500);

function die(seed: number): (sides: number) => number {
  let state = seed >>> 0;
  return (sides) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor((state / 2 ** 32) * sides);
  };
}

const WORDS = ['<', '>', '&', '"', '/>', '<!DOCTYPE a>', '&#8238;', ']]>', '>>', '<<', '[', ']', '(', ')', ' R', ' obj', 'stream', 'endstream', '/Length 0', '/Kids', '/Prev 9', '-1', '999999999999', '1e9', '\0'];

/** `lightly`: one letter or digit for another, so that the file is still whole and says something else. */
function damaged(bytes: Uint8Array, roll: (sides: number) => number, lightly: boolean): Uint8Array {
  let out = Uint8Array.from(bytes);
  if (lightly) {
    for (let hits = 1 + roll(3); hits > 0; hits -= 1) {
      let at = roll(out.length);
      while (at < out.length && !/[0-9A-Za-z.]/.test(String.fromCharCode(out[at]!))) at += 1;
      if (at < out.length) out[at] = 'ZOo019.x-'.charCodeAt(roll(9));
    }
    return out;
  }
  for (let hits = 1 + roll(6); hits > 0; hits -= 1) {
    const at = roll(out.length);
    const kind = roll(5);
    if (kind === 0) out[at] = roll(256);
    else if (kind === 1) out[at] = out[at]! ^ (1 << roll(8));
    else if (kind === 2) out = Uint8Array.from([...out.subarray(0, at), ...out.subarray(at + roll(200))]);
    else if (kind === 3) out = Uint8Array.from([...out.subarray(0, at), ...out.subarray(Math.max(0, at - roll(300)))]);
    else out = Uint8Array.from([...out.subarray(0, at), ...[...WORDS[roll(WORDS.length)]!].map((letter) => letter.charCodeAt(0)), ...out.subarray(at)]);
  }
  return out;
}

const xml = Object.entries(FOREIGN).map(([name, text]) => [name, new TextEncoder().encode(text)] as const);
const pdfs = (['table', 'stream', 'bundle'] as const).map((table) => [table, pdfWith({ table, files: [{ name: 'factur-x.xml', text: FOREIGN['rich-cii']! }] })] as const);

describe('a file with random damage', () => {
  it.each([...xml, ...pdfs])('%s ends in an invoice or in a reason', (_, bytes) => {
    const ends = new Map<string, number>();
    let longest = 0;
    for (let round = 0; round < ROUNDS; round += 1) {
      const file = damaged(bytes, die(round * 7919 + 1), round % 2 === 0);
      const from = performance.now();
      let end = 'read';
      try {
        for (const { invoice } of openInvoice(file).found) check(invoice);
      } catch (error) {
        if (!(error instanceof Refused)) throw new Error(`round ${String(round)}: ${String((error as Error).stack)}`);
        end = error.why;
      }
      longest = Math.max(longest, performance.now() - from);
      ends.set(end, (ends.get(end) ?? 0) + 1);
    }
    expect(ends.get('read') ?? 0).toBeGreaterThan(0);
    expect(ends.size).toBeGreaterThan(1);
    expect(longest).toBeLessThan(2000);
    if (process.env['DAMAGE_ROUNDS'] !== undefined) console.log(Object.fromEntries(ends), Math.round(longest));
  });
});
