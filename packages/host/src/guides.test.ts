/**
 * A guide in another language says the buttons as the screen says them.
 *
 * Guides live in `packages/<add-on>/docs/`, translated ones in
 * `docs/<language>/` under the same file name. A driver reads "tap Alles in
 * Ordnung" and looks for exactly that. So wherever the English guide sets a
 * word of the screen in bold or italics, the translated guide has to set that
 * word's own translation the same way, taken from the add-on's word files.
 * Rename a button and forget the guide, and this goes red.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const PACKAGES = fileURLToPath(new URL('../..', import.meta.url));
const LANGUAGE = /^[a-z]{2}-[A-Z]{2}$/;

type Words = Record<string, string>;

/** Every word file of one language, keys kept apart by the file they are in. */
function words(name: string, language: string): Words {
  const root = join(PACKAGES, name, 'translations');
  const out: Words = {};
  for (const part of readdirSync(root, { withFileTypes: true })) {
    if (!part.isDirectory()) continue;
    const file = join(root, part.name, `${language}.json`);
    if (!existsSync(file)) continue;
    for (const [key, value] of Object.entries(JSON.parse(readFileSync(file, 'utf8')) as object)) {
      if (typeof value === 'string') out[`${part.name}:${key}`] = value;
    }
  }
  return out;
}

/** One spelling for comparing: no wrapping, straight quotes, no closing mark, no case. */
function plain(text: string): string {
  return text
    .replace(/\s+/gu, ' ')
    .replace(/[’‘]/gu, "'")
    .trim()
    .replace(/\s*[.:…。：]+$/u, '')
    .toLowerCase();
}

/** What a guide sets in bold or italics. */
function emphasised(text: string): string[] {
  return [...text.matchAll(/\*\*(.+?)\*\*|\*([^*\n][^*]*?)\*/gsu)].map((m) => plain(m[1] ?? m[2]!));
}

const headings = (text: string) => [...text.matchAll(/^(#+) /gmu)].map((m) => m[1]!.length);

const guides = readdirSync(PACKAGES).flatMap((name) => {
  const docs = join(PACKAGES, name, 'docs');
  if (!existsSync(docs)) return [];
  return readdirSync(docs)
    .filter((entry) => LANGUAGE.test(entry))
    .flatMap((language) =>
      readdirSync(join(docs, language)).map((file) => ({ name, language, file })),
    );
});

describe('the guides in other languages', () => {
  it('finds some', () => {
    expect(guides.length).toBeGreaterThan(20);
  });

  it.each(guides)('$name: $language/$file stands beside its English one', ({ name, language, file }) => {
    const docs = join(PACKAGES, name, 'docs');
    expect(existsSync(join(docs, file)), 'no English guide of this name').toBe(true);
    expect(headings(readFileSync(join(docs, language, file), 'utf8'))).toEqual(
      headings(readFileSync(join(docs, file), 'utf8')),
    );
    const lists = [join(docs, 'README.md'), join(docs, language, 'README.md')].filter(existsSync);
    const links = lists.map((list) => readFileSync(list, 'utf8')).join('\n');
    expect(
      links.includes(`(${language}/${file})`) || links.includes(`(${file})`),
      'nothing links to it',
    ).toBe(true);
  });

  it.each(guides)('$name: $language/$file names the buttons as the screen does', (guide) => {
    const docs = join(PACKAGES, guide.name, 'docs');
    const english = words(guide.name, 'en-US');
    const theirs = words(guide.name, guide.language);
    const said = new Set(emphasised(readFileSync(join(docs, guide.language, guide.file), 'utf8')));
    const wrong: string[] = [];
    for (const span of new Set(emphasised(readFileSync(join(docs, guide.file), 'utf8')))) {
      const keys = Object.keys(english).filter((key) => plain(english[key]!) === span);
      if (keys.length === 0) continue;
      const wanted = [...new Set(keys.flatMap((key) => (theirs[key] ? [plain(theirs[key]!)] : [])))];
      if (!wanted.some((word) => said.has(word))) wrong.push(`"${span}" is ${wanted.join(' or ')}`);
    }
    expect(wrong, `\n  ${wrong.join('\n  ')}\n`).toEqual([]);
  });
});
