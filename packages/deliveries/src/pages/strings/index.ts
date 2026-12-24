/**
 * Every language the screens ship, section by section: a key's first word is
 * its section. Each section is a value of its own, imported by name, so that
 * a screen's one file holds its own words and nobody else's.
 *
 * Nobody writes a words file by hand. A screen says `t('day.title', 'Delivery
 * day')`, and `node scripts/page-strings.mjs` gathers those calls into
 * `translations/staff/en-US.json`. A new section is a line here and one in
 * `scripts/page-strings.mjs`.
 */
import dayWords from '../../../translations/staff/day.section';
import myRoundWords from '../../../translations/staff/myRound.section';
import notFinishedWords from '../../../translations/staff/notFinished.section';
import roundWords from '../../../translations/staff/round.section';
import setupWords from '../../../translations/staff/setup.section';
import sharedWords from '../../../translations/staff/shared.section';
import stopWords from '../../../translations/staff/stop.section';
import vansWords from '../../../translations/staff/vans.section';
import whereWords from '../../../translations/staff/where.section';

export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const DAY: InEveryLanguage = dayWords;
export const ROUND: InEveryLanguage = roundWords;
export const STOP: InEveryLanguage = stopWords;
export const NOT_FINISHED: InEveryLanguage = notFinishedWords;
export const WHERE: InEveryLanguage = whereWords;
export const VANS: InEveryLanguage = vansWords;
export const SETUP: InEveryLanguage = setupWords;
export const MY_ROUND: InEveryLanguage = myRoundWords;
