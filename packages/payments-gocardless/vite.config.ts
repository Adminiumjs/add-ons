import { defineConfig } from 'vitest/config';

/**
 * ONE BUILT FILE: the server half.
 *
 * `manifest.json` names `dist/server.js` for both contracts, and nothing
 * else: this add-on has no screens of its own, so no field for a bank account
 * can exist in one. The bundle is ES, written for the engine's `import()`,
 * with no sourcemap, and imports one Node module, `node:crypto`: the check of
 * a webhook's signature.
 */
export const OUTPUT = { server: 'dist/server.js' } as const;

export const BUILT_FILES: readonly string[] = [OUTPUT.server];

/** The only modules the built file may import. */
export const NODE_IMPORTS = ['node:crypto'] as const;

export default defineConfig({
  build: {
    lib: { entry: 'src/server.ts', formats: ['es'], fileName: () => 'server.js' },
    rollupOptions: { external: [...NODE_IMPORTS] },
    target: 'node22',
    sourcemap: false,
    minify: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    exclude: ['**/node_modules/**'],
    testTimeout: 60_000,
    fileParallelism: false,
  },
});
