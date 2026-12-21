/**
 * WHAT THE MEDIA PAGE DECIDES, with nothing drawn: which kind a file is, the
 * title a new upload starts with, how tags are written and read, what a list
 * asks the server for, and where the dashboard reads a stored file.
 */
import type { DataFilter, DataRow, DataValue } from './host.ts';

export const TABLE = 'media';
export const FILE_COLUMN = 'file';

export const KINDS = ['picture', 'video', 'document'] as const;
export type Kind = (typeof KINDS)[number];

/** The largest file the column takes: the most a column of mixed kinds may say. */
export const MAX_BYTES = 104_857_600;
export const TITLE_MAX = 200;
export const ALT_MAX = 200;
export const CAPTION_MAX = 2200;
export const TAGS_MAX = 500;
/** One tag's longest; a longer one is cut. */
export const TAG_MAX = 40;
/** A page of the gallery. */
export const PAGE_SIZE = 48;
/** How many of the newest items the tag list is read from. */
export const TAG_SOURCE_ROWS = 200;

/** The types the file chooser offers, as the column's rule takes them. */
export const ACCEPT = 'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,application/pdf,.png,.jpg,.jpeg,.webp,.gif,.mp4,.webm,.pdf';

const BY_TYPE: Readonly<Record<string, Kind>> = {
  'image/png': 'picture',
  'image/jpeg': 'picture',
  'image/webp': 'picture',
  'image/gif': 'picture',
  'video/mp4': 'video',
  'video/webm': 'video',
  'application/pdf': 'document',
};
const BY_ENDING: Readonly<Record<string, Kind>> = { png: 'picture', jpg: 'picture', jpeg: 'picture', webp: 'picture', gif: 'picture', mp4: 'video', webm: 'video', pdf: 'document' };

/** The kind of a file by its type, else by its name's ending; null for a file the column does not take. */
export function kindOf(type: string, name = ''): Kind | null {
  const byType = BY_TYPE[type.trim().toLowerCase().split(';')[0] ?? ''];
  if (byType !== undefined) return byType;
  if (type !== '' && type !== 'application/octet-stream') return null;
  const ending = /\.([a-z0-9]+)$/i.exec(name.trim())?.[1]?.toLowerCase() ?? '';
  return BY_ENDING[ending] ?? null;
}

/** A stored kind, or null for a value that is none. */
export function asKind(value: DataValue | undefined): Kind | null {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value) ? (value as Kind) : null;
}

/** The title an upload starts with: its file name, without the ending, with dashes and underscores as spaces; `fallback` for a file with no name. */
export function titleFromName(name: string, fallback: string): string {
  const bare = name.trim().replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  const title = bare === '' ? name.trim() : bare;
  return (title === '' ? fallback : title).slice(0, TITLE_MAX);
}

/** The tags a typed text holds: split at commas, trimmed, each once whatever its case, each at most `TAG_MAX` long. */
export function parseTags(text: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of (text ?? '').split(',')) {
    const tag = piece.trim().replace(/\s+/g, ' ').slice(0, TAG_MAX).trim();
    if (tag === '' || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out;
}

/** Tags as the column keeps them (`summer, sale`), or null for none; tags past `TAGS_MAX` characters are left out. */
export function tagsText(tags: readonly string[]): string | null {
  let out = '';
  for (const tag of tags) {
    const next = out === '' ? tag : `${out}, ${tag}`;
    if (next.length > TAGS_MAX) break;
    out = next;
  }
  return out === '' ? null : out;
}

/** Whether a row carries the tag, whatever its case. */
export function hasTag(row: DataRow, tag: string): boolean {
  const wanted = tag.trim().toLowerCase();
  return wanted === '' || parseTags(stringOf(row['tags'])).some((one) => one.toLowerCase() === wanted);
}

/** Every tag the rows carry, each once, in the order of the alphabet of the reader's language. */
export function tagsIn(rows: readonly DataRow[], locale = 'en-US'): string[] {
  const seen = new Map<string, string>();
  for (const row of rows) for (const tag of parseTags(stringOf(row['tags']))) if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag);
  return [...seen.values()].sort((a, b) => a.localeCompare(b, locale, { sensitivity: 'base' }));
}

export interface Choice {
  kind: Kind | '';
  tag: string;
  search: string;
}
export const NO_CHOICE: Choice = { kind: '', tag: '', search: '' };

/**
 * What the list asks the server for. A tag is asked as text the column
 * contains, which also finds `summertime` for `summer`: the page keeps only
 * the rows that carry the tag itself (`hasTag`).
 */
export function filtersFor(choice: Choice): DataFilter[] {
  const out: DataFilter[] = [];
  if (choice.kind !== '') out.push({ column: 'kind', op: 'eq', value: choice.kind });
  if (choice.tag.trim() !== '') out.push({ column: 'tags', op: 'contains', value: choice.tag.trim() });
  if (choice.search.trim() !== '') out.push({ column: 'title', op: 'contains', value: choice.search.trim() });
  return out;
}

export const isChosen = (choice: Choice): boolean => choice.kind !== '' || choice.tag.trim() !== '' || choice.search.trim() !== '';

/** A stored file's id, as the column holds it. */
const FILE_ID = /^file_[0-9A-Za-z]{10,40}$/;
export function fileIdOf(value: DataValue | undefined): string | null {
  return typeof value === 'string' && FILE_ID.test(value.trim()) ? value.trim() : null;
}

/** Where the signed-in dashboard reads a stored file: shown in the browser, or as a download. */
export function fileAddress(id: string, shown: boolean): string {
  return `/api/v1/files/${encodeURIComponent(id)}/content${shown ? '?inline=true' : ''}`;
}

/** A value as text, empty for none. */
export function stringOf(value: DataValue | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

/** A yes as each database says it: `true`, `1`, `'1'`, `'true'`. */
export function isYes(value: DataValue | undefined): boolean {
  return value === true || value === 1 || value === '1' || value === 'true' || value === 't';
}

export interface Draft {
  title: string;
  alt: string;
  caption: string;
  tags: string;
}

export function draftOf(row: DataRow | null): Draft {
  return { title: stringOf(row?.['title']), alt: stringOf(row?.['alt']), caption: stringOf(row?.['caption']), tags: stringOf(row?.['tags']) };
}

const orNull = (text: string): string | null => (text.trim() === '' ? null : text.trim());

/** What a save writes: the title trimmed, the others trimmed or emptied, the tags written once each. */
export function valuesOf(draft: Draft, kind: Kind | null): Record<string, string | null> {
  return {
    title: draft.title.trim(),
    ...(kind === 'picture' ? { alt: orNull(draft.alt) } : {}),
    caption: orNull(draft.caption),
    tags: tagsText(parseTags(draft.tags)),
  };
}

/** Whether the draft says anything the row does not. */
export function isChanged(draft: Draft, row: DataRow | null, kind: Kind | null): boolean {
  const now = valuesOf(draftOf(row), kind);
  const next = valuesOf(draft, kind);
  return Object.keys(next).some((key) => (now[key] ?? null) !== (next[key] ?? null));
}

/** Whether the draft may be saved. */
export function canSave(draft: Draft): boolean {
  return draft.title.trim() !== '' && draft.title.trim().length <= TITLE_MAX && draft.alt.length <= ALT_MAX && draft.caption.length <= CAPTION_MAX;
}

/** A table's name as words for people: no schema prefix, no underscores ("main.price_list" → "Price list"). */
export function tableWords(name: string): string {
  const bare = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : name;
  const words = bare.replace(/_/g, ' ').trim();
  return words === '' ? '' : words.charAt(0).toUpperCase() + words.slice(1);
}
