/**
 * Every language the screens ship, section by section: a screen that asks for
 * three sections is built with those three and no other.
 */
import awayWords from '../../../translations/staff/away.section';
import hoursWords from '../../../translations/staff/hours.section';
import meWords from '../../../translations/staff/me.section';
import oldWords from '../../../translations/staff/old.section';
import payWords from '../../../translations/staff/pay.section';
import sayWords from '../../../translations/staff/say.section';
import warnWords from '../../../translations/staff/warn.section';
import weekWords from '../../../translations/staff/week.section';
import refusalWords from '../../../translations/staff/refusal.section';
import requestsWords from '../../../translations/staff/requests.section';
import startWords from '../../../translations/staff/start.section';
import setupWords from '../../../translations/staff/setup.section';
import sharedWords from '../../../translations/staff/shared.section';
import tabletsWords from '../../../translations/staff/tablets.section';

export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
/** What a page says before there is any place. */
export const START: InEveryLanguage = startWords;
/** Writing down that somebody is away. */
export const AWAY: InEveryLanguage = awayWords;
export const REFUSAL: InEveryLanguage = refusalWords;
export const WEEK: InEveryLanguage = weekWords;
export const SAY: InEveryLanguage = sayWords;
export const WARN: InEveryLanguage = warnWords;
export const REQUESTS: InEveryLanguage = requestsWords;
export const HOURS: InEveryLanguage = hoursWords;
export const PAY: InEveryLanguage = payWords;
export const OLD: InEveryLanguage = oldWords;
export const SETUP: InEveryLanguage = setupWords;
export const TABLETS: InEveryLanguage = tabletsWords;
export const ME: InEveryLanguage = meWords;
