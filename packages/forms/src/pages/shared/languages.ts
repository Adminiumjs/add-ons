/**
 * A LANGUAGE'S OWN NAME: "English", "Deutsch", "العربية", as the language
 * writes itself, for the language button and its list. Chinese is named by
 * its script, the one thing that tells its two versions apart.
 *
 * AND THE LANGUAGES A FORM MAY BE WRITTEN IN: this server's (Settings →
 * Languages), read from Adminium's language list once, in its order; the
 * eight Adminium ships while that is unread, or on a server that cannot say.
 */
import { FORM_LANGUAGE_TAG, FORM_LANGUAGES } from '@adminium/add-on-contracts/forms';
import { useEffect, useState } from 'react';

import { api } from './host.ts';

const OWN: Readonly<Record<string, string>> = { 'zh-CN': 'zh-Hans', 'zh-TW': 'zh-Hant' };

/** What the server calls its languages, in themselves, and which way each is written; filled by the first read. */
const NAMED = new Map<string, { name: string; dir: 'ltr' | 'rtl' }>();

export function languageName(tag: string): string {
  const named = NAMED.get(tag)?.name;
  if (named !== undefined && named !== '') return named;
  const asked = OWN[tag] ?? tag.split('-')[0] ?? tag;
  try {
    const name = new Intl.DisplayNames([tag], { type: 'language' }).of(asked);
    return name === undefined || name === asked ? tag : name.charAt(0).toLocaleUpperCase(tag) + name.slice(1);
  } catch {
    return tag;
  }
}

/** Whether a language is written right to left. */
export const isRightToLeft = (tag: string): boolean => (NAMED.get(tag)?.dir ?? (tag.startsWith('ar') ? 'rtl' : 'ltr')) === 'rtl';

/** Whether a value is a language tag a form may hold (`pl-PL`), whichever server wrote it. */
export const isLanguageTag = (value: unknown): value is string => typeof value === 'string' && FORM_LANGUAGE_TAG.test(value);

/** Adminium's language list: every signed-in person may read it. */
export const LANGUAGES_PATH = '/api/v1/i18n/manifest';

interface ManifestLocale {
  tag?: unknown;
  native?: unknown;
  dir?: unknown;
  enabled?: unknown;
  sortOrder?: unknown;
}

/** The languages switched on, in the server's order; null when the answer is not a list of them. */
export function serverLanguagesOf(answer: unknown): string[] | null {
  const locales = typeof answer === 'object' && answer !== null ? (answer as { locales?: unknown }).locales : undefined;
  if (!Array.isArray(locales)) return null;
  const on = (locales as ManifestLocale[])
    .filter((one) => one.enabled === true && isLanguageTag(one.tag))
    .map((one, at) => ({ one, at }))
    .sort((a, b) => (Number(a.one.sortOrder) || 0) - (Number(b.one.sortOrder) || 0) || a.at - b.at)
    .map(({ one }) => {
      const tag = one.tag as string;
      NAMED.set(tag, { name: typeof one.native === 'string' ? one.native : '', dir: one.dir === 'rtl' ? 'rtl' : 'ltr' });
      return tag;
    });
  return on.length === 0 ? null : on;
}

let asked: Promise<readonly string[]> | null = null;

/** The languages a form may be written in on this server, read once per page load. */
export function readServerLanguages(get: <T>(path: string) => Promise<T> = api.get): Promise<readonly string[]> {
  asked ??= get<unknown>(LANGUAGES_PATH).then(
    (answer) => serverLanguagesOf(answer) ?? FORM_LANGUAGES,
    () => FORM_LANGUAGES,
  );
  return asked;
}

/** For tests: the next read asks again. */
export function forgetServerLanguages(): void {
  asked = null;
  NAMED.clear();
}

/** The languages a form may be written in here: the eight until the server's list is read. */
export function useServerLanguages(get?: <T>(path: string) => Promise<T>): readonly string[] {
  const [languages, setLanguages] = useState<readonly string[]>(FORM_LANGUAGES);
  useEffect(() => {
    let live = true;
    void readServerLanguages(get).then((read) => {
      if (live) setLanguages(read);
    });
    return () => {
      live = false;
    };
  }, [get]);
  return languages;
}
