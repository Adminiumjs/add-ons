/**
 * The Media page's words, in the eight languages it ships with: the `staff`
 * part of the package's words (`translations/staff/<tag>.json`, each under
 * `media.`), where a word is changed. A word a language lacks shows in English.
 */
import wordsArEG from '../../../translations/staff/ar-EG.json' with { type: 'json' };
import wordsCsCZ from '../../../translations/staff/cs-CZ.json' with { type: 'json' };
import wordsDaDK from '../../../translations/staff/da-DK.json' with { type: 'json' };
import wordsDeDE from '../../../translations/staff/de-DE.json' with { type: 'json' };
import wordsEnUS from '../../../translations/staff/en-US.json' with { type: 'json' };
import wordsFrFR from '../../../translations/staff/fr-FR.json' with { type: 'json' };
import wordsZhCN from '../../../translations/staff/zh-CN.json' with { type: 'json' };
import wordsZhTW from '../../../translations/staff/zh-TW.json' with { type: 'json' };

export interface PageWords {
  title: string; intro: string; upload: string; chooseFiles: string; uploading: string; uploaded: string; uploadFailed: string;
  wrongKind: string; tooLarge: string; noUpload: string; readOnly: string;
  search: string; kindFilter: string; all: string; pictures: string; videos: string; documents: string; tagFilter: string; anyTag: string;
  emptyTitle: string; emptyBody: string; noMatchTitle: string; noMatchBody: string; clearFilters: string;
  previous: string; next: string; paging: string; loadFailed: string; retry: string;
  madeWithAi: string; picture: string; video: string; document: string; noFile: string;
  close: string; fieldTitle: string; titleRequired: string; fieldAlt: string; altHint: string; fieldCaption: string; captionHint: string; captionCount: string;
  fieldTags: string; tagsHint: string; save: string; saved: string; saveFailed: string;
  download: string; copyLink: string; copied: string; copyFailed: string;
  delete: string; deleteTitle: string; deleteBody: string; cancel: string; deleted: string; deleteFailed: string;
  kind: string; source: string; madeFor: string; added: string; aiNote: string; openPdf: string;
}

const PREFIX = 'media.';
/** The fields the folder holds; a field of `PageWords` it lacks is a compile error just below. */
type Held = { [K in keyof typeof wordsEnUS as K extends `${typeof PREFIX}${infer Field}` ? Field : never]: string };
const everyFieldHeld: [Exclude<keyof PageWords, keyof Held>] extends [never] ? true : never = true;
void everyFieldHeld;

function page(words: Readonly<Record<string, string>>): PageWords {
  const english: Readonly<Record<string, string>> = wordsEnUS;
  return Object.fromEntries(
    Object.keys(english)
      .filter((key) => key.startsWith(PREFIX))
      .map((key) => [key.slice(PREFIX.length), words[key] ?? english[key]]),
  ) as unknown as PageWords;
}

export const PAGE_WORDS: Readonly<Record<string, PageWords>> = {
  'en-US': page(wordsEnUS),
  'de-DE': page(wordsDeDE),
  'fr-FR': page(wordsFrFR),
  'da-DK': page(wordsDaDK),
  'cs-CZ': page(wordsCsCZ),
  'ar-EG': page(wordsArEG),
  'zh-CN': page(wordsZhCN),
  'zh-TW': page(wordsZhTW),
};

/** The words of a language, else of another of its region, else English. */
export function pageWords(tag: string): PageWords {
  const base = tag.split('-')[0];
  return PAGE_WORDS[tag] ?? Object.entries(PAGE_WORDS).find(([one]) => one.split('-')[0] === base)?.[1] ?? PAGE_WORDS['en-US']!;
}

/** A sentence with its `{name}` places filled; a place with no value is left as written. */
export function fill(sentence: string, values: Readonly<Record<string, string | number>>): string {
  return sentence.replace(/\{(\w+)\}/g, (whole, name: string) => (values[name] === undefined ? whole : String(values[name])));
}
