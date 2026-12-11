/**
 * A SCREEN'S ENGLISH, GATHERED FROM WHERE IT IS WRITTEN, INTO THE FOLDER.
 *
 * Every sentence an add-on's screen shows is written once, beside the call
 * that shows it: `t('list.title', 'Forms')`. This reads those calls and
 * writes the English of a part of the package's words
 * (`translations/<part>/en-US.json`), section by section (a key's first word)
 * and sorted within each, so the file the other languages are translated from
 * can never say something the screen does not. Each package's
 * `scripts/page-strings.mjs` names its sections and calls this; `--check`
 * writes nothing and fails when the file is behind, and the package's
 * `strings.test.ts` runs the same comparison.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const CALL = /\bt\(\s*'([A-Za-z0-9_.-]+)',\s*('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*")/g;

/** The screens' source files under a folder: not their words, not their test helpers, not their tests. */
function sources(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === 'strings' || entry.name === 'testing' ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

/**
 * The English of one part, read from the screens under `dirs` (relative to
 * the package): `{ SECTIONS, PAGES, TARGET, gather, render, run }`.
 */
export function pageEnglish({ packageDir, sections, dirs = ['src/pages'], part = 'staff' }) {
  const roots = dirs.map((dir) => resolve(packageDir, dir));
  const TARGET = resolve(packageDir, 'translations', part, 'en-US.json');

  /** Every key with its English, by section; throws on a key written with two different sentences. */
  function gather() {
    const found = new Map();
    for (const file of roots.flatMap((dir) => sources(dir))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(CALL)) {
        const key = match[1];
        const words = new Function(`return ${match[2]}`)();
        const section = key.split('.')[0];
        if (!sections.includes(section)) throw new Error(`${file}: "${key}" belongs to no section (${sections.join(', ')})`);
        if (found.has(key) && found.get(key) !== words) throw new Error(`"${key}" is written with two sentences:\n  ${found.get(key)}\n  ${words}`);
        found.set(key, words);
      }
    }
    return Object.fromEntries(sections.map((section) => [section, Object.fromEntries([...found].filter(([key]) => key.split('.')[0] === section).sort(([a], [b]) => (a < b ? -1 : 1)))]));
  }

  /** The English file: every section's words in one object, in the order of the sections. */
  const render = (gathered) => `${JSON.stringify(Object.assign({}, ...sections.map((section) => gathered[section])), null, 2)}\n`;

  /** Writes the file, or with `--check` fails when it is behind. */
  function run(argv) {
    const next = render(gather());
    if (!argv.includes('--check')) return void writeFileSync(TARGET, next);
    if (readFileSync(TARGET, 'utf8') !== next) {
      console.error(`${TARGET} is behind the screens: run \`node scripts/page-strings.mjs\`.`);
      process.exit(1);
    }
  }

  return { SECTIONS: sections, PAGES: roots[0], TARGET, gather, render, run };
}

/**
 * A package's `scripts/page-strings.mjs` as a call to this, for the
 * standard script that gathers one folder into one file: its sections, the
 * rest the same in every add-on. Null when the script is not that one.
 */
export function thinScript(source) {
  const sections = /^export const SECTIONS = (\[[^\]]*\]);$/m.exec(source);
  if (sections === null || !/^export const TARGET = join\(PAGES, 'strings\/en-US\.ts'\);$/m.test(source) || /OWN_FILES|BROWSER|PANELS/.test(source)) return null;
  return `/**
 * The screens' English, gathered from where it is written.
 *
 * Every sentence a screen shows is written once, beside the call that shows
 * it. This gathers those calls into \`translations/staff/en-US.json\`, the
 * English the other languages are translated from
 * (\`scripts/words/page-english.mjs\` says how). \`--check\` writes nothing
 * and fails when the file is behind; \`src/pages/strings.test.ts\` runs the
 * same comparison.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageEnglish } from '../../../scripts/words/page-english.mjs';

const english = pageEnglish({ packageDir: resolve(dirname(fileURLToPath(import.meta.url)), '..'), sections: ${sections[1]} });

export const { SECTIONS, PAGES, TARGET, gather, render } = english;

if (process.argv[1] === fileURLToPath(import.meta.url)) english.run(process.argv);
`;
}
