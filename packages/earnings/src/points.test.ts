/** The points to check: whole in every language, about settings there are, and true of what the add-on does. */
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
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
const column = (name: string): { default?: unknown } | undefined => {
  const [table, ref] = name.split('.');
  return (manifest.requiredSchema.tables as unknown as { ref: string; columns: { ref: string; default?: unknown }[] }[]).find((one) => one.ref === table)?.columns.find((one) => one.ref === ref);
};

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

  it('name settings there are', () => {
    for (const where of list.flatMap((one) => one.where ?? [])) {
      expect(where).toMatch(/^setting:/);
      expect(column(where.slice('setting:'.length)), where).toBeDefined();
    }
  });

  it('say what the add-on does', () => {
    expect(column('payees.self_billed')!.default).toBe(true);
    expect(point('self-billed').does['en-US']).toContain('This is on for every new payee');
    expect(column('settings.hold_days')!.default).toBe(14);
    expect(point('when-paid').does['en-US']).toContain('14 days after the sale');
    // Nothing is printed for a payee who writes their own invoice, as the point says.
    expect(manifest.documents[0]!.where).toEqual({ column: 'self_billed', in: [true] });
    for (const role of ['finance', 'viewer']) {
      expect(point('payee-data').does['en-US']).toContain(role);
      expect(manifest.roles.find((one) => one.key === role)!.permissions).toContain('table:@payees:read');
    }
  });

  it('need the Adminium that reads them', () => {
    // 0.4.13 and older refuse a package with points in it.
    const [major, minor, patch] = manifest.compatibility.minAdminiumVersion.split('.').map(Number) as [number, number, number];
    expect(major * 1_000_000 + minor * 1000 + patch).toBeGreaterThanOrEqual(4014);
  });
});
