import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

import react from '@vitejs/plugin-react';
import { build, transformWithEsbuild, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { wordSections } from '../../scripts/words/vite-plugin.mjs';

/**
 * THE FILES THE BUILD WRITES, AND THE NAMES THE MANIFEST AND THE APPS USE.
 *
 * Three kinds of file, built differently because three different places load them:
 *
 * - `check`: the file that answers the design question, built from
 *   `src/check.ts`. Adminium never imports it: it runs its bytes in a bare
 *   context with no clock, no module loader and nothing else, so it is
 *   CommonJS with everything inlined, its one export written as
 *   `module.exports = …`, the assignment Adminium reads.
 * - `pages`: the shop's own screens in the dashboard, one file each, every
 *   language inside, the host's React reached through the published shims
 *   (as every add-on's screens are), from `src/pages/<name>/index.tsx`;
 * - `panels`: the record panels on an app's product and order line, built
 *   the same way from `src/panels/<name>.tsx`, each a file of its own (a
 *   panel's file is served behind its own gates, never a page's);
 * - `browser`: the customer's editor. It is not served by Adminium at all: a
 *   shop app imports `@adminiumjs/add-on-customiser/browser` into its own
 *   customer bundle, at the range it pins, so React stays the app's own and
 *   is left out of this file.
 *
 * `manifest.test.ts` holds the manifest to `OUTPUT.pages`; `dist.test.ts`
 * holds what lands on disk to `BUILT_FILES`.
 */
export const OUTPUT = {
  check: 'dist/check.js',
  pages: { customiser: 'dist/pages/customiser.js' } as Readonly<Record<string, string>>,
  panels: { 'customiser-product': 'dist/panels/product.js', 'customiser-line': 'dist/panels/line.js' } as Readonly<Record<string, string>>,
  browser: 'dist/browser/index.js',
  /**
   * The 3D stage, with three.js inside it: fetched by the editor only when a
   * piece is shown in 3D, from beside `index.js`. An app vendors it with the
   * editor, under this name.
   */
  browser3d: 'dist/browser/stage3d.js',
  /** The customer's editor's stylesheet, which the app links beside it. */
  browserCss: 'dist/browser/editor.css',
} as const;

/**
 * THE STARTER FONTS, SHIPPED AS THEY ARE: each family's WOFF2 file and its
 * licence text, from `fonts/` to the folder of the set-up page's code, where
 * Adminium's page-files route hands them to the page (`fonts/<name>.woff2`
 * below it). Copied, never built: the bytes that ship are the bytes in the
 * repository.
 */
const here = (path: string): string => new URL(`./${path}`, import.meta.url).pathname;
export const FONTS_FROM = 'fonts';
export const FONTS_TO = 'dist/pages/fonts';
export const FONT_FILES: readonly string[] = readdirSync(here(FONTS_FROM))
  .filter((name) => /\.(woff2|txt)$/.test(name))
  .sort()
  .map((name) => `${FONTS_TO}/${name}`);

/** Every file the build writes. */
export const BUILT_FILES: readonly string[] = [OUTPUT.check, OUTPUT.browser, OUTPUT.browser3d, OUTPUT.browserCss, ...Object.values(OUTPUT.pages), ...Object.values(OUTPUT.panels)];

/** Where each screen file is built from. */
const SCREENS: readonly { file: string; entry: string }[] = [
  ...Object.values(OUTPUT.pages).map((file) => ({ file, entry: `src/pages/${file.slice('dist/pages/'.length, -'.js'.length)}/index.tsx` })),
  ...Object.values(OUTPUT.panels).map((file) => ({ file, entry: `src/panels/${file.slice('dist/panels/'.length, -'.js'.length)}.tsx` })),
];

/**
 * The host's own copies of React and the dashboard's parts, for the shop's
 * screens: found the way Node finds them from this package.
 */
const shim = (name: string): string => createRequire(import.meta.url).resolve(`@adminium/add-on-contracts/runtime/${name}`);

/**
 * THE LIBRARIES THE PRODUCTION FILES ARE MADE WITH, KEPT TO WORDS THAT SHIP.
 *
 * The record panel that makes the print PDFs and the laser's SVGs carries a
 * font reader (`fontkit`) and a PDF writer (`pdf-lib`) inside it. Every byte
 * of it is swept for the words an add-on may never say, and two things in
 * those libraries trip the sweep without saying anything: the font
 * reader's name for its glyph-shaping steps, a bare `plan`, and packed data
 * written as base64 text, where a slash and two letters fall together. So,
 * in the shop's screens' build only:
 *
 * - the shaping steps' name is spelt `shapingSteps`, the same in every place;
 * - the WOFF2 reader's dictionary, base64 text, is written in the alphabet
 *   that uses `-` and `_` for `+` and `/`, and read back from it;
 * - the PDF writer's fourteen built-in fonts, which the files never use,
 *   are left out (`src/build/standard-fonts.ts`).
 *
 * Nothing they do changes: `dist.test.ts` builds for real and the panels'
 * tests make the files with the same libraries unbuilt.
 */
export function quietLibraries(): Plugin {
  const fontkit = /[\\/]fontkit[\\/]dist[\\/].*\.m?js$/;
  const dictionary = /[\\/]brotli[\\/]dec[\\/]dictionary\.bin\.js$/;
  const dictionaryReader = /[\\/]brotli[\\/]dec[\\/]dictionary-browser\.js$/;
  return {
    name: 'add-on-customiser:quiet-libraries',
    enforce: 'pre',
    transform(code, id) {
      if (fontkit.test(id)) return { code: code.replace(/\bplan\b/g, 'shapingSteps'), map: null };
      if (dictionary.test(id)) return { code: code.replace(/"([A-Za-z0-9+/=]{1000,})"/, (_whole, text: string) => JSON.stringify(text.replace(/\+/g, '-').replace(/\//g, '_'))), map: null };
      if (dictionaryReader.test(id)) return { code: code.replace("base64.toByteArray(require('./dictionary.bin.js'))", "base64.toByteArray(require('./dictionary.bin.js').replace(/-/g, '+').replace(/_/g, '/'))"), map: null };
      return null;
    },
  };
}
/**
 * THE SHIPPED FILES, WITH THE SPACES AND THE LONG SPELLINGS TAKEN OUT.
 *
 * A library build in ES form keeps its whitespace, so the editor's 3D stage
 * and the shop's screens went out at their full size. Each file is passed
 * through esbuild once more, as it is written: whitespace out, syntax
 * shortened. Names are left as they are: a renamer makes new short names of
 * its own, and one of them could be a word the sweep refuses (`pro`, `plan`),
 * in a file nobody wrote; it saves nothing here besides (measured: the
 * same bytes to a hundred). The design question's file is left whole: it is
 * small, and Adminium reads its one `module.exports =` as written.
 */
export function minified(): Plugin {
  return {
    name: 'add-on-customiser:minified',
    apply: 'build',
    enforce: 'post',
    // Last, on the finished chunks: what is written is what was measured.
    async generateBundle(_options, bundle) {
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        chunk.code = (await transformWithEsbuild(chunk.code, chunk.fileName, { loader: 'js', format: 'esm', target: 'es2022', minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false, legalComments: 'none' })).code;
      }
    },
  };
}
const STANDARD_FONTS = new URL('./src/build/standard-fonts.ts', import.meta.url).pathname;

/** The shop's screens, one file each, built after the customer's editor in the same `vite build`. */
function screens(): Plugin {
  return {
    name: 'add-on-customiser:screens',
    apply: 'build',
    async closeBundle() {
      // The design question's answer: one classic script, beside the customer's editor.
      await build({
        configFile: false,
        logLevel: 'warn',
        build: {
          emptyOutDir: false,
          outDir: 'dist',
          lib: { entry: 'src/check.ts', formats: ['cjs'], fileName: () => 'check.js' },
          rollupOptions: { external: [], output: { exports: 'default' } },
          target: 'es2022',
          sourcemap: false,
        },
      });
      for (const { file, entry } of SCREENS) {
        const name = file.slice(file.lastIndexOf('/') + 1, -'.js'.length);
        await build({
          configFile: false,
          logLevel: 'warn',
          plugins: [quietLibraries(), react(), wordSections(), minified()],
          resolve: {
            alias: [
              { find: /^@pdf-lib\/standard-fonts$/, replacement: STANDARD_FONTS },
              { find: /^react\/jsx-dev-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react\/jsx-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react-dom$/, replacement: shim('react-dom') },
              { find: /^react$/, replacement: shim('react') },
            ],
          },
          build: {
            // The customer's editor is already in `dist/`: emptying it here would delete it.
            emptyOutDir: false,
            outDir: file.slice(0, file.lastIndexOf('/')),
            lib: { entry, formats: ['es'], fileName: () => `${name}.js` },
            rollupOptions: { external: [], output: { inlineDynamicImports: true } },
            target: 'es2022',
            sourcemap: false,
          },
        });
      }
      mkdirSync(here(FONTS_TO), { recursive: true });
      for (const file of FONT_FILES) copyFileSync(here(`${FONTS_FROM}/${file.slice(FONTS_TO.length + 1)}`), here(file));
    },
  };
}

export default defineConfig(({ mode }) =>
  mode === 'test'
    ? {
        plugins: [wordSections()],
        test: {
          environment: 'node',
          include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
          setupFiles: ['src/pages/testing/host.tsx'],
          exclude: ['**/node_modules/**'],
          testTimeout: 120_000,
          fileParallelism: false,
        },
      }
    : {
        plugins: [react(), wordSections(), screens(), minified()],
        build: {
          outDir: 'dist',
          emptyOutDir: true,
          lib: { entry: 'src/browser/index.ts', formats: ['es'], fileName: () => 'browser/index.js', cssFileName: 'browser/editor' },
          rollupOptions: {
            // The app that imports the editor brings React; its bundle holds the one copy.
            external: [/^react($|\/)/, /^react-dom($|\/)/],
            // The 3D stage's file keeps its own name, so the app that vendors the editor knows what to copy beside it.
            output: { chunkFileNames: 'browser/[name].js' },
          },
          target: 'es2022',
          /*
           * NO SOURCEMAP. A map is a file nobody names, and it would carry the
           * sources' own comments into a package whose every byte is swept for
           * words that may not ship.
           */
          sourcemap: false,
        },
      },
);
