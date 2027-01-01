/** The points to check: whole in every language, about words there are, and true of what the add-on does. */
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import english from '../translations/customer/en-US.json' with { type: 'json' };
import { languages } from '../translations/index.json' with { type: 'json' };

interface Point {
  key: string;
  rev: number;
  ask: string;
  countries?: string[];
  where?: string[];
  title: Record<string, string>;
  does: Record<string, string>;
  why: Record<string, string>;
  choice: Record<string, string>;
}
const TEXTS = ['title', 'does', 'why', 'choice'] as const;
const points = manifest.points as unknown as { repository: string; list: Point[] };
const { list } = points;
const point = (key: string): Point => list.find((one) => one.key === key)!;
const setting = (key: string): unknown => manifest.settings.find((one) => one.key === key)?.default;

/** No fright and no promise: not what a mistake costs, nor that somebody checked it or that nobody need to. */
const NEVER = /\bpenalt|\bfines?\b|strafe|\bbu(ß|ss)geld|pénalit|\bamende|\bbøde|\bpokut|غرامة|罚款|罰款|(no|without an?) (lawyer|tax advis|accountant)|(keinen|ohne) (Anwalt|Steuerberat)|guarantee|legally (safe|compliant)|rechtssicher|—/i;

describe('the points to check', () => {
  it('are each named once, with who to ask and for which countries, and nothing Adminium does not take', () => {
    expect(points.repository).toBe('https://github.com/Adminiumjs/add-ons');
    expect(new Set(list.map((one) => one.key)).size).toBe(list.length);
    for (const one of list) {
      expect(one.key).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      expect(one.rev, one.key).toBe(1);
      expect(['lawyer', 'tax'], one.key).toContain(one.ask);
      for (const code of one.countries ?? []) expect(['DE', 'FR', 'EU', 'GB', 'US'], one.key).toContain(code);
      expect(Object.keys(one).filter((key) => !['key', 'rev', 'ask', 'countries', 'where', ...TEXTS].includes(key)), one.key).toEqual([]);
    }
  });

  it('are written in the eight languages, each within its length and in its own words', () => {
    for (const one of list) {
      for (const field of TEXTS) {
        expect(Object.keys(one[field]).sort(), `${one.key} ${field}`).toEqual([...languages].sort());
        for (const [language, text] of Object.entries(one[field])) {
          const at = `${one.key} ${field} ${language}`;
          expect(text.trim(), at).toBe(text);
          expect(text.length, at).toBeGreaterThan(0);
          expect(text.length, at).toBeLessThanOrEqual(field === 'title' ? 120 : 1000);
          expect(text, at).not.toMatch(NEVER);
          if (language !== 'en-US') expect(text, at).not.toBe(one[field]['en-US']);
        }
      }
    }
  });

  it('name words the add-on prints', () => {
    for (const where of list.flatMap((one) => one.where ?? [])) {
      const [kind, part, key = ''] = where.split(':');
      expect([kind, part], where).toEqual(['words', 'customer']);
      expect(english, where).toHaveProperty([key]);
    }
  });

  it('say what the add-on does', () => {
    expect(setting('default_tax_rate')).toBe(0);
    expect(point('tax-rates').does['en-US']).toContain('It is 0 until you type another');
    expect([setting('small_business'), setting('einvoices_from')]).toEqual([false, '']);
    expect(point('small-business').choice['en-US']).toMatch(/^It is off at first\./);
    expect(point('e-invoices').does['en-US']).toContain('That is off at first.');
    // The sentence of a small business names the German law in every language, as the point says.
    expect(english['render.smallBusinessMention']).toContain('§ 19 UStG');
  });
});
