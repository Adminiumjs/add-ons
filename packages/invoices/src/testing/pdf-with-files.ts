/**
 * Small PDFs with files attached, written the ways other programs write them,
 * and wrong in the ways a stranger could. No page in them is worth looking at.
 */
import { deflate } from '../pdf/zlib.ts';

export interface PdfWish {
  readonly files?: readonly { readonly name: string; readonly text: string | Uint8Array }[];
  /** The table as text (`table`), or packed (`stream`), with the catalogue and the lists packed too (`bundle`). */
  readonly table?: 'table' | 'stream' | 'bundle';
  readonly packed?: boolean;
  /** Listed under the names (`names`), as the document's own (`af`), or both. */
  readonly listed?: 'names' | 'af' | 'both';
  /** Words added to the trailer. */
  readonly trailer?: string;
  readonly head?: string;
}

const latin = (text: string): Uint8Array => Uint8Array.from(text, (letter) => letter.charCodeAt(0) & 255);
export const joined = (...parts: readonly (string | Uint8Array)[]): Uint8Array => {
  const all = parts.map((part) => (typeof part === 'string' ? latin(part) : part));
  const out = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) {
    out.set(part, at);
    at += part.length;
  }
  return out;
};

/** Each row as its difference from the one above, as the packed tables of most programs are written. */
function predicted(rows: Uint8Array, width: number): Uint8Array {
  const count = rows.length / width;
  const out = new Uint8Array(count * (width + 1));
  for (let line = 0; line < count; line += 1) {
    out[line * (width + 1)] = 2;
    for (let i = 0; i < width; i += 1) out[line * (width + 1) + 1 + i] = (rows[line * width + i]! - (line === 0 ? 0 : rows[(line - 1) * width + i]!)) & 255;
  }
  return out;
}

export function pdfWith(wish: PdfWish = {}): Uint8Array {
  const { files = [], table = 'table', packed = true, listed = 'both', trailer = '', head = '%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n' } = wish;
  const small = new Map<number, string>();
  const streams = new Map<number, Uint8Array>();
  const specs = files.map((_, at) => 10 + at * 2);
  small.set(1, `<</Type/Catalog/Pages 2 0 R${listed === 'af' ? '' : '/Names 4 0 R'}${listed === 'names' ? '' : `/AF[${specs.map((spec) => `${String(spec)} 0 R`).join(' ')}]`}>>`);
  small.set(2, '<</Type/Pages/Kids[3 0 R]/Count 1>>');
  small.set(3, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>');
  small.set(4, '<</EmbeddedFiles 5 0 R>>');
  small.set(5, '<</Kids[6 0 R]>>');
  small.set(6, `<</Names[${files.map((file, at) => `(${file.name}) ${String(specs[at])} 0 R`).join(' ')}]>>`);
  files.forEach((file, at) => {
    const spec = specs[at]!;
    small.set(spec, `<</Type/Filespec/F(${file.name})/UF(${file.name})/AFRelationship/Alternative/EF<</F ${String(spec + 1)} 0 R/UF ${String(spec + 1)} 0 R>>>>`);
    const bytes = typeof file.text === 'string' ? new TextEncoder().encode(file.text) : file.text;
    const inside = packed ? deflate(bytes) : bytes;
    streams.set(spec + 1, joined(`<</Type/EmbeddedFile/Subtype/text#2Fxml${packed ? '/Filter/FlateDecode' : ''}/Length ${String(inside.length)}>>\nstream\n`, inside, '\nendstream'));
  });

  const places = new Map<number, readonly [number, number, number]>();
  let out = latin(head);
  const put = (number: number, body: Uint8Array): void => {
    places.set(number, [1, out.length, 0]);
    out = joined(out, `${String(number)} 0 obj\n`, body, '\nendobj\n');
  };
  if (table === 'bundle') {
    const numbers = [...small.keys()];
    let at = 0;
    const first: string[] = [];
    for (const number of numbers) {
      first.push(`${String(number)} ${String(at)}`);
      at += small.get(number)!.length + 1;
    }
    const top = `${first.join(' ')} `;
    const inside = deflate(latin(top + numbers.map((number) => small.get(number)!).join(' ')));
    put(90, joined(`<</Type/ObjStm/N ${String(numbers.length)}/First ${String(top.length)}/Filter/FlateDecode/Length ${String(inside.length)}>>stream\r\n`, inside, '\r\nendstream'));
    numbers.forEach((number, nth) => places.set(number, [2, 90, nth]));
  } else for (const [number, text] of small) put(number, latin(text));
  for (const [number, body] of streams) put(number, body);

  const start = out.length;
  const size = Math.max(...places.keys()) + 2;
  if (table === 'table') {
    let text = `xref\n0 ${String(size)}\n`;
    for (let number = 0; number < size; number += 1) {
      const place = places.get(number);
      text += place === undefined ? '0000000000 65535 f \n' : `${String(place[1]).padStart(10, '0')} 00000 n \n`;
    }
    return joined(out, text, `trailer\n<</Size ${String(size)}/Root 1 0 R${trailer}>>\nstartxref\n${String(start)}\n%%EOF\n`);
  }
  places.set(size - 1, [1, start, 0]);
  const rows = new Uint8Array(size * 6);
  for (let number = 0; number < size; number += 1) {
    const [type, a, b] = places.get(number) ?? [0, 0, 0];
    rows.set([type, a >> 16, (a >> 8) & 255, a & 255, b >> 8, b & 255], number * 6);
  }
  const inside = deflate(predicted(rows, 6));
  return joined(out, `${String(size - 1)} 0 obj\n<</Type/XRef/Size ${String(size)}/W[1 3 2]/Root 1 0 R${trailer}/Filter/FlateDecode/DecodeParms<</Predictor 12/Columns 6>>/Length ${String(inside.length)}>>\nstream\n`, inside, `\nendstream\nendobj\nstartxref\n${String(start)}\n%%EOF\n`);
}
