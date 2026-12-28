/** The archive form of a PDF, as far as it can be read without the official checker (`scripts/check-einvoices.sh`). */
import { inflateSync } from 'node:zlib';

import { describe, expect, it } from 'vitest';

import { BOLD, BOLD_CENTRAL, REGULAR, REGULAR_CENTRAL, SRGB } from './archive-assets.ts';
import { sealFor } from './archive.ts';
import { ascii, writePdf, type Page } from './writer.ts';

/** One page, drawn in the Central European face too when asked. */
const page = (central = false): Page[] => [{ widthPt: 100, heightPt: 100, stream: ascii(central ? 'BT /F3 10 Tf (a) Tj ET' : '') }];
const seal = (title = 'Rechnung <1> & "Söhne"') => sealFor({ xml: new TextEncoder().encode('<a/>'), title, author: 'Studio', at: '2027-01-12T09:15:00.500Z' });
const text = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);

describe('a plain PDF', () => {
  it('has nothing of an archive file', () => {
    const plain = text(writePdf(page()));
    for (const word of ['Metadata', 'OutputIntent', 'FontFile2', 'EmbeddedFile', '/ID']) expect(plain).not.toContain(word);
  });
});

describe('an archive PDF', () => {
  const file = text(writePdf(page(), seal()));

  it('carries its fonts, its colours, its description and the invoice', () => {
    expect(file.startsWith('%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n')).toBe(true);
    expect(file).toMatch(/\/Type\/Catalog.*\/Metadata \d+ 0 R\/OutputIntents\[\d+ 0 R\]\/Names<<\/EmbeddedFiles<<\/Names\[\(factur-x\.xml\)\d+ 0 R\]>>>>\/AF\[\d+ 0 R\]/);
    expect(file).toContain('/AFRelationship/Alternative');
    expect(file).toContain('/ModDate(D:20270112091500Z)');
    expect(file).toMatch(/\/ID\[<[0-9a-f]{32}><[0-9a-f]{32}>\]/);
    expect(file).not.toContain('/BaseFont/Helvetica');
  });

  it('points at every object where it stands', () => {
    const start = Number(/startxref\n(\d+)/.exec(file)![1]);
    const entries = [...file.slice(start).matchAll(/^(\d{10}) 00000 n/gm)].map((match) => Number(match[1]));
    entries.forEach((at, index) => {
      expect(file.slice(at, at + 12)).toMatch(new RegExp(`^${String(index + 1)} 0 obj`));
    });
    expect(entries.length).toBeGreaterThan(10);
  });

  it('describes itself in words a reader compares letter by letter, and escapes what a business is called', () => {
    const packet = new TextDecoder().decode(seal().description);
    for (const part of ['<pdfaid:part>3</pdfaid:part>', '<pdfaid:conformance>B</pdfaid:conformance>', '<fx:ConformanceLevel>EN 16931</fx:ConformanceLevel>', '<fx:DocumentFileName>factur-x.xml</fx:DocumentFileName>', '2027-01-12T09:15:00Z']) expect(packet).toContain(part);
    expect(packet).toContain('Rechnung &lt;1&gt; &amp; &quot;Söhne&quot;');
    expect(balanced(packet)).toBe(true);
  });

  it('brings the Central European letters only where a page draws one', () => {
    expect(file).not.toContain('AdminiumDocumentSansCE');
    expect(text(writePdf(page(true), seal()))).toContain('AdminiumDocumentSansCE-Regular');
  });

  it('has an identity of its own for each invoice', () => {
    const other = sealFor({ xml: new TextEncoder().encode('<b/>'), title: '', author: '', at: '2027-01-12T09:15:00Z' });
    expect(other.id).not.toBe(seal().id);
  });
});

describe('the assets', () => {
  it.each(Object.entries({ REGULAR, BOLD, REGULAR_CENTRAL, BOLD_CENTRAL, SRGB }))('%s unpacks to the length it states', (_, asset) => {
    expect(inflateSync(Buffer.from(asset.data, 'base64')).length).toBe(asset.length);
  });
  it('does not carry the reserved name of the font it was cut from', () => {
    for (const font of [REGULAR, BOLD, REGULAR_CENTRAL, BOLD_CENTRAL]) {
      expect(font.name).toMatch(/^[A-Z]{6}\+AdminiumDocumentSans/);
      expect(font.widths).toHaveLength(224);
    }
  });
});

/** Every tag opened is closed, in order: enough to catch a packet put together wrongly. */
function balanced(xml: string): boolean {
  const open: string[] = [];
  for (const [, close, name, self] of xml.matchAll(/<(\/?)([a-zA-Z][\w:]*)[^>]*?(\/?)>/g)) {
    if (self === '/') continue;
    if (close === '') open.push(name!);
    else if (open.pop() !== name) return false;
  }
  return open.length === 0;
}
