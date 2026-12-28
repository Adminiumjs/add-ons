/** The screens' English, gathered from where it is written into `translations/staff/en-US.json`; `--check` only compares. */
import { fileURLToPath } from 'node:url';

import { pageEnglish } from '../../../scripts/words/page-english.mjs';

export const SECTIONS = ['shared', 'start', 'away', 'refusal', 'say', 'warn', 'week', 'requests', 'hours', 'pay', 'old', 'setup', 'tablets', 'me'];
export const english = pageEnglish({ packageDir: fileURLToPath(new URL('..', import.meta.url)), sections: SECTIONS });

if (process.argv[1] === fileURLToPath(import.meta.url)) english.run(process.argv.slice(2));
