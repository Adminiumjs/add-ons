/**
 * THE CONSENT HEALTH QUESTIONS ARE ANSWERED UNDER, and its version.
 *
 * Everybody who answers agrees to these words, and Adminium keeps the words
 * and their version beside the answers. A version is a promise that the words
 * are the ones somebody saw, so nobody types it: once the questions are live,
 * other words in a language they were live in are the next version, and the
 * old words back are the old version. A language added says the same in one
 * more: it asks nobody again.
 *
 * Pure: no I/O.
 */
import { setWords, type Definition, type Lang, type Words } from '../builder/draft.ts';

type Health = NonNullable<Definition['health']>;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** What went live last: the words people have agreed to. Null before the first time. */
export function publishedConsent(published: unknown): { words: Words; version: number } | null {
  const definition = isRecord(published) ? published['definition'] : undefined;
  const health = isRecord(definition) ? definition['health'] : undefined;
  if (!isRecord(health) || !isRecord(health['consent']) || typeof health['version'] !== 'number') return null;
  return { words: health['consent'] as Words, version: health['version'] };
}

/** The version these words are, against the ones that went live last. */
export function versionOf(words: Words, live: { words: Words; version: number } | null): number {
  if (live === null) return 1;
  const reworded = Object.entries(live.words).some(([lang, text]) => {
    const now = words[lang as Lang];
    return now !== undefined && now.trim() !== (text ?? '').trim();
  });
  return reworded ? live.version + 1 : live.version;
}

const withHealth = (d: Definition, change: (health: Health) => Health): Definition => (d.health === undefined ? d : { ...d, health: change(d.health) });

/** New words in a language, and the version they make. */
export function setConsent(d: Definition, lang: Lang, text: string, published: unknown): Definition {
  return withHealth(d, (health) => {
    const consent = setWords(health.consent, lang, text);
    return { ...health, consent, version: versionOf(consent, publishedConsent(published)) };
  });
}

/** The app the questions are for. */
export const setApp = (d: Definition, app: string): Definition => withHealth(d, (health) => ({ ...health, app }));
