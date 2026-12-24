import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { build, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { wordSections } from '../../scripts/words/vite-plugin.mjs';

/**
 * WHAT IS BUILT, UNDER THE NAMES THE MANIFEST GIVES.
 *
 * `server` is the file that decides which rows a tap, a correction or an
 * absence makes. IT IS A CLASSIC SCRIPT: Adminium compiles its bytes and runs
 * them in a bare context made for the one call, with no clock, no list of time
 * zones, no network and no module loader. So it is CommonJS with everything
 * inlined, and its one export is written as `module.exports = …`. No suite
 * ever imports the built file: they load it as Adminium does
 * (`src/testing/vm.ts`).
 *
 * `pages` are the screens that are code. Each stands in the folder of whoever
 * writes it, and is built into a file of its own.
 */
export const OUTPUT = {
  server: 'dist/server.js',
  pages: {
    'staff-rota-me': 'dist/pages/me.js',
    'staff-rota-week': 'dist/pages/week.js',
    'staff-rota-requests': 'dist/pages/requests.js',
    'staff-rota-clear-up': 'dist/pages/clear-up.js',
    'staff-rota-hours': 'dist/pages/hours.js',
    'staff-rota-pay-file': 'dist/pages/pay-file.js',
    'staff-rota-people': 'dist/pages/people.js',
    'staff-rota-tablets': 'dist/pages/tablets.js',
    'staff-rota-settings': 'dist/pages/settings.js',
    'staff-rota-old-hours': 'dist/pages/old-hours.js',
  },
} as const;

/** Where each screen's `index.tsx` stands, under `src/pages/`. */
const FOLDERS: Readonly<Record<keyof typeof OUTPUT.pages, string>> = {
  'staff-rota-me': 'me',
  'staff-rota-week': 'week',
  'staff-rota-requests': 'requests',
  'staff-rota-clear-up': 'hours/clear-up',
  'staff-rota-hours': 'hours/weeks',
  'staff-rota-pay-file': 'hours/pay-file',
  'staff-rota-people': 'setup/people',
  'staff-rota-tablets': 'tablets',
  'staff-rota-settings': 'setup/settings',
  'staff-rota-old-hours': 'hours/old-hours',
};

/** Every file the build writes, as the manifest names them. */
export const BUILT_FILES: readonly string[] = [OUTPUT.server, ...Object.values(OUTPUT.pages)];

/**
 * THE SCREENS, ONE FILE EACH, built after the server file in the same
 * `vite build`. A screen is served from an address of its own behind its
 * page's permission, and nothing beside it can be fetched from there: so two
 * screens never share a chunk, and each carries its own words.
 *
 * The host is not inlined: React, the dashboard's parts, its router and its
 * query cache are the one running copy, read through the published shims when
 * the module loads. The shims themselves are.
 */
function screens(): Plugin {
  // This package's own copy of the contracts: the newest words, whatever the rest of the repository builds against.
  const shim = (name: string): string => fileURLToPath(new URL(`./node_modules/@adminium/add-on-contracts/dist/runtime/${name}.js`, import.meta.url));
  return {
    name: 'add-on-staff-rota:screens',
    apply: 'build',
    async closeBundle() {
      for (const [ref, file] of Object.entries(OUTPUT.pages)) {
        await build({
          configFile: false,
          logLevel: 'warn',
          plugins: [react(), wordSections()],
          resolve: {
            alias: [
              { find: /^react\/jsx-dev-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react\/jsx-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react-dom$/, replacement: shim('react-dom') },
              { find: /^react$/, replacement: shim('react') },
            ],
          },
          build: {
            // The server file is already in `dist/`: it stays.
            emptyOutDir: false,
            outDir: 'dist/pages',
            lib: { entry: `src/pages/${FOLDERS[ref as keyof typeof OUTPUT.pages]}/index.tsx`, formats: ['es'], fileName: () => file.slice('dist/pages/'.length) },
            rollupOptions: { external: [], output: { inlineDynamicImports: true } },
            target: 'es2022',
            sourcemap: false,
          },
        });
      }
    },
  };
}

export default defineConfig({
  // A suite that only runs the file that decides builds only that one, and leaves the screens where they are.
  plugins: [...(process.env['SERVER_ONLY'] === undefined ? [screens()] : []), wordSections()],
  build: {
    emptyOutDir: process.env['SERVER_ONLY'] === undefined,
    lib: { entry: 'src/server.ts', formats: ['cjs'], fileName: () => 'server.js' },
    rollupOptions: { external: [], output: { exports: 'default' } },
    target: 'es2022',
    // A map would be a second file the manifest does not name.
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
    setupFiles: ['src/pages/testing/host.tsx'],
    // The contract needs a built Adminium and databases: `vitest.contract.ts`.
    exclude: ['**/node_modules/**', 'src/contract/**'],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
