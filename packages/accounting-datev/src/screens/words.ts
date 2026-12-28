/** The words of this add-on's own few screens, in the eight languages they ship with: `translations/staff/<tag>.json`. */
import { filled, useLocaleTag } from '@adminium/add-on-books-console/parts';

import arEG from '../../translations/staff/ar-EG.json' with { type: 'json' };
import csCZ from '../../translations/staff/cs-CZ.json' with { type: 'json' };
import daDK from '../../translations/staff/da-DK.json' with { type: 'json' };
import deDE from '../../translations/staff/de-DE.json' with { type: 'json' };
import enUS from '../../translations/staff/en-US.json' with { type: 'json' };
import frFR from '../../translations/staff/fr-FR.json' with { type: 'json' };
import zhCN from '../../translations/staff/zh-CN.json' with { type: 'json' };
import zhTW from '../../translations/staff/zh-TW.json' with { type: 'json' };

export type DatevWord = keyof typeof enUS;
export const DATEV_WORDS: Readonly<Record<string, Readonly<Record<DatevWord, string>>>> = { 'en-US': enUS, 'de-DE': deDE, 'fr-FR': frFR, 'da-DK': daDK, 'cs-CZ': csCZ, 'ar-EG': arEG, 'zh-CN': zhCN, 'zh-TW': zhTW };

type Values = Readonly<Record<string, string | number>>;
export type Say = (key: DatevWord, values?: Values) => string;

/** An account or a number from elsewhere stands in a sentence in its own direction. */
const apart = (tag: string, value: string | number): string | number => (/^ar\b/.test(tag) && typeof value === 'string' ? `\u2066${value}\u2069` : value);

export function sayIn(tag: string): Say {
  const words = DATEV_WORDS[tag] ?? Object.entries(DATEV_WORDS).find(([one]) => one.split('-')[0] === tag.split('-')[0])?.[1] ?? enUS;
  return (key, values = {}) => filled<string>(words[key], Object.fromEntries(Object.entries(values).map(([name, value]) => [name, apart(tag, value)])), tag).join('');
}
export const useSay = (): { tag: string; say: Say } => {
  const tag = useLocaleTag();
  return { tag, say: sayIn(tag) };
};
