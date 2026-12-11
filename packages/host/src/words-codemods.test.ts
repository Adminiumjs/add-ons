/**
 * THE CODEMODS THAT MOVE AN ADD-ON'S WORDS INTO ITS `translations/` FOLDER.
 *
 * `scripts/words/` reads each way an add-on keeps its words today and writes
 * the folder; `convert.mjs` runs them per package. What they must never do is
 * decide a word: two sources disagreeing stops them, a manifest label that
 * needs two translations keeps both, and a manifest synced from the folder
 * changes words and nothing else. Each of those is held here on small
 * packages written for the test, so a codemod is trusted before it touches a
 * real one.
 */
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

// @ts-expect-error — build scripts, plain JavaScript with no types of their own.
import { folderFiles, languagesOf, mergeWords, withoutAddOnPrefix } from '../../../scripts/words/folder.mjs';
// @ts-expect-error — as above.
import { read as readStrings } from '../../../scripts/words/i18n-strings.mjs';
// @ts-expect-error — as above.
import { readManifest, syncedManifest } from '../../../scripts/words/manifest-words.mjs';
// @ts-expect-error — as above.
import { read as readPages, rewiredIndex } from '../../../scripts/words/page-strings.mjs';
// @ts-expect-error — as above.
import { flatten, read as readServer } from '../../../scripts/words/server-words.mjs';
import { sectionWords } from '../../../scripts/words/vite-plugin.mjs';
// @ts-expect-error — as above.
import { rewriteRows } from '../../../scripts/words/rows.mjs';

type Words = Record<string, Record<string, Record<string, string>>>;

const scratch = mkdtempSync(join(tmpdir(), 'words-codemods-'));
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
const write = (path: string, text: string): string => {
  const file = join(scratch, path);
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, text);
  return file;
};

describe('the folder', () => {
  it('drops the add-on prefix, and only that', () => {
    expect(withoutAddOnPrefix('addon.invoices.refuse.missing', 'invoices')).toBe('refuse.missing');
    expect(withoutAddOnPrefix('list.title', 'invoices')).toBe('list.title');
    expect(withoutAddOnPrefix('addon.offers.x', 'invoices')).toBe('addon.offers.x');
  });

  it('refuses two sources giving one key two texts', () => {
    const words: Words = {};
    mergeWords(words, { staff: { 'en-US': { 'a.b': 'One' } } });
    mergeWords(words, { staff: { 'en-US': { 'a.b': 'One' } } });
    expect(() => mergeWords(words, { staff: { 'en-US': { 'a.b': 'Two' } } }, 'second')).toThrow('second: staff/en-US "a.b"');
    expect(() => mergeWords(words, { screens: { 'en-US': {} } })).toThrow('"screens" is not a part');
  });

  it('lists the English first, the eight in their order, then any other; a language missing a word is partial', () => {
    const words: Words = { staff: { 'fr-FR': { 'a.b': 'Un' }, 'es-ES': {}, 'en-US': { 'a.b': 'One', 'a.c': 'Two' }, 'de-DE': { 'a.b': 'Eins', 'a.c': 'Zwei' } } };
    expect(languagesOf(words)).toEqual(['en-US', 'de-DE', 'fr-FR', 'es-ES']);
    const files = folderFiles(words, { plural: 'icu' }) as Record<string, string>;
    const index = JSON.parse(files['translations/index.json'] as string) as Record<string, unknown>;
    expect(index).toMatchObject({ format: 'adminium-translations/1', english: 'en-US', parts: ['staff'], partial: ['fr-FR', 'es-ES'], plural: 'icu' });
    expect(files['translations/staff/es-ES.json']).toBe('{}\n');
    expect(Object.keys(files).sort()).toEqual(['translations/index.json', ...['de-DE', 'en-US', 'es-ES', 'fr-FR'].map((tag) => `translations/staff/${tag}.json`)]);
  });
});

