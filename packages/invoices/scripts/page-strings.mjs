/**
 * The English of the page "Read an e-invoice", gathered from where it is
 * written, into `translations/staff/en-US.json`, beside the words of the
 * other page (those are kept by hand and stay as they are). `--check` writes
 * nothing and fails when the file is behind; `src/read-page/words.test.ts`
 * runs the same comparison.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { pageEnglish } from '../../../scripts/words/page-english.mjs';

const english = pageEnglish({ packageDir: resolve(dirname(fileURLToPath(import.meta.url)), '..'), sections: ['read'], dirs: ['src/read-page'] });

export const { TARGET, gather } = english;

/** The file as it should read: the other page's words, then this page's. */
export function render() {
  const others = Object.entries(JSON.parse(readFileSync(TARGET, 'utf8'))).filter(([key]) => !key.startsWith('read.'));
  return `${JSON.stringify({ ...Object.fromEntries(others), ...gather().read }, null, 2)}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv.includes('--check')) writeFileSync(TARGET, render());
  else if (readFileSync(TARGET, 'utf8') !== render()) {
    console.error(`${TARGET} is behind the page: run \`node scripts/page-strings.mjs\`.`);
    process.exitCode = 1;
  }
}
