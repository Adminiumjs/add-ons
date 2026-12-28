/** Writes `manifest.json` from `src/manifest/`, and the English labels it holds into `translations/`. `--check` writes nothing and fails when a file is behind. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ENGLISH, jsonText } from '../../../scripts/words/folder.mjs';
import { labelMaps, syncedManifest } from '../../../scripts/words/manifest-words.mjs';
import { buildManifest } from '../src/manifest/index.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** What the two files should say. */
export function manifestFiles() {
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const manifest = buildManifest(version);
  const { languages } = JSON.parse(readFileSync(join(ROOT, 'translations/index.json'), 'utf8'));
  const english = Object.fromEntries(labelMaps(manifest).map((map) => [map[ENGLISH], map[ENGLISH]]));
  // Every other language as the folder has it: a word it lacks stays English until it is translated.
  const folder = Object.fromEntries(languages.map((tag) => {
    const file = join(ROOT, 'translations/manifest', `${tag}.json`);
    return [tag, tag === ENGLISH || !existsSync(file) ? (tag === ENGLISH ? english : {}) : JSON.parse(readFileSync(file, 'utf8'))];
  }));
  for (const map of labelMaps(manifest)) for (const tag of languages) if (tag !== ENGLISH && folder[tag][map[ENGLISH]] !== undefined) map[tag] = folder[tag][map[ENGLISH]];
  return { 'manifest.json': syncedManifest(jsonText(manifest), folder, {}), [`translations/manifest/${ENGLISH}.json`]: jsonText(english) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const [name, text] of Object.entries(manifestFiles())) {
    const file = join(ROOT, name);
    if (existsSync(file) && readFileSync(file, 'utf8') === text) continue;
    if (process.argv.includes('--check')) {
      console.error(`${name} is behind src/manifest: run \`npm run manifest\`.`);
      process.exitCode = 1;
    } else writeFileSync(file, text);
  }
}
