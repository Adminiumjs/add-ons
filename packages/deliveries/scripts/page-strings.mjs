/**
 * The screens' English, gathered from where it is written into
 * `translations/staff/en-US.json`: `t('day.title', 'Delivery day')`.
 *
 *   node scripts/page-strings.mjs           writes it
 *   node scripts/page-strings.mjs --check   writes nothing; fails when it is behind
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageEnglish } from '../../../scripts/words/page-english.mjs';

const english = pageEnglish({ packageDir: resolve(dirname(fileURLToPath(import.meta.url)), '..'), sections: ['shared', 'day', 'round', 'stop', 'notFinished', 'where', 'vans', 'setup', 'myRound'] });

export const { SECTIONS, PAGES, TARGET, gather, render } = english;

if (process.argv[1] === fileURLToPath(import.meta.url)) english.run(process.argv);
