/**
 * CUTS THE FONTS AN ARCHIVE PDF CARRIES, AND WRITES THEM AS SOURCE.
 *
 *   node scripts/cut-font.mjs <LiberationSans-Regular.ttf> <LiberationSans-Bold.ttf> <sRGB profile.icc>
 *
 * An archive PDF (PDF/A) has to hold every font it draws in. Liberation Sans
 * has Helvetica's widths, letter for letter, so a page laid out for the one is
 * drawn in the other without a line moving. Two weights, each cut twice: the
 * plain letters, and the Central European ones only some documents need. This
 * keeps only the letters
 * `src/pdf/helvetica.ts` can draw, drops the hinting (paper and today's
 * screens have no use for it), gives the result a name of its own — the
 * licence, the SIL Open Font License 1.1, keeps "Liberation" for the
 * original — and writes it all, deflated, to `src/pdf/archive-assets.ts`.
 *
 * Run by hand when the letters change; the files it reads are not in this
 * repository. The same input gives the same output.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

import { CENTRAL_EUROPEAN_DIFFERENCES, centralEuropeanByte, winAnsiByte } from '../src/pdf/helvetica.ts';

const [regular, bold, icc] = process.argv.slice(2);
if (icc === undefined) {
  console.error('node scripts/cut-font.mjs <regular.ttf> <bold.ttf> <profile.icc>');
  process.exit(1);
}

/** Every character the writer draws, by the byte it is drawn as in each face. */
const PLAIN = new Map();
const CENTRAL = new Map();
for (let code = 0x20; code <= 0x2122; code += 1) {
  const character = String.fromCodePoint(code);
  const byte = winAnsiByte(character);
  // The first character that maps to a byte is the byte's own: the look-alikes come after it.
  if (byte !== null && !PLAIN.has(byte)) PLAIN.set(byte, code);
  const central = centralEuropeanByte(character);
  if (central !== null) CENTRAL.set(central, code);
}
if (CENTRAL.size !== CENTRAL_EUROPEAN_DIFFERENCES.length) throw new Error('a Central European letter is missing');

const u16 = (value) => Buffer.from([(value >> 8) & 0xff, value & 0xff]);
const u32 = (value) => { const out = Buffer.alloc(4); out.writeUInt32BE(value >>> 0); return out; };
const padded = (data) => Buffer.concat([data, Buffer.alloc((4 - (data.length % 4)) % 4)]);
const sum = (data) => { let total = 0; const all = padded(data); for (let at = 0; at < all.length; at += 4) total = (total + all.readUInt32BE(at)) >>> 0; return total; };

