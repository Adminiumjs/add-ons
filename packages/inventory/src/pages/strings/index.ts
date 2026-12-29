/**
 * Every language the screens ship, section by section.
 *
 * A screen's one file must hold its own words and nobody else's, so each
 * section is a value of its own, imported by name: a screen that asks for
 * `SHARED`, `REFUSAL` and `RECEIVE` is built with those three and the bundler
 * leaves the other four out. (One object holding every section would be kept
 * whole in all five files — four fifths of each would be another screen's
 * words.)
 */
import batchWords from '../../../translations/staff/batch.section';
import countsWords from '../../../translations/staff/counts.section';
import madeWords from '../../../translations/staff/made.section';
import openingWords from '../../../translations/staff/opening.section';
import receiveWords from '../../../translations/staff/receive.section';
import refusalWords from '../../../translations/staff/refusal.section';
import rulesWords from '../../../translations/staff/rules.section';
import sharedWords from '../../../translations/staff/shared.section';
import transferWords from '../../../translations/staff/transfer.section';

export type Section = 'shared' | 'refusal' | 'receive' | 'transfer' | 'opening' | 'counts' | 'rules' | 'batch' | 'made';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const REFUSAL: InEveryLanguage = refusalWords;
export const RECEIVE: InEveryLanguage = receiveWords;
export const TRANSFER: InEveryLanguage = transferWords;
export const OPENING: InEveryLanguage = openingWords;
export const COUNTS: InEveryLanguage = countsWords;
export const RULES: InEveryLanguage = rulesWords;
export const BATCH: InEveryLanguage = batchWords;
export const MADE: InEveryLanguage = madeWords;

/** Every section by name: for the tests, which read them all. A screen imports its own by name instead. */
export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
