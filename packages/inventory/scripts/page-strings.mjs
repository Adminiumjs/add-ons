/**
 * The screens' English, gathered from where it is written.
 *
 * Every sentence a screen shows is written once, beside the call that shows
 * it. This gathers those calls into `translations/staff/en-US.json`, the
 * English the other languages are translated from
 * (`scripts/words/page-english.mjs` says how). `--check` writes nothing
 * and fails when the file is behind; `src/pages/strings.test.ts` runs the
 * same comparison.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageEnglish } from '../../../scripts/words/page-english.mjs';

const english = pageEnglish({ packageDir: resolve(dirname(fileURLToPath(import.meta.url)), '..'), sections: ['shared', 'refusal', 'receive', 'transfer', 'opening', 'counts', 'rules', 'batch', 'made', 'paper', 'floor', 'shelves', 'stow', 'numbers'] });

export const { SECTIONS, PAGES, TARGET, gather, render } = english;

if (process.argv[1] === fileURLToPath(import.meta.url)) english.run(process.argv);
