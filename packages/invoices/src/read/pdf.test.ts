import { describe, expect, it } from 'vitest';

import { deflate, unpack } from '../pdf/zlib.ts';
import { joined, pdfWith } from '../testing/pdf-with-files.ts';
import { filesInPdf } from './pdf.ts';
import { Budget, Refused, type Refusal } from './refused.ts';

const read = (bytes: Uint8Array) => {
  const { files, repaired } = filesInPdf(bytes, new Budget(60_000_000));
  return { files: files.map(({ name, data }) => [name, data === null ? null : new TextDecoder().decode(data)]), repaired };
};
const refusal = (bytes: Uint8Array): Refusal | 'read' => {
  try {
    read(bytes);
    return 'read';
  } catch (error) {
    if (error instanceof Refused) return error.why;
    throw error;
  }
};
const FILES = [{ name: 'factur-x.xml', text: '<a>ä</a>' }, { name: 'stunden.csv', text: 'a;b' }];
const HELD = [['factur-x.xml', '<a>ä</a>'], ['stunden.csv', 'a;b']];
const text = (bytes: Uint8Array): string => String.fromCharCode(...bytes);

describe('files attached to a PDF', () => {
  for (const table of ['table', 'stream', 'bundle'] as const) {
    for (const listed of ['names', 'af', 'both'] as const) {
      it(`are found: ${table}, ${listed}, packed or not`, () => {
        for (const packed of [true, false]) expect(read(pdfWith({ files: FILES, table, listed, packed }))).toEqual({ files: HELD, repaired: false });
      });
    }
  }

  it('are found behind letters put before the PDF, and none where there are none', () => {
    expect(read(joined('HTTP/1.1 200\r\n\r\n', pdfWith({ files: FILES })))).toEqual({ files: HELD, repaired: false });
    expect(read(pdfWith())).toEqual({ files: [], repaired: false });
  });

  it('a later version of the file counts, not the one it replaced', () => {
    const first = pdfWith({ files: [{ name: 'factur-x.xml', text: '<old/>' }], packed: false });
    const at = first.length;
    const next = `11 0 obj\n<</Length 6>>stream\n<new/>\nendstream\nendobj\n`;
    const old = /startxref\n(\d+)/.exec(text(first))![1]!;
    const both = joined(first, next, `xref\n11 1\n${String(at).padStart(10, '0')} 00000 n \ntrailer\n<</Root 1 0 R/Prev ${old}>>\nstartxref\n${String(at + next.length)}\n%%EOF`);
    expect(read(both)).toEqual({ files: [['factur-x.xml', '<new/>']], repaired: false });
  });

  it('an invoice written into another file\'s bytes is not taken for one of the PDF\'s', () => {
    const trap = '\n11 0 obj\n<</Length 7>>stream\n<trap/>\nendstream\nendobj\n';
    const good = pdfWith({ files: [{ name: 'factur-x.xml', text: '<right/>' }, { name: 'z.bin', text: trap }], packed: false });
    expect(read(good).files[0]).toEqual(['factur-x.xml', '<right/>']);
    // Read through from front to back too: what lies inside a stream stays there.
    const torn = joined(text(good).replace(/startxref\n\d+/, 'startxref\n7'));
    expect(read(torn)).toEqual({ files: [['factur-x.xml', '<right/>'], ['z.bin', trap]], repaired: true });
  });

  it('a broken table is made anew, and that is said', () => {
    for (const table of ['table', 'stream', 'bundle'] as const) {
      const good = pdfWith({ files: FILES, table });
      const cut = good.subarray(0, text(good).lastIndexOf('startxref'));
      expect(read(cut), table).toEqual({ files: HELD, repaired: true });
      expect(read(joined(text(good).replace(/startxref\n\d+/, 'startxref\n999999999'))), table).toEqual({ files: HELD, repaired: true });
      // Every place in the table wrong by one byte.
      expect(read(joined('%PDF-1.7 \n', good.subarray(9))), table).toMatchObject({ files: HELD });
    }
  });

  it('a wrong length is put right by where the file ends', () => {
    const good = text(pdfWith({ files: FILES, packed: false }));
    for (const length of ['1', '99999999', '-4', '(x)', '77 0 R']) expect(String(read(joined(good.replace('/Length 9>>', `/Length ${length}>>`))).files[0]![1]).trim(), length).toBe(HELD[0]![1]);
  });

  it('reads the other two ways of packing', () => {
    const plain = '<hex/>';
    const hex = [...plain].map((letter) => letter.charCodeAt(0).toString(16)).join('');
    const with85 = text(pdfWith({ files: [{ name: 'factur-x.xml', text: `${hex}>` }], packed: false })).replace('/Subtype', '/Filter[/ASCIIHexDecode]/Subtype');
    expect(read(joined(with85)).files).toEqual([['factur-x.xml', plain]]);
    const other = text(pdfWith({ files: [{ name: 'factur-x.xml', text: '87cURD]i,"Ebo80~>' }], packed: false })).replace('/Subtype', '/Filter/ASCII85Decode/Subtype');
    expect(read(joined(other)).files).toEqual([['factur-x.xml', 'Hello World!']]);
    const strange = text(pdfWith({ files: [{ name: 'factur-x.xml', text: 'x' }], packed: false })).replace('/Subtype', '/Filter/JBIG2Decode/Subtype');
    expect(read(joined(strange)).files).toEqual([['factur-x.xml', null]]);
  });
});

