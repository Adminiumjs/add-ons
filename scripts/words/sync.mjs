/**
 * WRITES WHAT A PACKAGE SHIPS TODAY FROM ITS `translations/` FOLDER.
 *
 *   node ../../scripts/words/sync.mjs [--check]     (in a package)
 *
 * An Adminium that does not read the folder yet reads a package's words where
 * it always has. The page bundle imports the folder's JSON, so the build
 * carries it; the manifest's inline labels are the other copy, and this
 * writes them from the folder's `manifest` part (keeping the words
 * `manifest.split.json` lists). `--check` writes nothing and fails when the
 * manifest is behind the folder; each converted package's suite runs the
 * same comparison.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readFolder } from './folder.mjs';
import { MANIFEST, readSplit, syncedManifest } from './manifest-words.mjs';

/** The package's manifest as the folder says it should read, and what it reads now. */
export function manifestState(packageDir) {
  const folder = readFolder(packageDir);
  if (folder === null) throw new Error(`${packageDir} has no translations/index.json.`);
  const file = join(packageDir, MANIFEST);
  const now = readFileSync(file, 'utf8');
  const next = folder.words.manifest === undefined ? now : syncedManifest(now, folder.words.manifest, readSplit(packageDir));
  return { file, now, next };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { file, now, next } = manifestState(process.cwd());
  if (process.argv.includes('--check')) {
    if (now !== next) {
      console.error(`${file} is behind translations/manifest: run \`node ../../scripts/words/sync.mjs\`.`);
      process.exit(1);
    }
  } else if (now !== next) {
    writeFileSync(file, next);
    console.log(`${file}: its labels now say what translations/manifest says.`);
  }
}
