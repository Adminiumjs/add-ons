/**
 * A SECTION OF AN ADD-ON'S WORDS, IN EVERY LANGUAGE, AS ONE MODULE.
 *
 *   import discounts from '../../../translations/staff/discounts.section';
 *   // → { 'en-US': { 'discounts.title': 'Discounts', … }, 'de-DE': { … }, … }
 *
 * A part's file holds every word of the package in one language, and a page
 * file must carry only the words of the screens it draws: an add-on with
 * four pages builds four files, and each was always built with its own
 * sections and none of its neighbours'. So a screen does not import a
 * language's JSON; it imports a section, which this plugin reads from the
 * part's files (`<tag>.json` for each language `index.json` lists): the keys
 * that start with `<section>.`, in the order the file has them. A section no
 * page imports is not in the build.
 *
 * Every build of a page and the test run use it (`plugins: [wordSections()]`);
 * `sections.d.ts` beside the importing index gives the import its type.
 */
import { readFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const SUFFIX = '.section';

/** The section of a part in every language the folder lists. */
export function sectionWords(partDir, section) {
  const index = JSON.parse(readFileSync(join(partDir, '..', 'index.json'), 'utf8'));
  const prefix = `${section}.`;
  const out = {};
  for (const tag of index.languages) {
    const words = JSON.parse(readFileSync(join(partDir, `${tag}.json`), 'utf8'));
    out[tag] = Object.fromEntries(Object.entries(words).filter(([key]) => key.startsWith(prefix)));
  }
  if (Object.keys(out[index.english] ?? {}).length === 0) throw new Error(`${partDir} has no English word in the section "${section}".`);
  return out;
}

export function wordSections() {
  return {
    name: 'adminium-word-sections',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!source.endsWith(SUFFIX) || importer === undefined) return null;
      // The path itself, not a virtual id: the test runner reads ids as paths. No file has it; `load` answers for it.
      return resolve(dirname(importer), source);
    },
    load(id) {
      if (!id.endsWith(SUFFIX)) return null;
      const path = id;
      const partDir = dirname(path);
      const index = JSON.parse(readFileSync(join(partDir, '..', 'index.json'), 'utf8'));
      this.addWatchFile(join(partDir, '..', 'index.json'));
      for (const tag of index.languages) this.addWatchFile(join(partDir, `${tag}.json`));
      return `export default ${JSON.stringify(sectionWords(partDir, basename(path, SUFFIX)))};\n`;
    },
  };
}
