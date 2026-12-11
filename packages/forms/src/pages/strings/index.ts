/**
 * Every language the screens ship, section by section: one section a part of
 * the screens (`list`, `builder`, `answers`, `surveys`, `share`), and the
 * words they share.
 */
import answersWords from '../../../translations/staff/answers.section';
import builderWords from '../../../translations/staff/builder.section';
import listWords from '../../../translations/staff/list.section';
import shareWords from '../../../translations/staff/share.section';
import sharedWords from '../../../translations/staff/shared.section';
import surveysWords from '../../../translations/staff/surveys.section';

export type Section = 'shared' | 'list' | 'builder' | 'answers' | 'surveys' | 'share';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const LIST: InEveryLanguage = listWords;
export const BUILDER: InEveryLanguage = builderWords;
export const ANSWERS: InEveryLanguage = answersWords;
export const SURVEYS: InEveryLanguage = surveysWords;
export const SHARE: InEveryLanguage = shareWords;

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