/** Read or refused, and how long that took. A page that waits ten seconds has already been given up on. */
const SOON = 8000;
const timed = (bytes: Uint8Array): readonly [Refusal | 'read', boolean] => {
  const from = performance.now();
  return [refusal(bytes), performance.now() - from < SOON];
};

describe('the two names one attached file has', () => {
  const pdf = (spec: string, ...streams: readonly string[]): Uint8Array =>
    joined(`%PDF-1.7\n1 0 obj\n<</Type/Catalog/AF[<<${spec}>>]>>\nendobj\n`, ...streams.map((stream, at) => `${String(at + 2)} 0 obj\n<</Length ${String(stream.length)}>>stream\n${stream}\nendstream\nendobj\n`), 'trailer<</Root 1 0 R>>');

  it('lead to one file where both mean the same, by its place or by what is in it', () => {
    expect(read(pdf('/F(a.xml)/UF(a.xml)/EF<</F 2 0 R/UF 2 0 R>>', '<a/>')).files).toEqual([['a.xml', '<a/>']]);
    expect(read(pdf('/F(a.xml)/UF(a.xml)/EF<</F 2 0 R/UF 3 0 R>>', '<a/>', '<a/>')).files).toEqual([['a.xml', '<a/>']]);
  });

  it('and to both where they do not, for another program shows the other', () => {
    expect(read(pdf('/F(a.xml)/UF(a.xml)/EF<</F 2 0 R/UF 3 0 R>>', '<a/>', '<b/>')).files).toEqual([['a.xml', '<b/>'], ['a.xml', '<a/>']]);
  });

  it('are called by the one that ends as an invoice does', () => {
    expect(read(pdf('/F(factur-x.xml)/UF(Rechnung)/EF<</F 2 0 R>>', '<a/>')).files).toEqual([['factur-x.xml', '<a/>']]);
  });
});

