// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Every locale this page ships.
 *
 * en-US is EAGER because it is the fallback: a key with no translation in
 * the reader's language still has to render a word. The other seven are
 * dynamic imports, but the build inlines them into `page.js`: the host serves
 * an add-on's bundle only at the paths its manifest names, so a language in a
 * chunk of its own could never be fetched.
 */
import enUS from './en-US.js';

export const EN_US = enUS;

export const LOCALE_CHUNKS: Record<string, () => Promise<{ default: Record<string, string> }>> = {
  'ar-EG': () => import('./ar-EG.js'),
  'cs-CZ': () => import('./cs-CZ.js'),
  'da-DK': () => import('./da-DK.js'),
  'de-DE': () => import('./de-DE.js'),
  'fr-FR': () => import('./fr-FR.js'),
  'zh-CN': () => import('./zh-CN.js'),
  'zh-TW': () => import('./zh-TW.js'),
};
