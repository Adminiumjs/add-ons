import { defineConfig } from 'vitest/config';

/**
 * The built add-on in a real Adminium, with the practice apps:
 * `npm run build && ADMINIUM_REPO=<a built checkout> npm run contract`. On
 * SQLite, and on PostgreSQL and MySQL where `TEST_POSTGRES_URL` and
 * `TEST_MYSQL_URL` say where one is.
 */
export default defineConfig({
  esbuild: { jsx: 'automatic' },
  test: { include: ['src/contract/**/*.contract.test.tsx'], setupFiles: ['../books-console/src/testing/host.tsx'], environment: 'jsdom', testTimeout: 180_000, hookTimeout: 300_000, fileParallelism: false, passWithNoTests: false },
});
