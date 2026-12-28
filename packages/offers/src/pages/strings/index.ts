/**
 * Every language the screens ship, section by section.
 *
 * A screen's one file must hold its own words and nobody else's, so each
 * section is a value of its own, imported by name: a screen that asks for
 * `SHARED`, `REFUSAL` and `LOOKUP` is built with those three and the bundler
 * leaves the others out.
 */
import discountsWords from '../../../translations/staff/discounts.section';
import issueWords from '../../../translations/staff/issue.section';
import lookupWords from '../../../translations/staff/lookup.section';
import membersWords from '../../../translations/staff/members.section';
import pointsWords from '../../../translations/staff/points.section';
import refusalWords from '../../../translations/staff/refusal.section';
import rulesWords from '../../../translations/staff/rules.section';
import sharedWords from '../../../translations/staff/shared.section';

export type Section = 'shared' | 'refusal' | 'discounts' | 'lookup' | 'issue' | 'rules' | 'points' | 'members';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const REFUSAL: InEveryLanguage = refusalWords;
export const DISCOUNTS: InEveryLanguage = discountsWords;
export const LOOKUP: InEveryLanguage = lookupWords;
export const ISSUE: InEveryLanguage = issueWords;
export const RULES: InEveryLanguage = rulesWords;
export const POINTS: InEveryLanguage = pointsWords;
export const MEMBERS: InEveryLanguage = membersWords;

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
