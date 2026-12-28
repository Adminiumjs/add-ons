/**
 * Writes `manifest.json` from `src/manifest/`, and the English of its labels
 * to `translations/manifest/en-US.json`.
 *
 *   node scripts/manifest.mjs           writes both
 *   node scripts/manifest.mjs --check   writes nothing; fails when one is behind
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { jsonText } from '../../../scripts/words/folder.mjs';
import { labelMaps, readManifest, syncedManifest } from '../../../scripts/words/manifest-words.mjs';
import { manifest } from '../src/manifest/index.ts';
import { REASONS } from '../src/manifest/seeds.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = (path) => resolve(root, path);
const read = (path) => (existsSync(at(path)) ? readFileSync(at(path), 'utf8') : '');

/** The files as they should be, by path. */
export function written() {
  const made = manifest(JSON.parse(read('package.json')).version);
  const english = readManifest(made).words.manifest['en-US'];
  const out = { 'translations/manifest/en-US.json': jsonText(Object.fromEntries(Object.entries(english).sort(([a], [b]) => (a < b ? -1 : 1)))) };
  const { languages } = JSON.parse(read('translations/index.json'));
  const folder = { 'en-US': english };
  for (const tag of languages.filter((one) => one !== 'en-US')) {
    const path = `translations/manifest/${tag}.json`;
    // The reasons ship in every language as rows; the folder holds the same words, so that a translator finds them in one place.
    const words = { ...JSON.parse(read(path) || '{}') };
    for (const { names } of REASONS) words[names['en-US']] ??= names[tag];
    folder[tag] = words;
    out[path] = jsonText(words);
  }
  // Every label in every language there is: the sync afterwards only keeps languages a label already has.
  for (const map of labelMaps(made)) for (const tag of languages) if (tag !== 'en-US' && folder[tag][map['en-US']] !== undefined) map[tag] ??= folder[tag][map['en-US']];
  out['manifest.json'] = syncedManifest(`${JSON.stringify(made, null, 2)}\n`, folder);
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [path, text] of Object.entries(written())) {
    if (read(path) === text) continue;
    if (process.argv.includes('--check')) {
      console.error(`${path} is behind src/manifest: run \`node scripts/manifest.mjs\`.`);
      process.exitCode = 1;
    } else {
      writeFileSync(at(path), text);
      console.log(`${path} written`);
    }
  }
}
