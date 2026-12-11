/**
 * The settings screen's words, in the eight languages it ships with: the
 * `staff` part of the package's words (`translations/staff/<tag>.json`, each
 * under `settings.`), where a word is changed. A word a language lacks shows in English.
 */
import settingsArEG from '../../../translations/staff/ar-EG.json' with { type: 'json' };
import settingsCsCZ from '../../../translations/staff/cs-CZ.json' with { type: 'json' };
import settingsDaDK from '../../../translations/staff/da-DK.json' with { type: 'json' };
import settingsDeDE from '../../../translations/staff/de-DE.json' with { type: 'json' };
import settingsEnUS from '../../../translations/staff/en-US.json' with { type: 'json' };
import settingsFrFR from '../../../translations/staff/fr-FR.json' with { type: 'json' };
import settingsZhCN from '../../../translations/staff/zh-CN.json' with { type: 'json' };
import settingsZhTW from '../../../translations/staff/zh-TW.json' with { type: 'json' };

export interface PageWords {
  title: string; ready: string; notSet: string; intro: string; app: string;
  placeLabel: string; how: string; how1: string; how2: string; how3: string; finder: string; placeBad: string;
  keyLabel: string; keyHelp: string; keyBad: string;
  required: string; restrictTitle: string; restrictBody: string; chipsNote: string; copy: string; copied: string; restrictedTick: string;
  guardTitle: string; guardApis: string; guardQuota: string; bill: string;
  whereTitle: string; booking: string; bookingSub: string; reviews: string; reviewsSub: string; site: string; siteSub: string;
  testTitle: string; test: string; tickFirst: string; whatSay: string; see: string; nothing: string; testNote: string; frameTitle: string; testFailed: string;
  save: string; saved: string; saveFailed: string; noApp: string; noPermission: string; notAffiliated: string;
}

const SETTINGS = 'settings.';
/** The fields the folder holds; a field of `PageWords` it lacks is a compile error just below. */
type Held = { [K in keyof typeof settingsEnUS as K extends `${typeof SETTINGS}${infer Field}` ? Field : never]: string };
const everyFieldHeld: [Exclude<keyof PageWords, keyof Held>] extends [never] ? true : never = true;
void everyFieldHeld;

function page(words: Readonly<Record<string, string>>): PageWords {
  const english: Readonly<Record<string, string>> = settingsEnUS;
  return Object.fromEntries(
    Object.keys(english)
      .filter((key) => key.startsWith(SETTINGS))
      .map((key) => [key.slice(SETTINGS.length), words[key] ?? english[key]]),
  ) as unknown as PageWords;
}

export const PAGE_WORDS: Readonly<Record<string, PageWords>> = {
  'en-US': page(settingsEnUS),
  'de-DE': page(settingsDeDE),
  'fr-FR': page(settingsFrFR),
  'da-DK': page(settingsDaDK),
  'cs-CZ': page(settingsCsCZ),
  'ar-EG': page(settingsArEG),
  'zh-CN': page(settingsZhCN),
  'zh-TW': page(settingsZhTW),
};

export function pageWords(tag: string): PageWords {
  const base = tag.split('-')[0];
  return PAGE_WORDS[tag] ?? Object.entries(PAGE_WORDS).find(([one]) => one.split('-')[0] === base)?.[1] ?? PAGE_WORDS['en-US']!;
}
