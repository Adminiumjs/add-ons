/**
 * CODEMOD: A PAGE BUNDLE'S WORDS, ONE MODULE PER LANGUAGE.
 *
 * The add-ons with screens of their own keep them as `<dir>/<tag>.ts`, one
 * module per language, each exporting one object per section (`shared`,
 * `list`, …) whose keys start with the section's name; a section may be
 * re-exported from a module of its own (`export { editor } from
 * './editor/en-US.ts'`). `strings/index.ts` imports the eight modules and
 * hands each section, in every language, to the screens. The words are ICU
 * MessageFormat.
 *
 *   src/pages/strings/<tag>.ts     the dashboard screens  → part `staff`
 *   src/browser/strings/<tag>.ts   a screen on a shop's own page → part `customer`
 *
 * `read` returns the words, every section of a language in one object in the
 * order the English module writes its sections. `rewire` makes the folder
 * the source: `strings/index.ts` imports the part's JSON files instead and
 * splits each language by section (a key's first word), so every screen gets
 * the same objects it got before, and the language modules are deleted.
 */
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

import { ENGLISH, withoutAddOnPrefix } from './folder.mjs';

const TAG_FILE = /^([a-z]{2,3}-[A-Z]{2})\.ts$/;

/** The section names a module exports, in the order its source writes them. */
function sectionOrder(file) {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(/^export (?:const (\w+)\b|\{ (\w+) \} from)/gm)].map((match) => match[1] ?? match[2]);
}

/** The language modules in `dir`, by tag. */
export function languageModules(dir) {
  return Object.fromEntries(
    readdirSync(dir)
      .map((name) => TAG_FILE.exec(name))
      .filter((match) => match !== null)
      .map((match) => [match[1], join(dir, match[0])]),
  );
}

/**
 * The words of `dir`, as `{ [part]: { tag: { key: text } } }`. Throws on a
 * section key that does not start with its section's name: the folder is
 * flat, and the section is how the screens get their words back out of it.
 */
export async function read(dir, { part, addOn }) {
  const modules = languageModules(dir);
  if (modules[ENGLISH] === undefined) throw new Error(`${dir} has no ${ENGLISH}.ts.`);
  const order = sectionOrder(modules[ENGLISH]);
  const byTag = {};
  for (const [tag, file] of Object.entries(modules)) {
    const module = await import(pathToFileURL(file).href);
    if (order.length === 0 && typeof module.default === 'object') {
      // One flat object per language (`export default { … }`): no sections to keep apart.
      byTag[tag] = Object.fromEntries(Object.entries(module.default).map(([key, text]) => [withoutAddOnPrefix(key, addOn), text]));
      continue;
    }
    const words = {};
    for (const section of order) {
      const own = module[section];
      if (own === undefined) continue;
      for (const [key, text] of Object.entries(own)) {
        if (!key.startsWith(`${section}.`)) throw new Error(`${file}: "${key}" is in the section "${section}" and does not start with "${section}.".`);
        words[withoutAddOnPrefix(key, addOn)] = text;
      }
    }
    const stray = Object.keys(module).filter((name) => !order.includes(name) && typeof module[name] === 'object');
    if (stray.length > 0) throw new Error(`${file} exports ${stray.join(', ')}, which ${ENGLISH}.ts does not.`);
    byTag[tag] = words;
  }
  return { [part]: byTag };
}

const IMPORT_LINE = /^import \* as (\w+) from '\.\/([a-z]{2,3}-[A-Z]{2})\.ts';\n/gm;

/**
 * `strings/index.ts` reading the folder: each `import * as deDE from
 * './de-DE.ts'` becomes the part's JSON, split by section into an object of
 * the same shape. Returns the new text, or throws when the index is not the
 * shape this knows (a person rewires that one).
 */
export function rewiredIndex(indexText, { indexDir, packageDir, part }) {
  const imports = [...indexText.matchAll(IMPORT_LINE)];
  if (imports.length === 0) throw new Error('The index imports no language module as `import * as x from \'./<tag>.ts\'`; rewire it by hand.');
  const folder = relative(indexDir, join(packageDir, 'translations', part)).split('\\').join('/');
  const jsonImports = imports.map(([, name, tag]) => `import ${name}Words from '${folder}/${tag}.json' with { type: 'json' };\n`).join('');
  const split = [
    '',
    "/** One language's words, by section: a key's first word names its section. */",
    'const bySection = (words: Readonly<Record<string, string>>): Readonly<Record<string, Readonly<Record<string, string>>>> => {',
    '  const out: Record<string, Record<string, string>> = {};',
    "  for (const [key, text] of Object.entries(words)) (out[key.slice(0, key.indexOf('.'))] ??= {})[key] = text;",
    '  return out;',
    '};',
    ...imports.map(([, name]) => `const ${name} = bySection(${name}Words);`),
    '',
  ].join('\n');
  let first = true;
  return indexText.replace(IMPORT_LINE, () => {
    if (!first) return '';
    first = false;
    return `${jsonImports}${split}`;
  });
}

/** Rewires `<dir>/index.ts` to the folder and deletes the language modules (and the folders their sections live in). */
export function rewire(dir, { packageDir, part }) {
  const indexFile = join(dir, 'index.ts');
  const next = rewiredIndex(readFileSync(indexFile, 'utf8'), { indexDir: dir, packageDir, part });
  const modules = languageModules(dir);
  const ownFolders = new Set();
  for (const file of Object.values(modules)) {
    for (const match of readFileSync(file, 'utf8').matchAll(/^export \{ \w+ \} from '\.\/([^']+)';/gm)) ownFolders.add(dirname(join(dir, match[1])));
  }
  writeFileSync(indexFile, next);
  for (const file of Object.values(modules)) rmSync(file);
  for (const folder of ownFolders) if (folder !== dir && existsSync(folder)) rmSync(folder, { recursive: true });
}