/** `face` is the letters to keep, by the byte each is drawn as; `suffix` tells the two cuts of one weight apart by name. */
function cut(file, weight, face, suffix) {
  const font = readFileSync(file);
  const tables = new Map();
  for (let at = 0; at < font.readUInt16BE(4); at += 1) {
    const entry = 12 + at * 16;
    tables.set(font.toString('latin1', entry, entry + 4), font.subarray(font.readUInt32BE(entry + 8), font.readUInt32BE(entry + 8) + font.readUInt32BE(entry + 12)));
  }
  const head = Buffer.from(tables.get('head'));
  const hhea = Buffer.from(tables.get('hhea'));
  const maxp = Buffer.from(tables.get('maxp'));
  const hmtx = tables.get('hmtx');
  const loca = tables.get('loca');
  const glyf = tables.get('glyf');
  const long = head.readInt16BE(50) === 1;
  const offset = (glyph) => (long ? loca.readUInt32BE(glyph * 4) : loca.readUInt16BE(glyph * 2) * 2);
  const outline = (glyph) => glyf.subarray(offset(glyph), offset(glyph + 1));
  const longMetrics = hhea.readUInt16BE(34);
  const advance = (glyph) => hmtx.readUInt16BE(Math.min(glyph, longMetrics - 1) * 4);
  const bearing = (glyph) => (glyph < longMetrics ? hmtx.readInt16BE(glyph * 4 + 2) : hmtx.readInt16BE(longMetrics * 4 + (glyph - longMetrics) * 2));

  // The Unicode map (Windows, format 4).
  const cmap = tables.get('cmap');
  let map = null;
  for (let at = 0; at < cmap.readUInt16BE(2); at += 1) {
    const entry = 4 + at * 8;
    const table = cmap.subarray(cmap.readUInt32BE(entry + 4));
    if (cmap.readUInt16BE(entry) === 3 && cmap.readUInt16BE(entry + 2) === 1 && table.readUInt16BE(0) === 4) map = table;
  }
  const segments = map.readUInt16BE(6) / 2;
  const glyphOf = (code) => {
    for (let at = 0; at < segments; at += 1) {
      if (code > map.readUInt16BE(14 + at * 2)) continue;
      const start = map.readUInt16BE(16 + segments * 2 + at * 2);
      if (code < start) return 0;
      const delta = map.readUInt16BE(16 + segments * 4 + at * 2);
      const range = 16 + segments * 6 + at * 2;
      const jump = map.readUInt16BE(range);
      if (jump === 0) return (code + delta) & 0xffff;
      const glyph = map.readUInt16BE(range + jump + (code - start) * 2);
      return glyph === 0 ? 0 : (glyph + delta) & 0xffff;
    }
    return 0;
  };

  // The letters kept, in the order of their code, then the parts composed letters are made of.
  const codes = [...new Set(face.values())].sort((a, b) => a - b);
  const kept = [0];
  const place = new Map([[0, 0]]);
  const keep = (glyph) => { if (!place.has(glyph)) { place.set(glyph, kept.length); kept.push(glyph); } };
  for (const code of codes) {
    if (glyphOf(code) === 0) throw new Error(`${file} has no U+${code.toString(16)}`);
    keep(glyphOf(code));
  }
  const parts = (data) => {
    const found = [];
    if (data.length === 0 || data.readInt16BE(0) >= 0) return found;
    for (let at = 10, more = true; more; ) {
      const flags = data.readUInt16BE(at);
      found.push({ at, flags, glyph: data.readUInt16BE(at + 2) });
      at += 4 + (flags & 0x1 ? 4 : 2) + (flags & 0x8 ? 2 : flags & 0x40 ? 4 : flags & 0x80 ? 8 : 0);
      more = (flags & 0x20) !== 0;
      if (!more) found.end = at;
    }
    return found;
  };
  for (let at = 0; at < kept.length; at += 1) for (const part of parts(outline(kept[at]))) keep(part.glyph);

  // Each outline without its hinting; a composed one names its parts by their new places.
  const bare = (glyph) => {
    const data = Buffer.from(outline(glyph));
    if (data.length === 0) return data;
    const contours = data.readInt16BE(0);
    if (contours >= 0) {
      const at = 10 + contours * 2;
      return Buffer.concat([data.subarray(0, at), u16(0), data.subarray(at + 2 + data.readUInt16BE(at))]);
    }
    const found = parts(data);
    for (const part of found) {
      data.writeUInt16BE(part.flags & ~0x100, part.at);
      data.writeUInt16BE(place.get(part.glyph), part.at + 2);
    }
    return data.subarray(0, found.end);
  };
  const outlines = kept.map((glyph) => padded(bare(glyph)));
  let run = 0;
  const places = [0, ...outlines.map((data) => (run += data.length))];

  // One segment for each run of codes whose glyphs run along with them.
  const runs = [];
  for (const code of codes) {
    const glyph = place.get(glyphOf(code));
    const last = runs.at(-1);
    if (last !== undefined && code === last.end + 1 && glyph === last.glyph + (code - last.start)) last.end = code;
    else runs.push({ start: code, end: code, glyph });
  }
  runs.push({ start: 0xffff, end: 0xffff, glyph: 0 });
  const power = 2 ** Math.floor(Math.log2(runs.length));
  const format4 = Buffer.concat([
    u16(4), u16(16 + runs.length * 8), u16(0), u16(runs.length * 2), u16(power * 2), u16(Math.log2(power)), u16(runs.length * 2 - power * 2),
    ...runs.map((one) => u16(one.end)), u16(0), ...runs.map((one) => u16(one.start)), ...runs.map((one) => u16((one.glyph - one.start) & 0xffff)), ...runs.map(() => u16(0)),
  ]);

  const family = `Adminium Document Sans${suffix}`;
  const style = weight === 'bold' ? 'Bold' : 'Regular';
  const names = [
    [0, 'Digitized data copyright (c) 2010 Google Corporation with Reserved Font Arimo, Tinos and Cousine. Copyright (c) 2012 Red Hat, Inc. with Reserved Font Name Liberation. This is a modified version: cut to fewer letters, without hinting, and renamed.'],
    [1, family], [2, style], [3, `${family} ${style} 1`], [4, `${family} ${style}`], [5, 'Version 1'], [6, `${family.replace(/ /g, '')}-${style}`],
    [13, 'This Font Software is licensed under the SIL Open Font License, Version 1.1.'], [14, 'http://scripts.sil.org/OFL'],
  ];
  const texts = names.map(([, text]) => Buffer.from(text, 'utf16le').swap16());
  let textAt = 0;
  const name = Buffer.concat([
    u16(0), u16(names.length), u16(6 + names.length * 12),
    ...names.flatMap(([id], at) => { const entry = [u16(3), u16(1), u16(0x409), u16(id), u16(texts[at].length), u16(textAt)]; textAt += texts[at].length; return entry; }),
    ...texts,
  ]);

  head.writeUInt32BE(0, 8);
  head.writeInt16BE(1, 50);
  hhea.writeUInt16BE(kept.length, 34);
  maxp.writeUInt16BE(kept.length, 4);
  // No hinting: nothing of what its programs would need.
  for (const at of [14, 16, 18, 20, 22, 24, 26]) maxp.writeUInt16BE(at === 14 ? 1 : 0, at);
  const post = Buffer.alloc(32);
  tables.get('post').copy(post, 0, 0, 32);
  post.writeUInt32BE(0x00030000, 0);

  const out = [
    ['OS/2', tables.get('OS/2')], ['cmap', Buffer.concat([u16(0), u16(1), u16(3), u16(1), u32(12), format4])], ['glyf', Buffer.concat(outlines)], ['head', head], ['hhea', hhea],
    ['hmtx', Buffer.concat(kept.flatMap((glyph) => [u16(advance(glyph)), u16(bearing(glyph) & 0xffff)]))], ['loca', Buffer.concat(places.map(u32))], ['maxp', maxp], ['name', name], ['post', post],
  ];
  const wide = 2 ** Math.floor(Math.log2(out.length));
  const assemble = () => {
    let at = 12 + out.length * 16;
    const directory = [u32(0x00010000), u16(out.length), u16(wide * 16), u16(Math.log2(wide)), u16(out.length * 16 - wide * 16)];
    for (const [tag, data] of out) {
      directory.push(Buffer.from(tag, 'latin1'), u32(sum(data)), u32(at), u32(data.length));
      at += padded(data).length;
    }
    return Buffer.concat([...directory, ...out.map(([, data]) => padded(data))]);
  };
  head.writeUInt32BE((0xb1b0afba - sum(assemble())) >>> 0, 8);
  // The directory's sum for `head` is taken with its own field at zero, as the format asks.
  const unsettled = Buffer.from(head);
  unsettled.writeUInt32BE(0, 8);
  const done = assemble();
  done.writeUInt32BE(sum(unsettled), 12 + out.findIndex(([tag]) => tag === 'head') * 16 + 4);

  const em = head.readUInt16BE(18);
  const units = (value) => Math.round((value * 1000) / em);
  const os2 = tables.get('OS/2');
  const widths = Array.from({ length: 0xff - 0x20 + 1 }, (_, at) => { const code = face.get(at + 0x20); return code === undefined ? 0 : units(advance(glyphOf(code))); });
  const tag = [...createHash('sha256').update(done).digest().subarray(0, 6)].map((byte) => String.fromCharCode(65 + (byte % 26))).join('');
  return {
    name: `${tag}+${family.replace(/ /g, '')}-${style}`, file: done,
    bbox: [36, 38, 40, 42].map((at) => units(head.readInt16BE(at))),
    ascent: units(hhea.readInt16BE(4)), descent: units(hhea.readInt16BE(6)), capHeight: units(os2.readInt16BE(88)), stem: weight === 'bold' ? 140 : 80,
    widths,
  };
}

