import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { build, transformWithEsbuild, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

import { wordSections } from '../../scripts/words/vite-plugin.mjs';
import { builtName, SCREENS } from './src/manifest/pages.ts';

/**
 * TWO KINDS OF FILE.
 *
 * `dist/server.js` is the file that decides, a classic script with everything
 * in it: Adminium runs its bytes in a bare context, with no clock, no network
 * and no module loader. Each screen is a module of its own beside it.
 *
 * The names are said once, in `src/manifest/pages.ts`; `manifest.test.ts`
 * holds the manifest to them and `dist.test.ts` finds each on disk.
 */
export const SERVER = 'dist/server.js';

/**
 * THE SCREENS, ONE FILE EACH — built after the server file, in the same
 * `vite build`.
 *
 * A screen is served from an address of its own, behind its page's
 * permission, and nothing beside it can be fetched from there. So each is a
 * build of its own with everything inlined: two screens sharing a chunk would
 * be two files importing a third that no address serves. The same goes for
 * its words — every language rides inside the screen's one file.
 *
 * WHAT IS NOT INLINED IS THE HOST. React, the dashboard's parts, its router
 * and its query cache must each be the one running copy, so those specifiers
 * are pointed at the published shims, which read the host when the module
 * loads. The shims themselves ARE inlined: a bare import left in the file
 * would be resolved by the browser against an address that does not exist.
 */
/** Every file the build writes, as the manifest names them. */
export const BUILT_FILES: readonly string[] = [SERVER, ...SCREENS.map((screen) => `dist/pages/${builtName(screen)}.js`)];

/**
 * A screen's own words, each key once. A section is read whole and cut, once
 * the screen is put together, to the words its code still asks for: the
 * driver's phone carries nothing of the office. And eight languages would
 * carry every key eight times, though a key is half as long as its sentence.
 */
function ownWords(): Plugin {
  const sections = new Map<string, Record<string, Record<string, string>>>();
  return {
    name: 'add-on-deliveries:own-words',
    apply: 'build',
    transform(code, id) {
      if (!id.endsWith('.section')) return null;
      const name = basename(id, '.section');
      sections.set(name, JSON.parse(code.replace(/^export default /, '').replace(/;\s*$/, '')) as Record<string, Record<string, string>>);
      return { code: `export default "@words:${name}@";\n`, map: null };
    },
    renderChunk(code) {
      const asked = new Set([...code.matchAll(/["'`]([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)["'`]/g)].map((one) => one[1]!));
      const filled = code.replace(/"@words:(\w+)@"/g, (_, name: string) => {
        const words = sections.get(name)!;
        const keys = Object.keys(words['en-US']!).filter((key) => asked.has(key));
        const texts = Object.fromEntries(Object.entries(words).map(([tag, said]) => [tag, keys.map((key) => said[key] ?? null)]));
        return `((keys, texts) => Object.fromEntries(Object.entries(texts).map(([tag, said]) => [tag, Object.fromEntries(keys.flatMap((key, i) => (said[i] === null ? [] : [[key, said[i]]])))])))(${JSON.stringify(keys)}, ${JSON.stringify(texts)})`;
      });
      if (filled.includes('@words:')) throw new Error('A section of words was not put into its screen.');
      return { code: filled, map: null };
    },
  };
}
/**
 * The spaces out. A library build in ES form keeps every line break and every
 * indent, and that is a third of a screen's bytes. The finished file goes
 * through esbuild once more. Names stay as they are by then: a renamer could
 * make one of them a word the release refuses.
 */
function spaceless(): Plugin {
  return {
    name: 'add-on-deliveries:spaceless',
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

function screens(): Plugin {
  const shim = (name: string): string => fileURLToPath(new URL(`../../node_modules/@adminium/add-on-contracts/dist/runtime/${name}.js`, import.meta.url));
  return {
    name: 'add-on-deliveries:screens',
    apply: 'build',
    async closeBundle() {
      for (const screen of SCREENS) {
        const name = builtName(screen);
        await build({
          configFile: false,
          logLevel: 'warn',
          plugins: [react(), wordSections(), ownWords(), spaceless()],
          resolve: {
            alias: [
              { find: /^react\/jsx-dev-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react\/jsx-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react-dom$/, replacement: shim('react-dom') },
              { find: /^react$/, replacement: shim('react') },
            ],
          },
          build: {
            // The server file is already in `dist/`: emptying it here would delete what this sits beside.
            emptyOutDir: false,
            outDir: 'dist/pages',
            lib: { entry: `src/pages/${screen.file}/index.tsx`, formats: ['es'], fileName: () => `${name}.js` },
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
  plugins: [screens(), wordSections()],
  build: {
    lib: {
      entry: 'src/server.ts',
      formats: ['cjs'],
      fileName: () => 'server.js',
    },
    rollupOptions: { external: [], output: { exports: 'default' } },
    target: 'es2022',
    /*
     * NO SOURCEMAP. A map is a second file the manifest does not name, and it
     * would carry the sources' own comments into a package whose every byte is
     * swept for words that may not ship.
     */
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'sample/**/*.test.ts', 'demo/**/*.test.tsx'],
    setupFiles: ['src/pages/testing/host.tsx'],
    // The contract needs a built Adminium and databases: `vitest.contract.ts`.
    exclude: ['**/node_modules/**', 'src/contract/**'],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
