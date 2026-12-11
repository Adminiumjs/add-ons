/**
 * The box's own words, in the eight languages. It can fetch nothing, so they
 * ride in its one file: the `customer` part of the package's words
 * (`translations/customer/<tag>.json`, each under `box.`), where a word is
 * changed. `stars` and `count` are messages with a hole, `{rating}` and
 * `{count}`. A word a language lacks shows in English.
 */
import boxArEG from '../../translations/customer/ar-EG.json' with { type: 'json' };
import boxCsCZ from '../../translations/customer/cs-CZ.json' with { type: 'json' };
import boxDaDK from '../../translations/customer/da-DK.json' with { type: 'json' };
import boxDeDE from '../../translations/customer/de-DE.json' with { type: 'json' };
import boxEnUS from '../../translations/customer/en-US.json' with { type: 'json' };
import boxFrFR from '../../translations/customer/fr-FR.json' with { type: 'json' };
import boxZhCN from '../../translations/customer/zh-CN.json' with { type: 'json' };
import boxZhTW from '../../translations/customer/zh-TW.json' with { type: 'json' };

export interface BoxWords {
  loading: string;
  stars: (rating: string) => string;
  count: (n: string) => string;
  order: string;
  readAll: string;
  reviewUs: string;
  none: string;
  failed: string;
  open: string;
}

const BOX = 'box.';
type Message = { [K in keyof BoxWords]: BoxWords[K] extends string ? K : never }[keyof BoxWords];
/** The fields the folder holds; a field of `BoxWords` it lacks is a compile error just below. */
type Held = { [K in keyof typeof boxEnUS as K extends `${typeof BOX}${infer Field}` ? Field : never]: string };
const everyFieldHeld: [Exclude<keyof BoxWords, keyof Held>] extends [never] ? true : never = true;
void everyFieldHeld;

function box(words: Readonly<Record<string, string>>): BoxWords {
  const english: Readonly<Record<string, string>> = boxEnUS;
  const say = (field: string): string => words[`${BOX}${field}`] ?? english[`${BOX}${field}`] ?? '';
  const fields = Object.fromEntries(
    Object.keys(english)
      .filter((key) => key.startsWith(BOX))
      .map((key) => [key.slice(BOX.length), say(key.slice(BOX.length))]),
  ) as Record<Message, string>;
  return {
    ...fields,
    stars: (rating) => say('stars').replace('{rating}', rating),
    count: (count) => say('count').replace('{count}', count),
  };
}

export const BOX_WORDS: Readonly<Record<string, BoxWords>> = {
  'en-US': box(boxEnUS),
  'de-DE': box(boxDeDE),
  'fr-FR': box(boxFrFR),
  'da-DK': box(boxDaDK),
  'cs-CZ': box(boxCsCZ),
  'ar-EG': box(boxArEG),
  'zh-CN': box(boxZhCN),
  'zh-TW': box(boxZhTW),
};

/** The words for a language tag: the exact one, then the same language, then English. */
export function wordsFor(language: string): BoxWords {
  const base = language.split('-')[0];
  return BOX_WORDS[language] ?? Object.entries(BOX_WORDS).find(([tag]) => tag.split('-')[0] === base)?.[1] ?? BOX_WORDS['en-US']!;
}