describe('a PDF made to do harm', () => {
  it.each([
    ['the same beginning, seventy thousand times', '1 0 obj\n'.repeat(72_000)],
    ['texts that are never closed', '1 0 obj('.repeat(400_000)],
    ['hex that is never closed', '1 0 obj<'.repeat(400_000)],
    ['lists that are never closed', '1 0 obj['.repeat(400_000)],
    ['streams without end', Array.from({ length: 300_000 }, (_, at) => `${String(at)} 0 obj<<>>stream `).join('')],
    ['one list hung on any number of branches', `1 0 obj<</Type/Catalog/Names<</EmbeddedFiles<</Kids[${'2 0 R '.repeat(1900)}]>>>>>>endobj 2 0 obj<</Names 3 0 R/Kids 4 0 R>>endobj 3 0 obj[${'0 '.repeat(400_000)}]endobj 4 0 obj[${'5 0 R '.repeat(1900)}]endobj trailer<</Root 1 0 R>>`],
  ])('is done with in time: %s', (_, body) => {
    const [, soon] = timed(joined('%PDF-1.7\n', body));
    expect(soon).toBe(true);
  });

  it('is stopped by what it was given to spend, not by the clock', () => {
    const bytes = joined('%PDF-1.7\n', '1 0 obj('.repeat(20_000));
    expect(() => filesInPdf(bytes, new Budget(1_000_000))).toThrow(new Refused('heavy'));
    // Every failure is paid for: three hundred steps each, for twenty thousand of them.
    expect(() => filesInPdf(bytes, new Budget(5_900_000))).toThrow(new Refused('heavy'));
  });

  it.each([
    ['no PDF', joined('hello'), 'kind'],
    ['only its first line', joined('%PDF-1.7\n'), 'broken'],
    ['a locked one', pdfWith({ files: FILES, trailer: '/Encrypt<</Filter/Standard/V 4>>' }), 'locked'],
    ['tables that name each other', joined('%PDF-1.7\nxref\n0 0\ntrailer\n<</Prev 9>>\nstartxref\n9\n%%EOF'), 'broken'],
    ['brackets without end', joined('%PDF-1.7\n1 0 obj\n', '['.repeat(100_000), '\nstartxref\n9\n%%EOF'), 'heavy'],
    ['a catalogue that is itself', joined('%PDF-1.7\n1 0 obj\n1 0 R\nendobj\ntrailer\n<</Root 1 0 R>>\nstartxref\n0\n%%EOF'), 'broken'],
  ] as const)('is refused: %s', (_, bytes, why) => {
    expect(refusal(bytes)).toBe(why);
  });

  it('a small file that unpacks to gigabytes stops at the limit', () => {
    // A hundred megabytes of nothing, packed twice.
    const nothing = deflate(new Uint8Array(100 * 1024 * 1024));
    const from = performance.now();
    expect(refusal(pdfWith({ files: [{ name: 'factur-x.xml', text: nothing }], packed: true }))).toBe('read');
    const bomb = joined(text(pdfWith({ files: [{ name: 'factur-x.xml', text: '@@@' }], packed: false })).split('@@@')[0]!.replace('/Subtype', '/Filter/FlateDecode/Subtype'), nothing, '\nendstream\nendobj\n');
    expect(refusal(bomb)).toBe('heavy');
    expect(performance.now() - from).toBeLessThan(10_000);
  });

  it('a list of files that leads back to itself, or never ends, ends', () => {
    const around = text(pdfWith({ files: FILES })).replace('<</Kids[6 0 R]>>', '<</Kids[5 0 R]>>');
    expect(read(joined(around.replace('/AF[10 0 R 12 0 R]', '/AF[ 1 0 R 5 0 R ]'))).files).toEqual([]);
    const many = pdfWith({ files: Array.from({ length: 60 }, (_, at) => ({ name: `${String(at)}.xml`, text: '' })) });
    expect(refusal(many)).toBe('heavy');
  });

  it('a stream of code tables and nothing else is stopped by its work', () => {
    /*
     * One block after the other, each with a table of 2^15 places for its
     * letters and not one letter: the bits are written by hand.
     */
    const bits: number[] = [];
    const put = (value: number, count: number): void => {
      for (let i = 0; i < count; i += 1) bits.push((value >> i) & 1);
    };
    // Two lengths are used, a bit each: 18 (many letters without a code) and 15 (the end of a block, and one distance).
    const block = (): void => {
      put(0, 1);
      put(2, 2);
      put(0, 10);
      put(15, 4);
      for (const symbol of [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]) put(symbol === 18 || symbol === 15 ? 1 : 0, 3);
      for (const letters of [138, 118]) {
        put(1, 1);
        put(letters - 11, 7);
      }
      put(0, 2);
      // The end of the block: fifteen noughts.
      put(0, 15);
    };
    for (let at = 0; at < 60_000; at += 1) block();
    while (bits.length % 8 !== 0) bits.push(0);
    const packed = new Uint8Array(2 + bits.length / 8);
    packed.set([0x78, 0x01]);
    for (let at = 0; at < bits.length; at += 1) packed[2 + (at >> 3)]! |= bits[at]! << (at & 7);
    const whole = text(pdfWith({ files: [{ name: 'factur-x.xml', text: '@@@' }], packed: false })).split('@@@');
    const bomb = joined(whole[0]!.replace('/Subtype', '/Filter/FlateDecode/Subtype'), packed, '\nendstream\nendobj\n');
    // Ten blocks are read as they should be: each makes its two tables and says nothing.
    expect(unpack(packed, 1000, 10 * 70_000)).toMatchObject({ data: null, length: 0, stopped: true });
    const from = performance.now();
    expect(refusal(bomb)).toBe('heavy');
    expect(performance.now() - from).toBeLessThan(5000);
  });
});
