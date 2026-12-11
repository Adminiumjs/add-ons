/** The screens' words, in the eight languages they ship with: `translations/staff/<tag>.json`. */
import { EN, type WordKey, type Words } from './en.ts';
import arEG from '../../translations/staff/ar-EG.json' with { type: 'json' };
import csCZ from '../../translations/staff/cs-CZ.json' with { type: 'json' };
import daDK from '../../translations/staff/da-DK.json' with { type: 'json' };
import deDE from '../../translations/staff/de-DE.json' with { type: 'json' };
import frFR from '../../translations/staff/fr-FR.json' with { type: 'json' };
import zhCN from '../../translations/staff/zh-CN.json' with { type: 'json' };
import zhTW from '../../translations/staff/zh-TW.json' with { type: 'json' };

export type { WordKey, Words };
export { EN };

export const WORDS: Readonly<Record<string, Words>> = { 'en-US': EN, 'de-DE': deDE, 'fr-FR': frFR, 'da-DK': daDK, 'cs-CZ': csCZ, 'ar-EG': arEG, 'zh-CN': zhCN, 'zh-TW': zhTW };

export function wordsFor(tag: string): Words {
  const base = tag.split('-')[0];
  return WORDS[tag] ?? Object.entries(WORDS).find(([one]) => one.split('-')[0] === base)?.[1] ?? EN;
}

/** Fills `{slots}`. A slot with no value stays as written, so a slip shows rather than vanishing. */
export function fill(text: string, values: Readonly<Record<string, string | number>> = {}): string {
  return text.replace(/\{([a-zA-Z]+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}
