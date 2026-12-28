/**
 * THE SCREENS' WORDS, in the eight languages they ship with:
 * `translations/staff/<tag>.json`, the English beside the others. The labels
 * of a service's own pages stay in English everywhere, because that is what
 * the person sees there.
 */
import arEG from '../../translations/staff/ar-EG.json' with { type: 'json' };
import csCZ from '../../translations/staff/cs-CZ.json' with { type: 'json' };
import daDK from '../../translations/staff/da-DK.json' with { type: 'json' };
import deDE from '../../translations/staff/de-DE.json' with { type: 'json' };
import enUS from '../../translations/staff/en-US.json' with { type: 'json' };
import frFR from '../../translations/staff/fr-FR.json' with { type: 'json' };
import zhCN from '../../translations/staff/zh-CN.json' with { type: 'json' };
import zhTW from '../../translations/staff/zh-TW.json' with { type: 'json' };

export const EN = enUS;
export type WordKey = keyof typeof EN;
export type Words = Readonly<Record<WordKey, string>>;

export const WORDS: Readonly<Record<string, Words>> = { 'en-US': EN, 'de-DE': deDE, 'fr-FR': frFR, 'da-DK': daDK, 'cs-CZ': csCZ, 'ar-EG': arEG, 'zh-CN': zhCN, 'zh-TW': zhTW };

export function wordsFor(tag: string): Words {
  const base = tag.split('-')[0];
  return WORDS[tag] ?? Object.entries(WORDS).find(([one]) => one.split('-')[0] === base)?.[1] ?? EN;
}
