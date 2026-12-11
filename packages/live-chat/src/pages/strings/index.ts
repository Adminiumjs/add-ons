/**
 * Every language the screens ship, section by section: the inbox, a thread,
 * the side rail, the settings, the answers, and the words they share.
 */
import answersWords from '../../../translations/staff/answers.section';
import inboxWords from '../../../translations/staff/inbox.section';
import railWords from '../../../translations/staff/rail.section';
import settingsWords from '../../../translations/staff/settings.section';
import sharedWords from '../../../translations/staff/shared.section';
import threadWords from '../../../translations/staff/thread.section';

export type Section = 'shared' | 'inbox' | 'thread' | 'rail' | 'settings' | 'answers';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const INBOX: InEveryLanguage = inboxWords;
export const THREAD: InEveryLanguage = threadWords;
export const RAIL: InEveryLanguage = railWords;
export const SETTINGS: InEveryLanguage = settingsWords;
export const ANSWERS: InEveryLanguage = answersWords;

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
