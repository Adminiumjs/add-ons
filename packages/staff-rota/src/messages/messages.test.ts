/** What every mail holds, in every language, without a server: who gets which one is in `contract/messages.contract.test.ts`. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { HOURS } from '../manifest/tables/hours.ts';
import type { Doc } from '../manifest/words.ts';
import { bannedHitsIn } from '../testing/lexicon.ts';
import { CAN_BE_SWITCHED_OFF, EVERY_KIND, EVERY_TAG } from './kinds.ts';
import { NIGHT, outbox, templateOf } from './outbox.ts';
import { summaries } from './summaries.ts';
import { templates } from './templates.ts';
import { IN_EVERY_LANGUAGE } from './words/index.ts';

const ROOT = join(import.meta.dirname, '..', '..');
const leaves = (one: unknown): string[] => (typeof one === 'object' && one !== null ? Object.values(one).flatMap(leaves) : [String(one)]);
const fields = (one: unknown): string[] => [...JSON.stringify(one).matchAll(/\{\{([^}]+)\}\}/g)].map((found) => found[1]!).sort();
const localesOf = (template: Doc): [string, Doc][] => Object.entries(template['locales'] as Record<string, Doc>);
const producers = outbox['producers'] as readonly Doc[];

describe('the words of a mail', () => {
  it('stand in every language, each of them, with the same places to fill', () => {
    expect(Object.keys(IN_EVERY_LANGUAGE)).toEqual([...EVERY_TAG]);
    const english = IN_EVERY_LANGUAGE['en-US']!;
    for (const [tag, said] of Object.entries(IN_EVERY_LANGUAGE)) {
      expect(leaves(said).filter((one) => one.trim() === ''), tag).toEqual([]);
      for (const name of Object.keys(english) as (keyof typeof english)[]) expect(fields(said[name]), `${tag} ${name}`).toEqual(fields(english[name]));
    }
    for (const template of templates) expect(localesOf(template).map(([tag]) => tag)).toEqual([...EVERY_TAG]);
  });

  it('are not left in English', () => {
    const english = leaves(IN_EVERY_LANGUAGE['en-US']).filter((one) => one.length > 12);
    for (const [tag, said] of Object.entries(IN_EVERY_LANGUAGE)) if (tag !== 'en-US') expect(leaves(said).filter((one) => english.includes(one)), tag).toEqual([]);
  });

  it('call a page what the menu calls it, wherever the menu has that language', () => {
    for (const [tag, { pages }] of Object.entries(IN_EVERY_LANGUAGE)) {
      const file = join(ROOT, 'translations', 'manifest', `${tag}.json`);
      if (!existsSync(file)) continue;
      const menu = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;
      expect(pages, tag).toEqual({ me: menu['My shifts'], requests: menu['Requests'], clearUp: menu['To clear up'], payFile: menu['Pay file'] });
    }
  });

  it('name nobody, no hours, no reason, and no address of a page', () => {
    // What a mail may be filled with: days, a place, a job, and what kind of request waits. In a list for payroll also from when to when.
    const MAY = ['appName', 'offer.place.name', 'row.day', 'row.from_day', 'row.job_name', 'row.kind', 'row.to_day', 'shift.day.day_month', 'stint.day.day_month', 'week.place.name', 'week.week_of.day_month'];
    expect([...new Set(templates.flatMap((template) => fields(template['locales'])))].filter((one) => !MAY.includes(one))).toEqual([]);
    for (const [tag, said] of Object.entries(IN_EVERY_LANGUAGE)) {
      expect(leaves(said).filter((one) => /https?:|www\.|\d/.test(one)), tag).toEqual([]);
      expect(bannedHitsIn(leaves(said).join('\n')), tag).toEqual([]);
    }
  });
});

describe('who is told', () => {
  it('has a mail for every kind, and says how to do without where that is possible', () => {
    expect(templates.map((one) => one['key'])).toEqual([...EVERY_KIND.map(templateOf), templateOf('clear-up'), templateOf('pay-file')]);
    for (const kind of EVERY_KIND) {
      const text = JSON.stringify((templates.find((one) => one['key'] === templateOf(kind))!['locales'] as Record<string, Doc>)['en-US']);
      expect(text.includes(IN_EVERY_LANGUAGE['en-US']!.enough), kind).toBe(CAN_BE_SWITCHED_OFF.includes(kind));
    }
    const sent = [...new Set(producers.map((one) => one['kind']))];
    expect(sent.sort()).toEqual([...EVERY_KIND].sort());
  });

  it('cannot switch off what the shop has to be able to show', () => {
    for (const producer of producers) expect(producer['optIn'] === true, String(producer['kind'])).toBe(CAN_BE_SWITCHED_OFF.includes(producer['kind'] as never));
    for (const kind of ['week', 'changed', 'changed-soon', 'missing', 'hours', 'hours-no'] as const) expect(CAN_BE_SWITCHED_OFF).not.toContain(kind);
  });

  it('lets the night be, but for a shift of the next hours', () => {
    expect(NIGHT).toEqual({ from: '21:00', to: '07:00' });
    expect(producers.filter((one) => one['quiet'] === undefined).map((one) => one['kind'])).toEqual(['week', 'changed-soon']);
    // The week at once only to whoever begins in those hours.
    expect(JSON.stringify(producers.find((one) => one['kind'] === 'week')!['each'])).toContain('"column":"soon","in":[1]');
  });

  it('reads a list as the person it goes to', () => {
    for (const rule of summaries) for (const section of ((rule['graph'] as { nodes: { action?: { sections: Doc[] } }[] }).nodes.at(-1)!.action!.sections ?? [])) expect(section['reach']).toBe('readable');
  });

  it('is written to a table that has the columns it names', () => {
    const table = HOURS.find((one) => one['ref'] === 'messages')!;
    const has = (table['columns'] as Doc[]).map((one) => one['ref']);
    const wanted = [...Object.values(outbox['columns'] as Record<string, string>), ...Object.values(outbox['links'] as Record<string, string>)];
    // Until the table names the contact a mail goes to, the manifest leaves the mails out (`index.ts`).
    if (has.includes('contact_id')) expect(wanted.filter((one) => !has.includes(one))).toEqual([]);
  });
});
