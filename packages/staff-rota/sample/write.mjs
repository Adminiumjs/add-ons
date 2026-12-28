/**
 * The sample, written from `sample/facts.ts`.
 *
 *   node sample/write.mjs           writes seeds/staff-rota.sample.json
 *   node sample/write.mjs --check   writes nothing; fails when the file is behind
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildSample } from './bundle.ts';

export const TARGET = resolve(dirname(fileURLToPath(import.meta.url)), '../seeds/staff-rota.sample.json');
/** One row a line: a file a person can read and a diff can show. */
export function written({ tables, ...head }) {
  const lines = tables.map(({ rows, ...rest }) => `    { ${Object.entries(rest).map(([key, value]) => `${JSON.stringify(key)}: ${JSON.stringify(value)}`).join(', ')}, "rows": [\n${rows.map((row) => `      ${JSON.stringify(row)}`).join(',\n')}\n    ] }`);
  return `{\n${Object.entries(head).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)},\n`).join('')}  "tables": [\n${lines.join(',\n')}\n  ]\n}\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = written(buildSample());
  if (process.argv.includes('--check')) {
    let now = '';
    try {
      now = readFileSync(TARGET, 'utf8');
    } catch {
      /* not written yet */
    }
    if (now !== text) {
      console.error('seeds/staff-rota.sample.json is behind sample/facts.ts: run `node sample/write.mjs`.');
      process.exit(1);
    }
  } else {
    mkdirSync(dirname(TARGET), { recursive: true });
    writeFileSync(TARGET, text);
    const { tables } = JSON.parse(text);
    console.log(`${tables.map((table) => `${table.ref} ${table.rows.length}`).join(' · ')}\n${tables.reduce((sum, table) => sum + table.rows.length, 0)} rows`);
  }
}
