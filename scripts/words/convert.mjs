/**
 * MOVES AN ADD-ON'S WORDS INTO ITS `translations/` FOLDER.
 *
 *   node scripts/words/convert.mjs <package> [--out <dir>] [--rewire]
 *
 * Runs the codemod for each layout the package keeps words in (the table
 * below), merges what they return and writes `translations/` into the
 * package, or into `<dir>/<package>` with `--out` to look at it first.
 * `--rewire` also makes the folder the source: the page bundle's
 * `strings/index.ts` imports the folder's JSON and the language modules
 * go, `scripts/page-strings.mjs` writes the English into the folder, the
 * manifest's split words are written beside it, and `package.json` ships
 * the folder and builds the manifest's labels and a host bundle's
 * `src/i18n/strings.ts` from it (`sync.mjs`). Every other
 * reader of the old modules is rewired by a person, and the table says
 * which: a package is converted when `npm test` and `npm run build` pass and
 * its bundle's words are the same as before.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import * as browserStrings from './browser-strings.mjs';
import { folderFiles, mergeWords, writeFolder } from './folder.mjs';
import * as i18nStrings from './i18n-strings.mjs';
import * as manifestWords from './manifest-words.mjs';
import { thinScript } from './page-english.mjs';
import * as pageStrings from './page-strings.mjs';
import * as serverWords from './server-words.mjs';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../..');

/**
 * Each add-on with words of its own: the folder's plural form and the
 * layouts it keeps words in. `pages` is a page bundle's words (`dir`, part);
 * `browser` the words of a screen on a shop's page; `strings` the host
 * bundle (`src/i18n/strings.ts`); `server` a server module's; `named` one
 * word a module exports in every language, under a key; `manifest` the
 * manifest's inline labels. A package with page words is `icu`; one with
 * only host-bundle words is `pipe` (they have no plural forms).
 *
 * Not here: calendar-console (`en.ts` and one `translations.json`), moved
 * by hand; invoices' `kinds.ts`
 * labels, which Adminium reads through the document contract. A manifest
 * built from row tuples is read here as the built manifest, and its rows are
 * rewritten to their English by `rows.mjs`.
 */
export const PACKAGES = {
  'barcode-labels': { plural: 'pipe', strings: {} },
  customiser: {
    plural: 'icu',
    pages: { dir: 'src/pages/strings', part: 'staff' },
    browser: true,
    manifest: true,
    named: [{ file: 'src/manifest/words.ts', name: 'DESCRIPTION', key: 'description', part: 'shared' }],
  },
  'design-studio': { plural: 'pipe', strings: {} },
  forms: { plural: 'icu', pages: { dir: 'src/pages/strings', part: 'staff' }, manifest: true },
  'google-reviews': {
    plural: 'icu',
    server: [
      { file: 'src/pages/settings/words.ts', shape: 'table', words: 'PAGE_WORDS', prefix: 'settings', part: 'staff' },
      { file: 'src/frame/words.ts', shape: 'table', words: 'BOX_WORDS', prefix: 'box', holes: { stars: 'rating', count: 'count' } },
    ],
    manifest: true,
  },
  'holiday-calendars': { plural: 'pipe', strings: {}, manifest: true },
  'import-canva': { plural: 'pipe', strings: {} },
  inventory: { plural: 'icu', pages: { dir: 'src/pages/strings', part: 'staff' }, manifest: true },
  invoices: {
    plural: 'icu',
    strings: {},
    // One language a chunk, loaded when the page opens: `index.ts` is rewired by hand.
    pages: { dir: 'src/page/strings', part: 'staff', byHand: true },
    server: [{ file: 'src/render/words.ts', shape: 'byLanguage', prefix: 'render' }],
    manifest: true,
  },
  'lead-finder': { plural: 'icu', pages: { dir: 'src/pages/strings', part: 'staff' }, manifest: true },
  'live-chat': { plural: 'icu', pages: { dir: 'src/pages/strings', part: 'staff' }, manifest: true },
  offers: {
    plural: 'icu',
    pages: { dir: 'src/pages/strings', part: 'staff' },
    server: [{ file: 'src/documents/words.ts', shape: 'byWord', prefix: 'documents' }],
    manifest: true,
  },
  pages: { plural: 'icu', pages: { dir: 'src/pages/strings', part: 'staff' }, manifest: true },
  personalizer: { plural: 'pipe', strings: {} },
  'shipping-dhl': { plural: 'pipe', strings: {} },
  'shipping-kit': { plural: 'pipe', strings: {} },
  'shipping-shippo': { plural: 'pipe', strings: {} },
};

/**
 * The package's `package.json` shipping the folder and building from it:
 * `translations` packed before the papers, and the build writing the
 * manifest's labels from the folder first. Returns the new text.
 */
