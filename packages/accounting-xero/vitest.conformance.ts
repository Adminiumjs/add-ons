import { join } from 'node:path';

import { defineConfig } from 'vitest/config';

const repo = process.env['ADMINIUM_REPO'];
if (repo === undefined) throw new Error('Set ADMINIUM_REPO to a built Adminium checkout');

/**
 * Adminium's own suite for `accounting-provider@1`, against the stand-in:
 * `ADMINIUM_REPO=<a built checkout> npm run conformance`. The tests run the
 * published one; this is the one of the next release.
 */
export default defineConfig({
  resolve: { alias: { 'adminium-conformance': join(repo, 'packages/add-on-contracts/dist/testing/accounting-provider.js') }, dedupe: ['vitest'] },
  test: { include: ['src/contract/**/*.conformance.ts'], server: { deps: { inline: [/add-on-contracts/] } }, passWithNoTests: false },
});
