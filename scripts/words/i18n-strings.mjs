/**
 * CODEMOD: `src/i18n/strings.ts`, EVERY LANGUAGE IN ONE OBJECT.
 *
 * The add-ons that put words into the host's own screens (a settings panel,
 * a record's button, a slot's fill) keep them as `export const strings = {
 * 'en-US': { 'addon.<key>.<word>': text }, … }`, which the host merges into
 * its bundle under the add-on's namespace (some name it for the add-on:
 * `importCanvaStrings`). The words have no plural forms by
 * design: a count is said around, never inflected, so they are `pipe` words
 * with no `|`.
 *
 * Which part: a slot fill can be drawn on a page a customer sees (the six
 * add-ons that read `<html lang>` themselves do exactly that), and a `staff`
 * word is never sent to a customer's screen. So these are `shared` unless the
 * conversion names a narrower part for a key's first word.
 */
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { withoutAddOnPrefix } from './folder.mjs';

export const FILE = 'src/i18n/strings.ts';

/**
 * The words, as `{ part: { tag: { key: text } } }`. `parts` maps a key's
 * first word (after the prefix) to a part; any other key is `shared`.
 */
export async function read(packageDir, { addOn, parts = {} }) {
  const file = join(packageDir, FILE);
  const module = await import(pathToFileURL(file).href);
  // `strings`, or one named for the add-on (`importCanvaStrings`): the one export that is words by language.
  const found = Object.entries(module).filter(([, value]) => value !== null && typeof value === 'object' && !Array.isArray(value) && typeof value['en-US'] === 'object');
  if (found.length !== 1) throw new Error(`${file} exports ${String(found.length)} objects of words by language, and this reads exactly one.`);
  const out = {};
  for (const [tag, words] of Object.entries(found[0][1])) {
    for (const [fullKey, text] of Object.entries(words)) {
      if (!fullKey.startsWith(`addon.${addOn}.`)) throw new Error(`${file}: "${fullKey}" (${tag}) is not under addon.${addOn}.`);
      const key = withoutAddOnPrefix(fullKey, addOn);
      const part = parts[key.split('.')[0]] ?? 'shared';
      ((out[part] ??= {})[tag] ??= {})[key] = text;
    }
  }
  return out;
}
