import { defineConfig } from 'vitest/config';

/** The add-on inside a real Adminium, on each database: `ADMINIUM_REPO=<a built checkout> npx vitest run --config vitest.contract.ts`. */
export default defineConfig({
  test: { include: ['src/contract/**/*.contract.test.ts'], environment: 'node', testTimeout: 300_000, hookTimeout: 600_000, fileParallelism: false, passWithNoTests: false },
});
