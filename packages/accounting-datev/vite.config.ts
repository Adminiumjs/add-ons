import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { build, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * THE FILES, AND THE NAMES THE MANIFEST GIVES THEM. `dist/server.js` is the
 * `accounting-file@1` half, one self-contained ES file for the engine's
 * `import()`. `dist/pages/*.js` are the console screens, one file each, with
 * the host's React and parts left to the published shims. None has a
 * sourcemap, so no comment ships.
 */
const PAGES = ['start', 'documents', 'matching', 'switches', 'files'] as const;
export const OUTPUT = { server: 'dist/server.js', pages: PAGES.map((page) => `dist/pages/${page}.js`) } as const;
export const BUILT_FILES: readonly string[] = [OUTPUT.server, ...OUTPUT.pages];

function screens(): Plugin {
  const shim = (name: string): string => fileURLToPath(new URL(`../../node_modules/@adminium/add-on-contracts/dist/runtime/${name}.js`, import.meta.url));
  return {
    name: 'add-on-accounting:screens',
    apply: 'build',
    async closeBundle() {
      for (const page of PAGES)
        await build({
          configFile: false,
          logLevel: 'warn',
          plugins: [react()],
          json: { namedExports: false },
          resolve: {
            alias: [
              { find: /^react\/jsx-dev-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react\/jsx-runtime$/, replacement: shim('jsx-runtime') },
              { find: /^react-dom$/, replacement: shim('react-dom') },
              { find: /^react$/, replacement: shim('react') },
            ],
          },
          build: {
            emptyOutDir: false,
            outDir: 'dist/pages',
            lib: { entry: `src/pages/${page}.tsx`, formats: ['es'], fileName: () => `${page}.js` },
            rollupOptions: { external: [], output: { inlineDynamicImports: true } },
            target: 'es2022',
            sourcemap: false,
          },
        });
    },
  };
}

export default defineConfig({
  plugins: [screens()],
  esbuild: { jsx: 'automatic' },
  build: {
    lib: { entry: 'src/server.ts', formats: ['es'], fileName: () => 'server.js' },
    rollupOptions: { external: [] },
    target: 'es2022',
    sourcemap: false,
    minify: false,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    exclude: ['**/node_modules/**', 'src/contract/**'],
    setupFiles: ['../books-console/src/testing/host.tsx'],
  },
});
