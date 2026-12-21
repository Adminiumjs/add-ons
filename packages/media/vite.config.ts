import { createRequire } from 'node:module';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * ONE BUILT FILE, AND THE NAME THE MANIFEST GIVES IT.
 *
 * `dist/pages/media.js` is the Media page, built like every add-on screen:
 * self-contained ES, with the host's React and parts left to the published
 * shims, which read the running dashboard when the module loads. No
 * sourcemap: a map is a second file the manifest does not name.
 * `manifest.test.ts` holds the manifest to this name, and `dist.test.ts`
 * that it is the one file on disk.
 */
export const OUTPUT = {
  pages: { media: 'dist/pages/media.js' },
} as const;

export const BUILT_FILES: readonly string[] = Object.values(OUTPUT.pages);

const shim = (name: string): string => createRequire(import.meta.url).resolve(`@adminium/add-on-contracts/runtime/${name}`);
const HOST_ALIASES = [
  { find: /^react\/jsx-dev-runtime$/, replacement: shim('jsx-runtime') },
  { find: /^react\/jsx-runtime$/, replacement: shim('jsx-runtime') },
  { find: /^react-dom$/, replacement: shim('react-dom') },
  { find: /^react$/, replacement: shim('react') },
];

// The screen's tests read dates in UTC, wherever they run.
if (process.env['VITEST'] !== undefined) process.env['TZ'] = 'UTC';

export default defineConfig(({ mode }) => {
  if (mode === 'test') {
    return {
      test: {
        environment: 'node',
        include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
        setupFiles: ['src/pages/testing/host.tsx'],
        exclude: ['**/node_modules/**'],
        testTimeout: 120_000,
        fileParallelism: false,
      },
    };
  }
  return {
    plugins: [react()],
    resolve: { alias: HOST_ALIASES },
    build: {
      outDir: 'dist/pages',
      emptyOutDir: true,
      lib: { entry: 'src/pages/media/index.tsx', formats: ['es'], fileName: () => 'media.js' },
      rollupOptions: { external: [], output: { inlineDynamicImports: true } },
      target: 'es2022',
      sourcemap: false,
    },
  };
});
