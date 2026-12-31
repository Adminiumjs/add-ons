/**
 * The reading of a file, built on its own and handed to the page as a text:
 * `import CODE from 'virtual:reader-code'`.
 *
 * It runs in a worker, and a worker needs an address to be started from. A
 * file of its own has none, because Adminium serves only what the manifest
 * names, and the page's file is no worker: it asks for the dashboard's React
 * as it loads. So the page carries the worker's code and makes the address
 * itself, out of a text that was built here and nowhere else.
 */
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const ENTRY = resolve(dirname(fileURLToPath(import.meta.url)), '../src/read-page/apart.worker.ts');

/** The code as one script that imports nothing. */
export async function readerCode() {
  const out = await build({
    configFile: false,
    logLevel: 'warn',
    build: { write: false, sourcemap: false, minify: true, target: 'es2022', lib: { entry: ENTRY, formats: ['iife'], name: 'reader', fileName: () => 'reader.js' } },
  });
  const files = (Array.isArray(out) ? out : [out]).flatMap((one) => one.output);
  if (files.length !== 1 || files[0].type !== 'chunk') throw new Error('the reader is one script, and nothing beside it');
  return files[0].code;
}

const NAME = 'virtual:reader-code';

/** `real: false` gives an empty text: a test has no worker to start, and reads in its own thread. */
export const readerCodePlugin = ({ real }) => ({
  name: 'add-on-invoices:reader-code',
  resolveId: (id) => (id === NAME ? `\0${NAME}` : null),
  load: async (id) => (id === `\0${NAME}` ? `export default ${JSON.stringify(real ? await readerCode() : '')};` : null),
});
