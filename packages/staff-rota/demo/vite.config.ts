/** The demo as a page of files, for any web server: `npm run demo` to work on it, `npm run demo:build` for `demo/dist/`. */
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { wordSections } from '../../../scripts/words/vite-plugin.mjs';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [react(), wordSections()],
  build: { outDir: 'dist', emptyOutDir: true, target: 'es2022' },
});
