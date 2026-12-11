/**
 * THE ENGLISH OF BOTH CALENDAR SCREENS: `translations/staff/en-US.json`, where
 * a word is changed. The other seven languages are beside it, and
 * `words.test.ts` holds them to the same keys and the same `{slots}`.
 *
 * Google's and Microsoft's own labels stay in English in every language, because
 * they are what the person sees on those pages. Their labels were read on
 * 2026-11-21; a renamed button is a one-line change there.
 *
 * The keys run in the screens' order: the page (from `whatOne`), the setup
 * card (`setupTitle`), the instant card (`instantTitle`), the accounts
 * (`accountsTitle`), a row's detail (`calendarsTitle`) and the guide (`backTo`).
 */
import enUS from '../../translations/staff/en-US.json' with { type: 'json' };

export const EN = enUS;

export type WordKey = keyof typeof EN;
export type Words = Readonly<Record<WordKey, string>>;
