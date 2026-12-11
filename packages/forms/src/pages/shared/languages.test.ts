import { FORM_LANGUAGES } from '@adminium/add-on-contracts/forms';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { forgetServerLanguages, isLanguageTag, isRightToLeft, languageName, readServerLanguages, serverLanguagesOf } from './languages.ts';

vi.mock('./host.ts', () => ({ api: { get: () => Promise.reject(new Error('not in this test')) } }));

const locale = (tag: string, native: string, more: Record<string, unknown> = {}) => ({ locale: tag.replace('-', '_'), tag, native, dir: 'ltr', enabled: true, sortOrder: 0, ...more });

describe("the languages a form may be written in on this server", () => {
  afterEach(() => forgetServerLanguages());

  it("lists the server's languages switched on, in its order, named in themselves", () => {
    const answer = { version: 3, locales: [locale('en-US', 'English', { sortOrder: 1 }), locale('fa-IR', 'فارسی', { dir: 'rtl', sortOrder: 2 }), locale('pl-PL', 'Polski', { sortOrder: -1 }), locale('da-DK', 'Dansk', { enabled: false })] };
    expect(serverLanguagesOf(answer)).toEqual(['pl-PL', 'en-US', 'fa-IR']);
    expect(languageName('pl-PL')).toBe('Polski');
    expect(isRightToLeft('fa-IR')).toBe(true);
    expect(isRightToLeft('pl-PL')).toBe(false);
  });

  it('says nothing of an answer that is not a list of languages', () => {
    expect(serverLanguagesOf(null)).toBeNull();
    expect(serverLanguagesOf({ locales: 'no' })).toBeNull();
    expect(serverLanguagesOf({ locales: [locale('en-US', 'English', { enabled: false })] })).toBeNull();
  });

  it('reads the list once, and keeps the eight on a server that cannot say', async () => {
    const get = vi.fn(() => Promise.resolve({ locales: [locale('en-US', 'English'), locale('pl-PL', 'Polski')] }));
    expect(await readServerLanguages(get as never)).toEqual(['en-US', 'pl-PL']);
    expect(await readServerLanguages(get as never)).toEqual(['en-US', 'pl-PL']);
    expect(get).toHaveBeenCalledTimes(1);
    forgetServerLanguages();
    expect(await readServerLanguages((() => Promise.reject(new Error('403'))) as never)).toEqual(FORM_LANGUAGES);
  });

  it('takes any language tag, never anything else', () => {
    expect(isLanguageTag('pl-PL')).toBe(true);
    expect(isLanguageTag('sw')).toBe(true);
    expect(isLanguageTag('not a tag')).toBe(false);
    expect(isLanguageTag(3)).toBe(false);
  });
});
