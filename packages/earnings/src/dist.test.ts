/**
 * The built file: the one the manifest names, nothing else beside it, no
 * sourcemap, no banned word, and small enough to run in a save.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import { BUILT_FILES } from '../vite.config.ts';
import { buildForReal, DIST } from './testing/build.ts';
import { bannedHitsIn, manifestToSweep } from './testing/lexicon.ts';
import { builtServer, FILE_MAX_BYTES } from './testing/vm.ts';

function built(dir = DIST): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    return statSync(path).isDirectory() ? built(path) : [path];
  });
}

beforeAll(() => {
  buildForReal();
}, 180_000);

describe('the build', () => {
  it('writes the file the manifest names, and no other', () => {
    for (const entry of manifest.addOn.provides) expect(existsSync(join(DIST, '..', entry.server))).toBe(true);
    expect(built().map((file) => relative(DIST, file)).sort()).toEqual(BUILT_FILES.map((path) => path.replace(/^dist\//, '')).sort());
  });

  it('emits no sourcemap', () => {
    for (const file of built()) expect(readFileSync(file, 'utf8')).not.toContain('sourceMappingURL');
  });

  it('stays under the size a save runs', () => {
    expect(builtServer().length).toBeLessThan(FILE_MAX_BYTES);
  });

  it('carries no banned word, in the file or the manifest', () => {
    expect(bannedHitsIn(builtServer())).toEqual([]);
    expect(bannedHitsIn(manifestToSweep(manifest))).toEqual([]);
  });
});
