/**
 * Every language the shop's screens ship, section by section: one section a
 * part of the screens, and the words they share: the set-up's (`setup`), the
 * design editor's (`designs`) and the record panels' (`panel`).
 */
import designsWords from '../../../translations/staff/designs.section';
import panelWords from '../../../translations/staff/panel.section';
import setupWords from '../../../translations/staff/setup.section';
import sharedWords from '../../../translations/staff/shared.section';

export type Section = 'shared' | 'setup' | 'designs' | 'panel';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const SETUP: InEveryLanguage = setupWords;
export const DESIGNS: InEveryLanguage = designsWords;
export const PANEL: InEveryLanguage = panelWords;

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
