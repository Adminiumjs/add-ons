/**
 * EVERY ADD-ON'S `translations/` FOLDER, READ AS ADMINIUM READS IT.
 *
 * An add-on keeps its words in a `translations/` folder beside its manifest
 * (`adminium-translations/1`: `index.json`, then `<part>/<tag>.json`). A
 * server takes a package's words only when its reader finds no error in the
 * folder, and `adminium words check` is that reader run by hand. This runs it
 * over every add-on here that has a folder, so a word that would be refused
 * at install is refused here first.
 *
 * ── THE READER IS A MIRROR ──────────────────────────────────────────────────
 *
 * The reader is the server's own (`apps/server/src/translations/folder.ts`),
 * and the server is on no registry, so `testing/translations-folder.ts` here is a
 * copy of it, byte for byte: its one import from outside, the editor's ICU
 * check, comes from the published `@adminiumjs/i18n` under the same name the
 * server imports it by. A copy with nothing watching it drifts (the argument
 * `host-mirror.test.ts` makes one file over), so the last block reads the
 * server's file when an engine checkout sits beside this repo
 * (`ADMINIUM_ENGINE`, or `../adminium`) and fails on any difference. A clean
 * clone of this repo alone has no engine beside it: that block skips and says
 * why.
 *
 * The check's other half, files under `translations/` that `index.json` names
 * no part and language for, is the CLI's (`words/shared.ts`) and is restated
 * here in its few lines.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

// @ts-expect-error — a build script, plain JavaScript with no types of its own.
import { manifestState, stringsState } from '../../../scripts/words/sync.mjs';
import { readTranslationsFolder, TRANSLATIONS_DIR, type FolderProblem, type ReadFolderResult } from './testing/translations-folder.ts';

const PACKAGES = fileURLToPath(new URL('../../', import.meta.url));
const REPO = resolve(PACKAGES, '..');

/** Every package here with a `translations/index.json`, by its folder name. */
const WITH_WORDS = readdirSync(PACKAGES)
  .filter((name) => existsSync(join(PACKAGES, name, TRANSLATIONS_DIR, 'index.json')))
  .sort();

const diskReader =
  (folder: string) =>
  async (path: string): Promise<Buffer | null> => {
    const file = join(folder, ...path.split('/'));
    return existsSync(file) && statSync(file).isFile() ? readFileSync(file) : null;
  };

/** Files under `translations/` the index names no part and language for (a package's review notes, `status/`, aside). */
function strayFiles(folder: string, result: ReadFolderResult): FolderProblem[] {
  if (result.folder === null) return [];
  const known = new Set(['index.json']);
  for (const part of result.folder.index.parts) for (const tag of result.folder.index.languages) known.add(`${part}/${tag}.json`);
  const out: FolderProblem[] = [];
  const walk = (dir: string, prefix: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) {
        if (path !== 'status') walk(join(dir, entry.name), path);
      } else if (!known.has(path)) out.push({ level: 'warning', path: `${TRANSLATIONS_DIR}/${path}`, message: 'index.json names no part and language this file is for, so nothing reads it.' });
    }
  };
  walk(join(folder, TRANSLATIONS_DIR), '');
  return out;
}

const said = (problems: readonly FolderProblem[]): string[] => problems.map((problem) => `${problem.level} ${problem.path}${problem.key === undefined ? '' : ` "${problem.key}"`}: ${problem.message}`);

describe('the add-ons that keep their words in translations/', () => {
  it('are found (a package moves its words there one at a time)', () => {
    expect(WITH_WORDS.length).toBeGreaterThan(0);
  });

  describe.each(WITH_WORDS)('%s', (name) => {
    const folder = join(PACKAGES, name);

    it('has a folder the server takes: no error, no file nothing reads', async () => {
      const result = await readTranslationsFolder(diskReader(folder));
      const problems = [...result.problems, ...strayFiles(folder, result)];
      expect(result.folder, said(problems).join('\n')).not.toBeNull();
      expect(said(problems.filter((problem) => problem.level === 'error'))).toEqual([]);
      // A warning does not stop a server taking the words, and here it is not let in either: each is a word that shows wrong.
      expect(said(problems)).toEqual([]);
    });

    it('has a manifest and a strings file that say what the folder says: an Adminium that does not read the folder reads them', () => {
      const behind = [manifestState(folder), stringsState(folder)]
        .filter((state): state is { file: string; now: string; next: string } => state !== null && state.now !== state.next)
        .map((state) => state.file.slice(folder.length + 1));
      expect(behind, `${name}: these are behind translations/: run \`npm run build\` in it`).toEqual([]);
    });

    it('ships it: the folder is in the files the release packs (a package never published ships nothing)', () => {
      const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { files?: string[]; private?: boolean; heldBack?: string };
      if (pkg.private === true && pkg.heldBack === undefined) expect(pkg.files).toBeUndefined();
      else expect(pkg.files ?? []).toContain(TRANSLATIONS_DIR);
    });

    it('keeps no second copy of a page bundle’s words: the folder is where they are', () => {
      const copies: string[] = [];
      const walk = (dir: string): void => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
          const path = join(dir, entry.name);
          if (entry.isDirectory()) walk(path);
          else if (/\/strings\/(?:[\w-]+\/)?[a-z]{2,3}-[A-Z]{2}\.ts$/.test(path)) copies.push(path.slice(folder.length + 1));
        }
      };
      for (const pages of ['src/pages/strings', 'src/page/strings', 'src/browser/strings']) if (existsSync(join(folder, pages))) walk(join(folder, pages));
      expect(copies).toEqual([]);
    });
  });
});

/** Where the engine's source is, if it is beside this repo. */
function engineReader(): string | null {
  const roots = [process.env['ADMINIUM_ENGINE'], join(REPO, '..', 'adminium')].filter((root): root is string => root !== undefined && root !== '');
  for (const root of roots) {
    const file = join(root, 'apps/server/src/translations/folder.ts');
    if (existsSync(file)) return file;
  }
  return null;
}

describe('the reader is the server’s own', () => {
  const engine = engineReader();

  it.skipIf(engine === null)('byte for byte (an engine checkout beside this repo, or ADMINIUM_ENGINE)', () => {
    expect(readFileSync(fileURLToPath(new URL('./testing/translations-folder.ts', import.meta.url)), 'utf8')).toBe(readFileSync(engine as string, 'utf8'));
  });
});
