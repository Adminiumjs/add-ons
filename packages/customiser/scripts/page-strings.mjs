/**
 * The screens' English, gathered from where it is written.
 *
 * Every sentence a screen shows is written once, beside the call that shows
 * it: `t('shared.retry', 'Try again')`. This gathers those calls into the
 * English the other languages are translated from
 * (`scripts/words/page-english.mjs` says how): the staff screens and record
 * panels into `translations/staff/en-US.json`, the customer's editor on a
 * shop's page into `translations/customer/en-US.json`, so the shop's screens
 * never carry the editor's words and the editor never carries theirs.
 * `--check` writes nothing and fails when a file is behind; the two
 * `strings.test.ts` run the same comparison.
 */
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageEnglish } from '../../../scripts/words/page-english.mjs';

const packageDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const staff = pageEnglish({ packageDir, sections: ['shared', 'setup', 'designs', 'panel'], dirs: ['src/pages', 'src/panels'] });
const customer = pageEnglish({ packageDir, sections: ['editor'], dirs: ['src/browser'], part: 'customer' });

export const { SECTIONS, PAGES, TARGET, gather, render } = staff;
export const { SECTIONS: BROWSER_SECTIONS, TARGET: BROWSER_TARGET, gather: gatherBrowser, render: renderBrowser } = customer;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  staff.run(process.argv);
  customer.run(process.argv);
}
