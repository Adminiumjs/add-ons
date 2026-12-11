/**
 * Every language the screens ship, section by section: one section a part of
 * the screens (`list`, `builder`, `answers`, `surveys`, `share`), and the
 * words they share.
 */
import arEGWords from '../../../translations/staff/ar-EG.json' with { type: 'json' };
import csCZWords from '../../../translations/staff/cs-CZ.json' with { type: 'json' };
import daDKWords from '../../../translations/staff/da-DK.json' with { type: 'json' };
import deDEWords from '../../../translations/staff/de-DE.json' with { type: 'json' };
import enUSWords from '../../../translations/staff/en-US.json' with { type: 'json' };
import frFRWords from '../../../translations/staff/fr-FR.json' with { type: 'json' };
import zhCNWords from '../../../translations/staff/zh-CN.json' with { type: 'json' };
import zhTWWords from '../../../translations/staff/zh-TW.json' with { type: 'json' };

/** One language's words, by section: a key's first word names its section. */
const bySection = (words: Readonly<Record<string, string>>): Readonly<Record<string, Readonly<Record<string, string>>>> => {
  const out: Record<string, Record<string, string>> = {};
  for (const [key, text] of Object.entries(words)) (out[key.slice(0, key.indexOf('.'))] ??= {})[key] = text;
  return out;
};
const arEG = bySection(arEGWords);
const csCZ = bySection(csCZWords);
const daDK = bySection(daDKWords);
const deDE = bySection(deDEWords);
const enUS = bySection(enUSWords);
const frFR = bySection(frFRWords);
const zhCN = bySection(zhCNWords);
const zhTW = bySection(zhTWWords);

export type Section = 'shared' | 'list' | 'builder' | 'answers' | 'surveys' | 'share';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

const of = (section: Section): InEveryLanguage => ({ 'en-US': enUS[section], 'de-DE': deDE[section], 'fr-FR': frFR[section], 'da-DK': daDK[section], 'cs-CZ': csCZ[section], 'ar-EG': arEG[section], 'zh-CN': zhCN[section], 'zh-TW': zhTW[section] });

export const SHARED: InEveryLanguage = of('shared');
export const LIST: InEveryLanguage = of('list');
export const BUILDER: InEveryLanguage = of('builder');
export const ANSWERS: InEveryLanguage = of('answers');
export const SURVEYS: InEveryLanguage = of('surveys');
export const SHARE: InEveryLanguage = of('share');

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
