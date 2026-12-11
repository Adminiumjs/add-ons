/**
 * THE MANIFEST'S WORDS, IN EIGHT LANGUAGES.
 *
 * Every name a person reads in the dashboard — a table, a column, a choice, a
 * role — is written where it is used by its English, `w('Sizes shown in')`;
 * its other languages are the package's words (`translations/manifest/<tag>.json`,
 * keyed by the English), where the people who run Adminium can change them.
 * Where one English needs two translations, the place that needs the second
 * says it: `w('Offered', { 'zh-CN': '提供状态' })`. `scripts/manifest.mjs` puts
 * them where the manifest wants them.
 */
import manifestArEG from '../../translations/manifest/ar-EG.json' with { type: 'json' };
import manifestCsCZ from '../../translations/manifest/cs-CZ.json' with { type: 'json' };
import manifestDaDK from '../../translations/manifest/da-DK.json' with { type: 'json' };
import manifestDeDE from '../../translations/manifest/de-DE.json' with { type: 'json' };
import manifestEnUS from '../../translations/manifest/en-US.json' with { type: 'json' };
import manifestFrFR from '../../translations/manifest/fr-FR.json' with { type: 'json' };
import manifestZhCN from '../../translations/manifest/zh-CN.json' with { type: 'json' };
import manifestZhTW from '../../translations/manifest/zh-TW.json' with { type: 'json' };
import sharedArEG from '../../translations/shared/ar-EG.json' with { type: 'json' };
import sharedCsCZ from '../../translations/shared/cs-CZ.json' with { type: 'json' };
import sharedDaDK from '../../translations/shared/da-DK.json' with { type: 'json' };
import sharedDeDE from '../../translations/shared/de-DE.json' with { type: 'json' };
import sharedEnUS from '../../translations/shared/en-US.json' with { type: 'json' };
import sharedFrFR from '../../translations/shared/fr-FR.json' with { type: 'json' };
import sharedZhCN from '../../translations/shared/zh-CN.json' with { type: 'json' };
import sharedZhTW from '../../translations/shared/zh-TW.json' with { type: 'json' };

export const LOCALES = ['en-US', 'de-DE', 'fr-FR', 'da-DK', 'cs-CZ', 'ar-EG', 'zh-CN', 'zh-TW'] as const;
export type Locale = (typeof LOCALES)[number];
export type Words = Readonly<Record<Locale, string>>;

type Part = Readonly<Record<Locale, Readonly<Record<string, string>>>>;
const MANIFEST: Part = { 'en-US': manifestEnUS, 'de-DE': manifestDeDE, 'fr-FR': manifestFrFR, 'da-DK': manifestDaDK, 'cs-CZ': manifestCsCZ, 'ar-EG': manifestArEG, 'zh-CN': manifestZhCN, 'zh-TW': manifestZhTW };
const SHARED: Part = { 'en-US': sharedEnUS, 'de-DE': sharedDeDE, 'fr-FR': sharedFrFR, 'da-DK': sharedDaDK, 'cs-CZ': sharedCsCZ, 'ar-EG': sharedArEG, 'zh-CN': sharedZhCN, 'zh-TW': sharedZhTW };

/** Every language of one word of a part, or a sentence saying which is missing. */
const inEvery = (part: Part, key: string, own: Partial<Record<Locale, string>>, file: string): Words =>
  Object.fromEntries(
    LOCALES.map((tag) => {
      const word = own[tag] ?? part[tag][key];
      if (word === undefined) throw new Error(`translations/${file}/${tag}.json has no word for "${key}".`);
      return [tag, word];
    }),
  ) as Words;

/** A manifest label in every language, by its English; `own` holds this place's word where it is not the folder's. */
export const w = (en: string, own: Partial<Record<Locale, string>> = {}): Words => inEvery(MANIFEST, en, own, 'manifest');

/**
 * What the add-on is, in one sentence. The manifest's own `description` is a
 * message with an English fallback (that is all it takes); these are the eight
 * languages of the same sentence, for a listing that shows it in the reader's.
 */
export const DESCRIPTION: Words = inEvery(SHARED, 'description', {}, 'shared');

/* ── words many tables share ─────────────────────────────────────────────── */

export const W = {
  app: w('App'),
  name: w('Name'),
  position: w('Order in the list'),
  base: w('Base'),
  piece: w('Piece'),
  area: w('Area'),
  readyDesign: w('Ready-made design'),
  feature: w('Priced feature'),
  side: w('Side'),
  code: w('Code'),
  key: w('Key'),
  rules: w('Rules'),
  receipt: w('Made by the posting'),
  required: w('Required'),
  left: w('From the left edge (mm)'),
  top: w('From the top edge (mm)'),
  width: w('Width (mm)'),
  height: w('Height (mm)'),
  active: w('Offered'),
};

/** The two sides of a page. */
export const SIDES = {
  front: w('Front'),
  back: w('Back'),
};

/* ── roles ───────────────────────────────────────────────────────────────── */

export const ROLE_NAMES = {
  designer: w('Customiser designer'),
  reader: w('Customiser reader'),
};

/* ── the shop's screens ──────────────────────────────────────────────────── */

/** The set-up page's name in the sidebar, and the record panels' tab name. */
export const PAGE_TITLE = w('Customising set-up');
export const PANEL_TITLE = w('Customising');
