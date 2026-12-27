import { defineConfig } from 'vitest/config';

/** The screens against a real Adminium and its practice books, on SQLite: `ADMINIUM_REPO=<a built checkout> npm run contract`. */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: { include: ['src/contract/**/*.contract.test.tsx'], setupFiles: ['src/testing/host.tsx'], environment: 'jsdom', testTimeout: 180_000, hookTimeout: 300_000, fileParallelism: false, passWithNoTests: false },
});
