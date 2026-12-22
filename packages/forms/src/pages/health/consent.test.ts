import { parseForm } from '@adminium/add-on-contracts/forms';
import { describe, expect, it } from 'vitest';

import { addLanguage, definitionOf, draftOf, kindsFor, removeLanguage, settingsOf, translationOf } from '../builder/draft.ts';
import { publishedConsent, setApp, setConsent, versionOf } from './consent.ts';

const stored = (over: Record<string, unknown> = {}) => ({
  v: 1,
  kind: 'health',
  languages: ['de-DE'],
  defaultLanguage: 'de-DE',
  title: { 'de-DE': 'Gesundheit' },
  questions: [{ id: 'q1', kind: 'long', label: { 'de-DE': 'Was sollten wir wissen?' } }],
  ending: { kind: 'words', words: { 'de-DE': 'Danke.' } },
  health: { app: 'fitness', consent: { 'de-DE': 'Ich willige ein.' }, version: 3, ...over },
});
const live = { definition: stored(), settings: {} };

describe('the version of a consent', () => {
  const start = definitionOf(stored(), 'health', 'de-DE');

  it('is one until the questions are live, however often the words change', () => {
    const draft = definitionOf(stored({ version: 1 }), 'health', 'de-DE');
    const changed = setConsent(setConsent(draft, 'de-DE', 'A', null), 'de-DE', 'B', null);
    expect(changed.health).toEqual({ app: 'fitness', consent: { 'de-DE': 'B' }, version: 1 });
  });

  it('is the next one for other words, once for a whole sentence typed, and the same again with the old words back', () => {
    let d = start;
    for (const text of ['I', 'Ic', 'Ich willige gern ein.']) d = setConsent(d, 'de-DE', text, live);
    expect(d.health?.version).toBe(4);
    expect(setConsent(d, 'de-DE', 'Ich willige ein. ', live).health?.version).toBe(3);
  });

  it('stays for a language added, and for the app or the questions changed', () => {
    const more = addLanguage(start, 'en-US');
    expect(more.health).toMatchObject({ version: 3, consent: { 'en-US': 'Ich willige ein.' } });
    expect(translationOf(more, 'en-US')).toBe('same');
    const translated = setConsent(more, 'en-US', 'I agree.', live);
    expect(translated.health?.version).toBe(3);
    expect(removeLanguage(translated, 'en-US').health?.consent).toEqual({ 'de-DE': 'Ich willige ein.' });
    expect(setApp(start, 'studio').health).toMatchObject({ app: 'studio', version: 3 });
  });

  it('reads what went live leniently', () => {
    expect(publishedConsent(null)).toBeNull();
    expect(publishedConsent({ definition: { kind: 'form' } })).toBeNull();
    expect(versionOf({ 'de-DE': 'x' }, null)).toBe(1);
  });
});

describe('health questions as the builder holds them', () => {
  it('are what Adminium takes, with no settings at all', () => {
    const draft = draftOf(stored(), { tell: [{ kind: 'role', id: 'r1' }], becomes: { table: 'x', map: {} } }, 'health', 'de-DE');
    expect(draft.settings).toEqual({});
    expect(parseForm(draft.definition, draft.settings).ok).toBe(true);
    // The same stored as a form keeps its settings.
    expect(settingsOf({ tell: [{ kind: 'role', id: 'r1' }] }, 'form').tell).toHaveLength(1);
  });

  it('offer no file, tick, score, stars or hidden field', () => {
    expect([...kindsFor('health')].sort()).toEqual(['date', 'long', 'number', 'one', 'several', 'short']);
  });
});
