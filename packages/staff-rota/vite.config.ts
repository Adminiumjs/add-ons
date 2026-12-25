import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { build, transformWithEsbuild, type Plugin } from 'vite';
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

/** Where the build goes: `dist`, or a folder of its own for a build that is only weighed. */
const OUT = process.env['OUT_DIR'] ?? 'dist';

/** Every file the build writes, as the manifest names them. */
export const BUILT_FILES: readonly string[] = [OUTPUT.server, ...Object.values(OUTPUT.pages)];

/**
 * A section with each key once. Eight languages would carry every key eight
 * times, and a key is half as long as its sentence. `MADE_UP_LANGUAGES` adds
 * that many languages nobody speaks, each sentence twice the bytes of the
 * English one (the longest language here comes to 1.9): what the screens weigh
 * once they are translated is measured before they are.
 */
function keysOnce(): Plugin {
  const madeUp = Number(process.env['MADE_UP_LANGUAGES'] ?? 0);
  return {
    name: 'add-on-staff-rota:keys-once',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('.section')) return null;
      const words = JSON.parse(code.replace(/^export default /, '').replace(/;\s*$/, '')) as Record<string, Record<string, string>>;
      const keys = Object.keys(words['en-US']!);
      const texts = Object.fromEntries(Object.entries(words).map(([tag, said]) => [tag, keys.map((key) => said[key] ?? null)]));
      for (let i = 0; i < madeUp; i += 1) texts[`x-${String(i)}`] = keys.map((key) => [...words['en-US']![key]!].map((letter, at) => String.fromCharCode(0x0621 + ((letter.charCodeAt(0) + at + i) % 26))).join(''));
      // Marked as doing nothing else, so that a section no screen shows still falls out of its file.
      return { code: `export default /* @__PURE__ */ ((keys, texts) => Object.fromEntries(Object.entries(texts).map(([tag, said]) => [tag, Object.fromEntries(keys.flatMap((key, i) => (said[i] === null ? [] : [[key, said[i]]])))])))(${JSON.stringify(keys)}, ${JSON.stringify(texts)});\n`, map: null };
    },
  };
}
/**
 * The spaces out. A library build in ES form keeps every line break and every
 * indent, and that was a third of a screen's bytes. The finished file goes
 * through esbuild once more. Names stay as they are by then: a renamer could
 * make one of them a word the release refuses.
 */
function spaceless(): Plugin {
  return {
    name: 'add-on-staff-rota:spaceless',
    apply: 'build',
    enforce: 'post',
    async generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        chunk.code = (await transformWithEsbuild(chunk.code, chunk.fileName, { loader: 'js', format: 'esm', target: 'es2022', minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false, charset: 'utf8', legalComments: 'none' })).code;
      }
    },
  };
}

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
          plugins: [react(), wordSections(), keysOnce(), spaceless()],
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
            outDir: `${OUT}/pages`,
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
    outDir: OUT,
    emptyOutDir: process.env['SERVER_ONLY'] === undefined,
    lib: { entry: 'src/server.ts', formats: ['cjs'], fileName: () => 'server.js' },
    rollupOptions: { external: [], output: { exports: 'default' } },
    target: 'es2022',
    // A map would be a second file the manifest does not name.
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'sample/**/*.test.ts', 'demo/**/*.test.ts', 'demo/**/*.test.tsx'],
    setupFiles: ['src/pages/testing/host.tsx'],
    // The contract needs a built Adminium and databases: `vitest.contract.ts`.
    exclude: ['**/node_modules/**', 'src/contract/**'],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
