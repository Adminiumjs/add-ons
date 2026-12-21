/**
 * WHAT THE PACKAGE PROMISES, read from its manifest.
 *
 * One table of its own, one page that reads and writes it through the data
 * kit, files kept in one file column of the kinds and size the engine allows,
 * and every word in the eight languages the other add-ons ship.
 */
import { validateManifest } from '@adminiumjs/manifest';
import { describe, expect, it } from 'vitest';

import manifest from '../manifest.json' with { type: 'json' };
import pkg from '../package.json' with { type: 'json' };
import { BUILT_FILES, OUTPUT } from '../vite.config.ts';
import { ACCEPT, ALT_MAX, CAPTION_MAX, FILE_COLUMN, KINDS, MAX_BYTES, TABLE, TAGS_MAX, TITLE_MAX } from './pages/media/model.ts';

const LOCALES = ['ar-EG', 'cs-CZ', 'da-DK', 'de-DE', 'en-US', 'fr-FR', 'zh-CN', 'zh-TW'];
const table = manifest.requiredSchema.tables[0]!;
type Column = { ref: string; type: string; maxLength?: number; nullable?: boolean; default?: unknown; role?: string; enum?: string[]; label?: Record<string, string>; rules?: Record<string, unknown> };
const column = (ref: string): Column => {
  const found = (table.columns as Column[]).find((one) => one.ref === ref);
  if (found === undefined) throw new Error(`no column ${ref}`);
  return found;
};

describe('the manifest', () => {
  it('validates', () => {
    const result = validateManifest(manifest);
    expect(result.ok ? [] : result.issues.map((issue) => `${String(issue.path)}: ${issue.message}`)).toEqual([]);
  });

  it('is the package, at the package’s version', () => {
    expect(manifest.key).toBe('media');
    expect(pkg.name).toBe(`@adminium/add-on-${manifest.key}`);
    expect(manifest.version).toBe(pkg.version);
    expect(manifest.license).toBe(pkg.license);
  });

  it('attaches to every app, connects to nothing and asks for no capability', () => {
    expect(manifest.addOn.attaches).toEqual([{ app: '*', range: '*' }]);
    expect(manifest.addOn.connect).toEqual({ kind: 'none' });
    expect(manifest.compatibility.requires).toEqual([]);
    const block = manifest.addOn as Record<string, unknown>;
    for (const absent of ['slots', 'provides', 'network', 'framedPage']) expect(block[absent], absent).toBeUndefined();
  });

  it('needs the release whose data kit uploads, and whose MP4 check knows every web encoder', () => {
    expect(manifest.compatibility.minAdminiumVersion).toBe('0.4.0');
  });

  it('names exactly the file the build writes', () => {
    expect(manifest.addOn.hostApi).toBe(2);
    expect(manifest.addOn.pages.map((page) => page.client)).toEqual(Object.values(OUTPUT.pages));
    expect(manifest.addOn.pages.map((page) => page.ref)).toEqual(Object.keys(OUTPUT.pages));
    expect([...BUILT_FILES]).toEqual(manifest.addOn.pages.map((page) => page.client));
  });
});

describe('the media table', () => {
  it('is the one table, under the name the page uses', () => {
    expect(manifest.requiredSchema.prefixed).toBe(true);
    expect(manifest.requiredSchema.tables.map((one) => one.ref)).toEqual([TABLE]);
    expect(table.columns.map((one) => one.ref)).toEqual(['id', 'title', 'file', 'kind', 'alt', 'caption', 'tags', 'made_with_ai', 'source', 'for_table', 'for_record', 'created_at', 'updated_at']);
  });

  it('keeps one file of a picture, a video or a PDF, up to the 100 MiB a column of mixed kinds may say', () => {
    const file = column(FILE_COLUMN);
    expect(file.type).toBe('text');
    expect(file.nullable).toBe(true);
    // A text file column holds one id of 31 characters.
    expect(file.maxLength).toBeGreaterThanOrEqual(31);
    expect(file.rules).toEqual({ file: { accept: ['png', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'pdf'], maxBytes: MAX_BYTES } });
    expect(MAX_BYTES).toBe(100 * 1024 * 1024);
    // The chooser offers the same kinds the column takes, and no other.
    for (const type of ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'video/mp4', 'video/webm', 'application/pdf']) expect(ACCEPT.split(','), type).toContain(type);
    expect(ACCEPT.split(',').filter((one) => !one.startsWith('.'))).toHaveLength(7);
  });

  it('asks a title of every item, and keeps the lengths the page holds them to', () => {
    expect(column('title')).toMatchObject({ type: 'text', maxLength: TITLE_MAX, rules: { required: true, normalize: 'trim' } });
    expect(column('title').nullable).toBeUndefined();
    expect(column('alt')).toMatchObject({ maxLength: ALT_MAX, nullable: true });
    expect(column('caption')).toMatchObject({ nullable: true, rules: { validation: { maxLength: CAPTION_MAX } } });
    expect(column('caption').maxLength).toBeUndefined();
    expect(column('tags')).toMatchObject({ type: 'text', maxLength: TAGS_MAX, nullable: true });
  });

  it('knows three kinds, each named in eight languages', () => {
    const kind = column('kind');
    expect(kind.enum).toEqual([...KINDS]);
    const labels = (kind.rules as { enumLabels: { labels: Record<string, Record<string, string>> } }).enumLabels.labels;
    expect(Object.keys(labels)).toEqual([...KINDS]);
    for (const value of KINDS) expect(Object.keys(labels[value]!).sort(), value).toEqual(LOCALES);
  });

  it('starts an item as not made with AI, and keeps what made it and what it was made for', () => {
    expect(column('made_with_ai')).toMatchObject({ type: 'bool', default: false });
    for (const ref of ['source', 'for_table', 'for_record']) expect(column(ref), ref).toMatchObject({ type: 'text', nullable: true });
    expect(column('for_table').rules).toEqual({ tableRef: true });
  });

  it('is stamped when it is added and when it changes', () => {
    expect(column('created_at')).toMatchObject({ type: 'timestamptz', role: 'created_at' });
    expect(column('updated_at')).toMatchObject({ type: 'timestamptz', role: 'updated_at' });
  });

  it('is only read by an app’s own roles', () => {
    expect(table.appGrants).toEqual({ actions: ['read'] });
  });

  it('is named in all eight languages, every column of it, and so are its page and role', () => {
    expect(Object.keys(table.label).sort()).toEqual(LOCALES);
    expect(Object.keys(table.labelPlural).sort()).toEqual(LOCALES);
    for (const one of (table.columns as Column[]).filter((c) => c.ref !== 'id')) expect(Object.keys(one.label ?? {}).sort(), one.ref).toEqual(LOCALES);
    expect(Object.keys(manifest.addOn.pages[0]!.titles).sort()).toEqual(LOCALES);
    expect(Object.keys(manifest.roles[0]!.names).sort()).toEqual(LOCALES);
  });
});

describe('the manager role', () => {
  it('reads, adds, changes and deletes media, and opens the page', () => {
    expect(manifest.roles.map((role) => role.key)).toEqual(['manager']);
    expect(manifest.roles[0]!.permissions).toEqual(['table:@media:read', 'table:@media:create', 'table:@media:update', 'table:@media:delete', 'page:@media:view']);
  });
});
