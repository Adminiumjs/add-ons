/**
 * Every language the screens ship, section by section: the list of pages,
 * the funnels, the editor, and the words they share.
 */
import editorWords from '../../../translations/staff/editor.section';
import funnelsWords from '../../../translations/staff/funnels.section';
import listWords from '../../../translations/staff/list.section';
import sharedWords from '../../../translations/staff/shared.section';

export type Section = 'shared' | 'list' | 'funnels' | 'editor';
export type Words = Readonly<Record<string, string>>;
/** One section in every language, by language tag. en-US is the fallback. */
export type InEveryLanguage = Readonly<Record<string, Words>>;

export const SHARED: InEveryLanguage = sharedWords;
export const LIST: InEveryLanguage = listWords;
export const FUNNELS: InEveryLanguage = funnelsWords;
export const EDITOR: InEveryLanguage = editorWords;

export const LOCALE_TAGS = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
