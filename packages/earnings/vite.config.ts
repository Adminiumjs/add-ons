import { defineConfig } from 'vitest/config';

/**
 * ONE FILE, AND THE NAME THE MANIFEST GIVES IT.
 *
 * Earnings fills no slot and draws no screen of its own code: its pages are
 * Adminium's own lists of its tables. What it builds is the file that decides
 * which lines a posting writes (`posting-rows@1`), named once in
 * `addOn.provides`.
 *
 * THAT FILE IS A CLASSIC SCRIPT. Adminium never imports it: it compiles the
 * bytes and runs them in a bare context made for the one call, with no clock,
 * no randomness, no network and no module loader. So the build is CommonJS
 * with everything inlined, and its one export is the default one, which
 * Rollup writes as `module.exports = …` — the assignment the runner reads.
 */
export const OUTPUT = {
  /** Built from `src/server.ts` — the `posting-rows@1` provider. */
  server: 'dist/server.js',
} as const;

/** Every file the build writes, as the manifest names them. */
export const BUILT_FILES: readonly string[] = [OUTPUT.server];

export default defineConfig({
  build: {
    lib: { entry: 'src/server.ts', formats: ['cjs'], fileName: () => 'server.js' },
    rollupOptions: { external: [], output: { exports: 'default' } },
    target: 'es2022',
    // No sourcemap: a second file the manifest does not name, carrying the sources' comments.
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**'],
    testTimeout: 120_000,
    fileParallelism: false,
  },
});