const packed = (data) => deflateSync(data, { level: 9 }).toString('base64').replace(/(.{160})(?=.)/g, "$1' +\n    '");
const written = (font) => `{
  name: '${font.name}',
  length: ${font.file.length},
  bbox: [${font.bbox.join(', ')}],
  ascent: ${font.ascent},
  descent: ${font.descent},
  capHeight: ${font.capHeight},
  stem: ${font.stem},
  widths: [${font.widths.join(', ')}],
  data:
    '${packed(font.file)}',
}`;
const fonts = {
  regular: cut(regular, 'regular', PLAIN, ''),
  bold: cut(bold, 'bold', PLAIN, ''),
  'regular-central': cut(regular, 'regular', CENTRAL, ' CE'),
  'bold-central': cut(bold, 'bold', CENTRAL, ' CE'),
};
const profile = readFileSync(icc);
writeFileSync(
  new URL('../src/pdf/archive-assets.ts', import.meta.url),
  `/**
 * WRITTEN BY \`scripts/cut-font.mjs\`; change nothing here by hand.
 *
 * The fonts and the colour profile an archive PDF carries, deflated and in
 * base64. Only the server half imports this file.
 *
 * The fonts are Adminium Document Sans, a modified version of Liberation Sans
 * 2.1.5: cut to the letters this add-on draws, without hinting, and renamed.
 * Digitized data copyright (c) 2010 Google Corporation with Reserved Font
 * Arimo, Tinos and Cousine. Copyright (c) 2012 Red Hat, Inc. with Reserved
 * Font Name Liberation. Licensed under the SIL Open Font License, Version
 * 1.1; the whole licence is in \`LICENSE-FONTS.txt\` beside this package’s own.
 *
 * The colour profile is sRGB-v2-micro from Compact-ICC-Profiles, given to the
 * public domain (CC0 1.0).
 */
export const REGULAR = ${written(fonts.regular)} as const;

export const BOLD = ${written(fonts.bold)} as const;

/** The Central European letters alone, for a document that uses one. */
export const REGULAR_CENTRAL = ${written(fonts['regular-central'])} as const;

export const BOLD_CENTRAL = ${written(fonts['bold-central'])} as const;

export const SRGB = {
  length: ${profile.length},
  data:
    '${packed(profile)}',
} as const;
`,
);
for (const [weight, font] of Object.entries(fonts)) {
  if (process.env.CUT_FONT_KEEP) writeFileSync(`${process.env.CUT_FONT_KEEP}/${weight}.ttf`, font.file);
  console.log(`${font.name}: ${font.file.length} bytes, ${deflateSync(font.file, { level: 9 }).length} deflated`);
}
