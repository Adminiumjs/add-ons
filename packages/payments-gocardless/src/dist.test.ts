/**
 * THE BUILT BYTES, READ BACK: what ships is `dist/server.js`, so this builds it
 * for real, checks what it imports, loads it the way the engine does, and runs
 * the sandbox script's own checks through it against the fake GoCardless — so
 * the script is known to work before anybody has an account to run it on.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

import type { PaymentHttpClient } from '@adminium/add-on-host/contracts';

import { BUILT_FILES, NODE_IMPORTS, OUTPUT } from '../vite.config.ts';
import { DAY_MS } from './terms.ts';
import { buildForReal, DIST, ROOT } from './testing/build.ts';
import { createFakeGocardless } from './testing/fake-gocardless.ts';
import { ALLOWED_TOKENS, bannedHitsIn, tieringHitsIn } from './testing/lexicon.ts';

const files = (dir = DIST): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const full = join(dir, entry);
    return statSync(full).isDirectory() ? files(full) : [full];
  });

interface Proof {
  prove(input: {
    module: unknown;
    http: PaymentHttpClient;
    token: string;
    simulate: (name: string, ref: string) => Promise<void>;
    finish: (ref: string, url: string) => Promise<void>;
    say: (line: string) => void;
    pause: (ms: number) => Promise<void>;
    now: () => number;
  }): Promise<{ passed: number; failed: number; skipped: number }>;
}

beforeAll(() => buildForReal(), 180_000);

describe('dist/server.js', () => {
  const bytes = () => readFileSync(join(ROOT, OUTPUT.server), 'utf8');

  it('is the only file the build writes, and imports node:crypto alone', () => {
    expect(files().map((file) => relative(ROOT, file)).sort()).toEqual([...BUILT_FILES].sort());
    expect([...new Set([...bytes().matchAll(/\bfrom\s*['"]([^'"\n]+)['"]/g)].map((m) => m[1]!))].sort()).toEqual([...NODE_IMPORTS].sort());
    expect(bytes()).not.toMatch(/\bimport\s*\(|sourceMappingURL/);
    expect(bytes().length).toBeLessThan(128 * 1024);
  });

  it('loads the way the engine loads it, and passes every check of the sandbox script on the fake', async () => {
    const module = (await import(pathToFileURL(join(ROOT, OUTPUT.server)).href)) as Record<string, unknown>;
    expect(module['webhookBatches']).toBe(true);
    expect(module['webhookBadSignatureStatus']).toBe(498);
    // Every event reaches the endpoint, whatever is chosen: there is no list to tick.
    expect(module['webhookEvents']).toBeUndefined();
    const { prove } = (await import(pathToFileURL(join(ROOT, 'scripts/sandbox-proof.mjs')).href)) as Proof;
    const token = 'made-up-token-for-the-built-file';
    const real = Date.now;
    let clock = Date.parse('2027-01-05T09:00:00.000Z');
    Date.now = () => clock;
    try {
      const gocardless = createFakeGocardless({ now: () => clock, token, secret: 'unused', refundWait: true, owing: 100_000 });
      const said: string[] = [];
      const input: Parameters<Proof['prove']>[0] = {
        module,
        http: gocardless.http,
        token,
        now: () => clock,
        say: (line) => said.push(line),
        pause: async (ms) => {
          clock += ms;
        },
        finish: async (ref) => gocardless.finish(ref),
        simulate: async (name, ref) => {
          clock += 3000;
          gocardless.simulate(name, ref);
          clock += 3000;
        },
      };
      const tally = await prove(input);
      expect(said.filter((line) => line.startsWith('FAIL'))).toEqual([]);
      // A refund needs a payment a week old, so a first run cannot make one…
      expect(tally).toMatchObject({ failed: 0, skipped: 2 });
      clock += 20 * DAY_MS;
      // …and one three weeks later does, in both currencies.
      expect(await prove(input)).toMatchObject({ passed: tally.passed + 2, failed: 0, skipped: 0 });
      // The account owed a thousand before: a debit that comes in covers it first, or nothing could be given back.
      expect(gocardless.rows('payments').filter((one) => one['status'] === 'confirmed' && Number(one['amount']) > 50_000).map((one) => one['currency']).sort()).toEqual(['EUR', 'GBP']);
      expect(said.join('\n')).not.toContain(token);
    } finally {
      Date.now = real;
    }
  });
});

describe('the release word sweep, over every byte that ships', () => {
  const shipped = () => [OUTPUT.server, 'manifest.json'].map((name) => ({ name, bytes: readFileSync(join(ROOT, name), 'utf8') }));

  it('holds no word of a paid grade, in any language, but the exact words the lexicon allows', () => {
    const offenders = shipped().flatMap(({ name, bytes }) => [...bannedHitsIn(bytes).map(({ word, at }) => `${name} · "${word}" · …${bytes.slice(Math.max(0, at - 60), at + 60)}…`), ...tieringHitsIn(bytes).map(({ pattern, at }) => `${name} · /${pattern}/ · …${bytes.slice(Math.max(0, at - 60), at + 60)}…`)]);
    expect(offenders).toEqual([]);
  });

  it('allows only words that are really in what ships: a stale allowance is a hole', () => {
    const tokens = new Set(shipped().flatMap(({ bytes }) => [...bytes.toLowerCase().matchAll(/\p{L}+/gu)].map((match) => match[0])));
    expect(ALLOWED_TOKENS.filter((word) => !tokens.has(word))).toEqual([]);
  });
});
