/**
 * Every language the screens ship, section by section: the words they share,
 * each source's words, what Adminium says, Find companies, People found, the
 * settings, the mail's preview, and the Fill in sheet.
 */
import doorWords from '../../../translations/staff/door.section';
import fillWords from '../../../translations/staff/fill.section';
import findWords from '../../../translations/staff/find.section';
import mailWords from '../../../translations/staff/mail.section';
import peopleWords from '../../../translations/staff/people.section';
import settingsWords from '../../../translations/staff/settings.section';
import sharedWords from '../../../translations/staff/shared.section';
import sourceWords from '../../../translations/staff/source.section';

export type Section = 'shared' | 'source' | 'door' | 'find' | 'people' | 'settings' | 'mail' | 'fill';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const SOURCE: InEveryLanguage = sourceWords;
export const DOOR: InEveryLanguage = doorWords;
export const FIND: InEveryLanguage = findWords;
export const PEOPLE: InEveryLanguage = peopleWords;
export const SETTINGS: InEveryLanguage = settingsWords;
export const MAIL: InEveryLanguage = mailWords;
export const FILL: InEveryLanguage = fillWords;

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