describe('the page bundle codemod', () => {
  write('pkg/src/pages/strings/en-US.ts', "export const shared = { 'shared.cancel': 'Cancel' };\n\nexport const list = { 'list.title': 'Forms', 'list.empty': 'None yet' };\n\nexport { editor } from './editor/en-US.ts';\n");
  write('pkg/src/pages/strings/editor/en-US.ts', "export const editor = { 'editor.save': 'Save' };\n");
  write('pkg/src/pages/strings/de-DE.ts', "export const list = { 'list.title': 'Formulare', 'list.empty': 'Noch keine' };\nexport const shared = { 'shared.cancel': 'Abbrechen' };\nexport { editor } from './editor/de-DE.ts';\n");
  write('pkg/src/pages/strings/editor/de-DE.ts', "export const editor = { 'editor.save': 'Sichern' };\n");

  it('reads every section of a language into one object, in the order the English writes its sections', async () => {
    const words = (await readPages(join(scratch, 'pkg/src/pages/strings'), { part: 'staff', addOn: 'forms' })) as Words;
    expect(Object.keys(words['staff']?.['en-US'] ?? {})).toEqual(['shared.cancel', 'list.title', 'list.empty', 'editor.save']);
    expect(Object.keys(words['staff']?.['de-DE'] ?? {})).toEqual(['shared.cancel', 'list.title', 'list.empty', 'editor.save']);
    expect(words['staff']?.['de-DE']?.['editor.save']).toBe('Sichern');
  });

  it('refuses a key outside its section: the section is how the screens get their words back', async () => {
    write('bad/strings/en-US.ts', "export const list = { 'shared.cancel': 'Cancel' };\n");
    await expect(readPages(join(scratch, 'bad/strings'), { part: 'staff', addOn: 'forms' })).rejects.toThrow('does not start with "list."');
  });

  it('rewires the index to the folder: one import per section, each export that import', () => {
    const index = [
      "import * as deDE from './de-DE.ts';",
      "import * as enUS from './en-US.ts';",
      '',
      "export type Section = 'shared' | 'list';",
      'export type InEveryLanguage = Readonly<Record<string, Readonly<Record<string, string>>>>;',
      "const of = (section: Section): InEveryLanguage => ({ 'en-US': enUS[section], 'de-DE': deDE[section] });",
      "export const SHARED: InEveryLanguage = of('shared');",
      "export const LIST: InEveryLanguage = { 'en-US': enUS.list, 'de-DE': deDE.list };",
      '',
    ].join('\n');
    const next = rewiredIndex(index, { indexDir: '/p/src/pages/strings', packageDir: '/p', part: 'staff' }) as string;
    expect(next).toContain("import listWords from '../../../translations/staff/list.section';\nimport sharedWords from '../../../translations/staff/shared.section';\n");
    expect(next).toContain('export const SHARED: InEveryLanguage = sharedWords;\nexport const LIST: InEveryLanguage = listWords;');
    expect(next).not.toMatch(/enUS|deDE|const of/);
    expect(() => rewiredIndex("import enUS from './en-US.js';\n", { indexDir: '/p/s', packageDir: '/p', part: 'staff' })).toThrow('rewire it by hand');
    expect(() => rewiredIndex("import * as enUS from './en-US.ts';\nexport const X = enUS.list;\n", { indexDir: '/p/s', packageDir: '/p', part: 'staff' })).toThrow('rewire it by hand');
  });

  it('builds a section in every language from the part, in the file’s order, and nothing of another section', () => {
    write('folder/translations/index.json', JSON.stringify({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US', 'de-DE'], parts: ['staff'], plural: 'icu' }));
    write('folder/translations/staff/en-US.json', JSON.stringify({ 'list.b': 'B', 'list.a': 'A', 'listing.c': 'C', 'shared.x': 'X' }));
    write('folder/translations/staff/de-DE.json', JSON.stringify({ 'list.b': 'Be', 'list.a': 'Ah', 'listing.c': 'Ce', 'shared.x': 'Ix' }));
    const list = sectionWords(join(scratch, 'folder/translations/staff'), 'list') as Record<string, Record<string, string>>;
    expect(list).toEqual({ 'en-US': { 'list.b': 'B', 'list.a': 'A' }, 'de-DE': { 'list.b': 'Be', 'list.a': 'Ah' } });
    expect(Object.keys(list['en-US'] ?? {})).toEqual(['list.b', 'list.a']);
    expect(() => sectionWords(join(scratch, 'folder/translations/staff'), 'nothing')).toThrow('no English word in the section "nothing"');
  });
});

describe('the host bundle codemod', () => {
  it('takes the one export of words by language, drops the prefix and files a key by its first word', async () => {
    write('l5/src/i18n/strings.ts', "export const NOT_A_QUANTITY = [];\nexport const holidayStrings = { 'en-US': { 'addon.holidays.line': 'Days', 'addon.holidays.checkout.note': 'Closed' }, 'de-DE': { 'addon.holidays.line': 'Tage', 'addon.holidays.checkout.note': 'Zu' } };\n");
    const words = (await readStrings(join(scratch, 'l5'), { addOn: 'holidays', parts: { checkout: 'customer' } })) as Words;
    expect(words['shared']).toEqual({ 'en-US': { line: 'Days' }, 'de-DE': { line: 'Tage' } });
    expect(words['customer']).toEqual({ 'en-US': { 'checkout.note': 'Closed' }, 'de-DE': { 'checkout.note': 'Zu' } });
  });

  it('refuses a key of another add-on', async () => {
    write('l5b/src/i18n/strings.ts', "export const strings = { 'en-US': { 'addon.other.line': 'Days' } };\n");
    await expect(readStrings(join(scratch, 'l5b'), { addOn: 'holidays' })).rejects.toThrow('is not under addon.holidays.');
  });
});

describe('the server words codemod', () => {
  it('flattens a language’s words under the module’s prefix', () => {
    expect(flatten({ issued: 'Issued', kind: { invoice: 'Invoice' } }, 'render')).toEqual({ 'render.issued': 'Issued', 'render.kind.invoice': 'Invoice' });
  });

  it('reads words by language and words by word into the customer part', async () => {
    write('srv/by-language.ts', "const W = { 'en-US': { due: 'Due' }, 'de-DE': { due: 'Fällig' } };\nexport const LOCALES = Object.keys(W);\nexport const wordsFor = (tag: string) => W[tag as keyof typeof W];\n");
    write('srv/by-word.ts', "export const WORDS = { voucher: { 'en-US': 'Voucher', 'de-DE': 'Gutschein' } };\n");
    expect(await readServer(join(scratch, 'srv'), { file: 'by-language.ts', shape: 'byLanguage', prefix: 'render' })).toEqual({ customer: { 'en-US': { 'render.due': 'Due' }, 'de-DE': { 'render.due': 'Fällig' } } });
    expect(await readServer(join(scratch, 'srv'), { file: 'by-word.ts', shape: 'byWord', prefix: 'documents' })).toEqual({ customer: { 'en-US': { 'documents.voucher': 'Voucher' }, 'de-DE': { 'documents.voucher': 'Gutschein' } } });
  });

  it('reads a table by language, a template written as a function becoming a message with the hole it is given', async () => {
    write('srv/table.ts', "export const BOX = { 'en-US': { open: 'Open', stars: (r: string) => `${r} of 5` }, 'de-DE': { open: 'Öffnen', stars: (r: string) => `${r} von 5` } };\n");
    expect(await readServer(join(scratch, 'srv'), { file: 'table.ts', shape: 'table', words: 'BOX', prefix: 'box', holes: { stars: 'rating' } })).toEqual({
      customer: { 'en-US': { 'box.open': 'Open', 'box.stars': '{rating} of 5' }, 'de-DE': { 'box.open': 'Öffnen', 'box.stars': '{rating} von 5' } },
    });
    await expect(readServer(join(scratch, 'srv'), { file: 'table.ts', shape: 'table', words: 'BOX', prefix: 'box' })).rejects.toThrow('name its hole');
  });
});

describe('the manifest codemod and its sync', () => {
  const name = (cs: string): Record<string, string> => ({ 'en-US': 'Name', 'cs-CZ': cs });
  const manifest = { tables: [{ columns: [{ label: name('Jméno') }, { label: name('Název') }, { label: name('Název') }] }], roles: [{ names: { 'en-US': 'Editor', 'cs-CZ': 'Editor' } }], description: { key: 'addon.x.description', fallback: 'Not a map' } };

  it('keys every label by its English; the word used most goes in the folder, the others are kept apart', () => {
    const { words, split } = readManifest(manifest) as { words: Words; split: Record<string, Record<string, string[]>> };
    expect(words['manifest']).toEqual({ 'en-US': { Name: 'Name', Editor: 'Editor' }, 'cs-CZ': { Name: 'Název', Editor: 'Editor' } });
    expect(split).toEqual({ Name: { 'cs-CZ': ['Jméno'] } });
  });

  it('writes the folder’s words into the manifest, keeps a split word where it is, and changes nothing else', () => {
    const text = '{\n  "tables": [{"columns": [{"label": {"en-US": "Name", "cs-CZ": "Jméno"}}, {"label": {"en-US": "Name", "cs-CZ": "Název"}}]}],\n  "roles": [ { "names": { "en-US": "Editor", "cs-CZ": "Editor" } } ]\n}\n';
    const folder = { 'en-US': { Name: 'Name', Editor: 'Editor' }, 'cs-CZ': { Name: 'Označení', Editor: 'Redaktor' } };
    const next = syncedManifest(text, folder, { Name: { 'cs-CZ': ['Jméno'] } }) as string;
    expect(next).toBe(text.replace('"Název"', '"Označení"').replace('"cs-CZ": "Editor"', '"cs-CZ": "Redaktor"'));
    expect(syncedManifest(next, folder, { Name: { 'cs-CZ': ['Jméno'] } })).toBe(next);
  });

  it('refuses a manifest word the folder does not have, rather than drop it', () => {
    expect(() => syncedManifest('{"label": {"en-US": "Name", "da-DK": "Navn"}}', { 'en-US': { Name: 'Name' } })).toThrow('no da-DK word for "Name"');
  });
});

describe('the row codemod', () => {
  const tags = ['en-US', 'de-DE', 'fr-FR'];
  const folder = { 'de-DE': { Name: 'Name', Offered: 'Angeboten' }, 'fr-FR': { Name: 'Nom', Offered: 'Proposé' } };

  it('leaves a row its English, and a language only where the row says something the folder does not', () => {
    const source = "const a = w('Name', 'Name', \"Nom\");\nconst b = w(\n  'Offered',\n  'Im Angebot',\n  'Proposé',\n);\nconst c = w(name, 'x', 'y');\n";
    const { text, rewritten, missing } = rewriteRows(source, { fn: 'w', tags, folder }) as { text: string; rewritten: number; missing: string[] };
    expect(text).toBe("const a = w('Name');\nconst b = w('Offered', { 'de-DE': 'Im Angebot' });\nconst c = w(name, 'x', 'y');\n");
    expect([rewritten, missing]).toEqual([2, []]);
  });

  it('leaves a row as written when the folder lacks one of its languages, and says which', () => {
    const { text, missing } = rewriteRows("w('Gone', 'Weg', 'Parti')", { fn: 'w', tags, folder }) as { text: string; missing: string[] };
    expect(text).toBe("w('Gone', 'Weg', 'Parti')");
    expect(missing).toEqual(['Gone']);
  });
});