export function rewiredPackageJson(text) {
  const pkg = JSON.parse(text);
  const files = pkg.files ?? [];
  if (!files.includes('translations')) files.splice(Math.max(files.indexOf('manifest.json'), 0), 0, 'translations');
  pkg.files = files;
  const sync = 'node ../../scripts/words/sync.mjs && ';
  if (typeof pkg.scripts?.build === 'string' && !pkg.scripts.build.startsWith(sync)) pkg.scripts.build = `${sync}${pkg.scripts.build}`;
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

/**
 * One word a module exports in every language (`{ 'en-US': …, 'de-DE': … }`),
 * filed under a key: a message the manifest names by key, whose
 * translations the package keeps in code. Read from the module as the
 * conversion found it (`from`, when the module has since been rewired).
 */
async function namedWords(packageDir, { file, name, key, part, from }) {
  const module = await import(pathToFileURL(from ?? join(packageDir, file)).href);
  const inTags = module[name];
  if (inTags === null || typeof inTags !== 'object') throw new Error(`${file} exports no ${name}.`);
  return { [part]: Object.fromEntries(Object.entries(inTags).map(([tag, text]) => [tag, { [key]: text }])) };
}

/** Every word of a package as the codemods read it, the folder's files, and the manifest's split words. */
export async function convert(name) {
  const plan = PACKAGES[name];
  if (plan === undefined) throw new Error(`"${name}" is not in the table of add-ons with words.`);
  const packageDir = join(ROOT, 'packages', name);
  const words = {};
  let split = {};
  if (plan.strings !== undefined) mergeWords(words, await i18nStrings.read(packageDir, { addOn: name, parts: plan.strings }), i18nStrings.FILE);
  if (plan.pages !== undefined) mergeWords(words, await pageStrings.read(join(packageDir, plan.pages.dir), { part: plan.pages.part, addOn: name }), plan.pages.dir);
  if (plan.browser === true) mergeWords(words, await browserStrings.read(packageDir, { addOn: name }), browserStrings.DIR);
  for (const server of plan.server ?? []) mergeWords(words, await serverWords.read(packageDir, server), server.file);
  for (const one of plan.named ?? []) mergeWords(words, await namedWords(packageDir, one), `${one.file} ${one.name}`);
  if (plan.manifest === true) {
    const read = manifestWords.read(packageDir);
    if (Object.keys(read.words.manifest['en-US'] ?? {}).length > 0) mergeWords(words, read.words, manifestWords.MANIFEST);
    split = read.split;
  }
  return { packageDir, plan, words, split, files: folderFiles(words, { plural: plan.plural }) };
}

/** Says above a host bundle's word object where its words are changed now (`sync.mjs` writes them in). */
function noteStrings(packageDir, name) {
  const file = join(packageDir, i18nStrings.FILE);
  const text = readFileSync(file, 'utf8');
  const at = /^export const \w+ = \{$/m.exec(text);
  if (at === null) throw new Error(`${file} has no \`export const <name> = {\` line.`);
  const note = [
    '/*',
    ' * THE WORDS BELOW ARE WRITTEN FROM `translations/shared/<tag>.json`, where each',
    ` * key is written without \`addon.${name}.\`. A word is changed there, and`,
    ' * `npm run build` (or `node ../../scripts/words/sync.mjs` in the package)',
    ' * writes it here; a word changed here alone is put back by the next build,',
    " * and the repository's checks fail until the two agree. A new key goes in both.",
    ' */',
    '',
  ].join('\n');
  if (!text.includes(note)) writeFileSync(file, text.slice(0, at.index) + note + text.slice(at.index));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, ...flags] = process.argv.slice(2);
  if (name === undefined) {
    console.error('Usage: node scripts/words/convert.mjs <package> [--out <dir>] [--rewire]');
    process.exit(64);
  }
  const outAt = flags.indexOf('--out');
  const out = outAt === -1 ? null : resolve(flags[outAt + 1] ?? '.', name);
  const { packageDir, plan, words, split, files } = await convert(name);
  writeFolder(out ?? packageDir, files);
  if (out !== null) manifestWords.writeSplit(out, split);
  if (flags.includes('--rewire')) {
    if (out !== null) throw new Error('--rewire changes the package itself, so it does not go with --out.');
    if (plan.pages !== undefined && plan.pages.byHand !== true) pageStrings.rewire(join(packageDir, plan.pages.dir), { packageDir, part: plan.pages.part });
    if (plan.pages?.byHand === true) console.log(`${plan.pages.dir}/index.ts is rewired by hand: point it at translations/${plan.pages.part}/<tag>.json.`);
    manifestWords.writeSplit(packageDir, split);
    const pkgFile = join(packageDir, 'package.json');
    writeFileSync(pkgFile, rewiredPackageJson(readFileSync(pkgFile, 'utf8')));
    const script = join(packageDir, 'scripts/page-strings.mjs');
    if (plan.pages !== undefined && existsSync(script)) {
      const thin = thinScript(readFileSync(script, 'utf8'));
      if (thin === null) console.log('scripts/page-strings.mjs is not the standard one: point it at translations/staff/en-US.json by hand.');
      else writeFileSync(script, thin);
    }
    if (plan.strings !== undefined) noteStrings(packageDir, name);
    if (plan.browser === true || plan.server !== undefined) {
      console.log('The browser and server words are in the folder; their modules still read their own copies until rewired by hand.');
    }
  }
  const counts = Object.entries(words).map(([part, byTag]) => `${part} ${String(Object.keys(byTag['en-US'] ?? {}).length)}`);
  console.log(`${name}: ${counts.join(', ')} English word(s); ${String(Object.keys(split).length)} split label(s) → ${out ?? packageDir}/translations`);
}
