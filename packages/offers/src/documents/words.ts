/**
 * Every word a printed card or voucher carries, and every name a slot is shown
 * under, in the eight languages. They are the `customer` part of the
 * package's words (`translations/customer/<tag>.json`, keyed
 * `documents.<word>`): printed on what a customer is handed, and changed
 * where every other word of the package is.
 */
import type { LocalizedText } from '@adminium/add-on-contracts';

import arEG from '../../translations/customer/ar-EG.json' with { type: 'json' };
import csCZ from '../../translations/customer/cs-CZ.json' with { type: 'json' };
import daDK from '../../translations/customer/da-DK.json' with { type: 'json' };
import deDE from '../../translations/customer/de-DE.json' with { type: 'json' };
import enUS from '../../translations/customer/en-US.json' with { type: 'json' };
import frFR from '../../translations/customer/fr-FR.json' with { type: 'json' };
import zhCN from '../../translations/customer/zh-CN.json' with { type: 'json' };
import zhTW from '../../translations/customer/zh-TW.json' with { type: 'json' };

const L = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
const BY_TAG: Readonly<Record<(typeof L)[number], Readonly<Record<string, string>>>> = { 'en-US': enUS, 'de-DE': deDE, 'fr-FR': frFR, 'da-DK': daDK, 'cs-CZ': csCZ, 'ar-EG': arEG, 'zh-CN': zhCN, 'zh-TW': zhTW };

const PREFIX = 'documents.';
type DocumentKey = Extract<keyof typeof enUS, `documents.${string}`>;
export type Word = DocumentKey extends `documents.${infer W}` ? W : never;

/** Each word in every language, by its name: `giftCard` → `{ 'en-US': 'Gift card', … }`. */
export const WORDS: Readonly<Record<Word, LocalizedText>> = Object.fromEntries(
  Object.keys(enUS)
    .filter((key) => key.startsWith(PREFIX))
    .map((key) => [key.slice(PREFIX.length), Object.fromEntries(L.map((tag) => [tag, BY_TAG[tag][key] ?? (enUS as Readonly<Record<string, string>>)[key]]))]),
) as Record<Word, LocalizedText>;
export const RTL = new Set(['ar-EG']);
/** The language a document is drawn in: the subject's own, when it is one of the eight. */
export const localeOf = (asked: string): (typeof L)[number] => L.find((tag) => tag === asked) ?? L.find((tag) => tag.slice(0, 2) === asked.slice(0, 2)) ?? 'en-US';
export const say = (word: Word, locale: string, places: Readonly<Record<string, string>> = {}): string => WORDS[word][localeOf(locale)].replace(/\{(\w+)\}/g, (_all, name: string) => places[name] ?? '');
