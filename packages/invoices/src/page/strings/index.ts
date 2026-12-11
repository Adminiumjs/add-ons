// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Every locale this page ships: the `staff` part of the package's words
 * (`translations/staff/<tag>.json`), where a word is changed.
 *
 * en-US is EAGER because it is the fallback: a key with no translation in
 * the reader's language still has to render a word. The other seven are
 * dynamic imports, but the build inlines them into `page.js`: the host serves
 * an add-on's bundle only at the paths its manifest names, so a language in a
 * chunk of its own could never be fetched.
 */
import enUS from '../../../translations/staff/en-US.json' with { type: 'json' };

export const EN_US: Readonly<Record<string, string>> = enUS;

export const LOCALE_CHUNKS: Record<string, () => Promise<{ default: Record<string, string> }>> = {
  'ar-EG': () => import('../../../translations/staff/ar-EG.json', { with: { type: 'json' } }),
  'cs-CZ': () => import('../../../translations/staff/cs-CZ.json', { with: { type: 'json' } }),
  'da-DK': () => import('../../../translations/staff/da-DK.json', { with: { type: 'json' } }),
  'de-DE': () => import('../../../translations/staff/de-DE.json', { with: { type: 'json' } }),
  'fr-FR': () => import('../../../translations/staff/fr-FR.json', { with: { type: 'json' } }),
  'zh-CN': () => import('../../../translations/staff/zh-CN.json', { with: { type: 'json' } }),
  'zh-TW': () => import('../../../translations/staff/zh-TW.json', { with: { type: 'json' } }),
};
