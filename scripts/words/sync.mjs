/**
 * WRITES WHAT A PACKAGE SHIPS TODAY FROM ITS `translations/` FOLDER.
 *
 *   node ../../scripts/words/sync.mjs [--check]     (in a package)
 *
 * An Adminium that does not read the folder yet reads a package's words where
 * it always has. A page bundle imports its sections from the folder, so the
 * build carries them; the other copies are files, and this writes them: the
 * manifest's inline labels from the folder's `manifest` part (keeping the
 * words `manifest.split.json` lists), and a host bundle's
 * `src/i18n/strings.ts`, which the apps that run it copy as it is, from its
 * `shared` part. `--check` writes nothing and fails when a file is behind the
 * folder; the repository's suite runs the same comparison.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { readFolder } from './folder.mjs';
import { MANIFEST, readSplit, syncedManifest } from './manifest-words.mjs';
import { FILE as STRINGS, syncedStrings } from './strings-file.mjs';

/** The package's manifest as the folder says it should read, and what it reads now; null when the package has none. */
export function manifestState(packageDir) {
  const folder = readFolder(packageDir);
  if (folder === null) throw new Error(`${packageDir} has no translations/index.json.`);
  const file = join(packageDir, MANIFEST);
  if (!existsSync(file)) return null;
  const now = readFileSync(file, 'utf8');
  const next = folder.words.manifest === undefined ? now : syncedManifest(now, folder.words.manifest, readSplit(packageDir));
  return { file, now, next };
}

/** The host bundle's strings file as the folder says it should read, and what it reads now; null when the package has none. */
export function stringsState(packageDir) {
  const file = join(packageDir, STRINGS);
  if (!existsSync(file)) return null;
  const folder = readFolder(packageDir);
  if (folder === null) throw new Error(`${packageDir} has no translations/index.json.`);
  const now = readFileSync(file, 'utf8');
  return { file, now, next: syncedStrings(now, { addOn: basename(packageDir), folder: folder.words.shared ?? {} }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const behind = [manifestState(process.cwd()), stringsState(process.cwd())].filter((state) => state !== null && state.now !== state.next);
  for (const { file, next } of behind) {
    if (process.argv.includes('--check')) {
      console.error(`${file} is behind translations/: run \`node ../../scripts/words/sync.mjs\`.`);
      process.exitCode = 1;
    } else {
      writeFileSync(file, next);
      console.log(`${file}: it now says what translations/ says.`);
    }
  }
}
