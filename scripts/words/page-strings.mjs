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
 * the source: `strings/index.ts` imports each section from the part
 * (`<section>.section`, which `vite-plugin.mjs` builds from the part's
 * files), so every screen gets the same objects it got before and a page
 * file carries only its own sections; the language modules are deleted.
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
const OF_LINE = /^const of = \(section: Section\): InEveryLanguage => .*\n/m;
const EXPORT_LINE = /^export const (\w+): InEveryLanguage = (?:of\('(\w+)'\)|\{ 'en-US': enUS\.(\w+),[^\n]*\});$/gm;

/**
 * `strings/index.ts` reading the folder: the language modules' imports
 * become one import per section (`translations/<part>/<section>.section`,
 * built by `vite-plugin.mjs`: that section in every language), and each
 * `export const LIST: InEveryLanguage = …` is that import. A page bundle
 * then carries the sections its screens import, as before. Returns the new
 * text, or throws when the index is not a shape this knows.
 */
export function rewiredIndex(indexText, { indexDir, packageDir, part }) {
  const imports = [...indexText.matchAll(IMPORT_LINE)];
  if (imports.length === 0) throw new Error("The index imports no language module as `import * as x from './<tag>.ts'`; rewire it by hand.");
  const folder = relative(indexDir, join(packageDir, 'translations', part)).split('\\').join('/');
  const sections = [];
  let text = indexText.replace(EXPORT_LINE, (_line, name, viaOf, viaObject) => {
    const section = viaOf ?? viaObject;
    if (!/^[A-Za-z_$][\w$]*$/.test(section)) throw new Error(`"${section}" is not a name an import can take.`);
    sections.push(section);
    return `export const ${name}: InEveryLanguage = ${section}Words;`;
  });
  if (sections.length === 0) throw new Error('The index exports no section as `export const X: InEveryLanguage = …`; rewire it by hand.');
  const sectionImports = [...new Set(sections)].sort().map((section) => `import ${section}Words from '${folder}/${section}.section';\n`).join('');
  let first = true;
  text = text.replace(IMPORT_LINE, () => {
    if (!first) return '';
    first = false;
    return sectionImports;
  });
  text = text.replace(OF_LINE, '');
  for (const [, name] of imports) {
    if (new RegExp(`\\b${name}\\b`).test(text)) throw new Error(`The index still reads \`${name}\` after the rewire; rewire it by hand.`);
  }
  return text.replace(/\n{3,}/g, '\n\n');
}

/** The declaration that types a section import, written beside the index that makes them: `sections.d.ts`. */
export const WORDS_DECLARATION = `/** A section of this package's words in every language: \`scripts/words/vite-plugin.mjs\` reads it from \`translations/\`. */
declare module '*.section' {
  const words: Readonly<Record<string, Readonly<Record<string, string>>>>;
  export default words;
}
`;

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
  const declaration = join(dir, 'sections.d.ts');
  if (!existsSync(declaration)) writeFileSync(declaration, WORDS_DECLARATION);
  for (const file of Object.values(modules)) rmSync(file);
  for (const folder of ownFolders) if (folder !== dir && existsSync(folder)) rmSync(folder, { recursive: true });
}
