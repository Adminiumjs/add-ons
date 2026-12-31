/**
 * A paper that came inside the invoice, handed over as a file to keep. Only of
 * the kinds the European standard allows, only where the first bytes are of
 * that kind, and under a name that can only end the way its kind ends: what a
 * stranger calls a file is a wish, not a fact. Nothing here opens one.
 */
import type { ReadPaper } from '../read/model.ts';

const KINDS: ReadonlyMap<string, { readonly end: string; readonly begins: readonly number[] }> = new Map(Object.entries({
  'application/pdf': { end: 'pdf', begins: [0x25, 0x50, 0x44, 0x46] },
  'image/png': { end: 'png', begins: [0x89, 0x50, 0x4e, 0x47] },
  'image/jpeg': { end: 'jpg', begins: [0xff, 0xd8, 0xff] },
  'text/csv': { end: 'csv', begins: [] },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': { end: 'xlsx', begins: [0x50, 0x4b] },
  'application/vnd.oasis.opendocument.spreadsheet': { end: 'ods', begins: [0x50, 0x4b] },
}));

export interface PaperFile {
  readonly name: string;
  readonly bytes: Uint8Array;
}

/** The size its base64 comes to, without unpacking it. */
export const paperSize = (paper: ReadPaper): number => Math.floor((paper.data.length * 3) / 4);

/** The file, or `null` for one that is not handed over. */
export function paperFile(paper: ReadPaper): PaperFile | null {
  const kind = KINDS.get(paper.type.toLowerCase());
  if (kind === undefined || paper.data === '') return null;
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(paper.data.replace(/\s+/g, '')), (letter) => letter.charCodeAt(0));
  } catch {
    return null;
  }
  if (!kind.begins.every((byte, at) => bytes[at] === byte)) return null;
  const said = (paper.name !== '' ? paper.name : paper.id).split(/[\\/]/).at(-1)!;
  const stem = said
    .replace(/\.[^.]*$/, '')
    .replace(/[^\p{L}\p{N} _-]+/gu, '_')
    .replace(/^[\s_-]+|[\s_-]+$/g, '')
    .slice(0, 80);
  return { name: `${stem === '' ? 'file' : stem}.${kind.end}`, bytes };
}

export function save({ name, bytes }: PaperFile): void {
  // As plain bytes, so that no browser opens it on the way.
  const address = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 10_000);
}
