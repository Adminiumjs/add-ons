import { describe, expect, it } from 'vitest';

import { answerWithin } from '../testing/within.ts';
import { Refused, type Refusal } from './refused.ts';
import { readXml, xmlText } from './xml.ts';

const refusal = (act: () => unknown): Refusal | 'read' => {
  try {
    act();
    return 'read';
  } catch (error) {
    if (error instanceof Refused) return error.why;
    throw error;
  }
};

describe('what an XML file may hold', () => {
  it('reads names by their addresses, text in pieces, and the five entities', () => {
    const root = readXml(`<?xml version="1.0"?><!-- a --><a:x xmlns:a="urn:one" xmlns="urn:two" k='1 &gt; 0'>
      <y>1<!-- in between -->2<![CDATA[<3>]]>&amp;&#52;&#x35;</y><z xmlns="urn:three"><y/></z><y xmlns=""/></a:x>\n`);
    expect([root.space, root.name, root.attributes.get('k')]).toEqual(['urn:one', 'x', '1 > 0']);
    expect(root.inside.map((one) => [one.space, one.name, one.text])).toEqual([['urn:two', 'y', '12<3>&45'], ['urn:three', 'z', ''], ['', 'y', '']]);
    expect(root.inside[1]!.inside[0]!.space).toBe('urn:three');
  });

  it.each([
    ['a document type', '<!DOCTYPE a><a/>', 'doctype'],
    ['one that names a file', '<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>', 'doctype'],
    ['one that unfolds', '<!DOCTYPE a [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;">]><a>&b;</a>', 'doctype'],
    ['one in small letters', '<!doctype a><a/>', 'doctype'],
    ['an entity of its own', '<a>&x;</a>', 'broken'],
    ['a word every object knows', '<a>&constructor;</a>', 'broken'],
    ['a bare sign', '<a>1 & 2</a>', 'broken'],
    ['a character that is none', '<a>&#0;</a>', 'broken'],
    ['a number beyond all characters', '<a>&#x110000;</a>', 'broken'],
    ['half a pair', '<a>&#xD800;</a>', 'broken'],
    ['tags that cross', '<a><b></a></b>', 'broken'],
    ['no end', '<a><b></b>', 'broken'],
    ['cut in a tag', '<a><b k="', 'broken'],
    ['two roots', '<a/><b/>', 'broken'],
    ['text beside the root', '<a/>x', 'broken'],
    ['an attribute given twice', '<a k="1" k="2"/>', 'broken'],
    ['a sign in an attribute', '<a k="<"/>', 'broken'],
    ['attributes without a gap', '<a k="1"l="2"/>', 'broken'],
    ['a prefix nobody explained', '<a><x:b/></a>', 'broken'],
    ['a comment without an end', '<a/><!-- ', 'broken'],
    ['nothing', '', 'broken'],
    ['41 levels', '<a>'.repeat(41) + '</a>'.repeat(41), 'heavy'],
    ['too many attributes', `<a ${Array.from({ length: 41 }, (_, at) => `k${String(at)}="1"`).join(' ')}/>`, 'heavy'],
    ['too many remarks', `<a>${'<!---->'.repeat(100_001)}</a>`, 'heavy'],
    ['too many characters given by name', `<a>${'&amp;'.repeat(1_000_001)}</a>`, 'heavy'],
    ['too many elements', `<a>${'<b/>'.repeat(300_000)}</a>`, 'heavy'],
  ] as const)('refuses %s', (_, text, why) => {
    expect(refusal(() => readXml(text))).toBe(why);
  });

  it('is through with thirty megabytes of any kind soon', async () => {
    for (const text of [`<a>${'&amp;'.repeat(6_000_000)}</a>`, `<a>${'&'.repeat(30_000_000)}</a>`, `<a>${'<!---->'.repeat(4_000_000)}</a>`, `<${'a'.repeat(30_000_000)}`, `<a ${' '.repeat(30_000_000)}`, '<'.repeat(30_000_000), `<a>${']]'.repeat(15_000_000)}</a>`]) {
      expect(await answerWithin(new TextEncoder().encode(text))).toHaveProperty('why');
    }
  }, 60_000);
});

describe('the letters of a file', () => {
  const utf16 = (text: string, little: boolean, mark: boolean): Uint8Array =>
    Uint8Array.from([...(mark ? [0xfeff] : []), ...[...text].map((letter) => letter.charCodeAt(0))].flatMap((code) => (little ? [code & 255, code >> 8] : [code >> 8, code & 255])));

  it('are read in the encoding it names or shows', () => {
    const text = '<?xml version="1.0"?><a>Größe €</a>';
    expect(xmlText(new TextEncoder().encode(text))).toBe(text);
    expect(xmlText(new TextEncoder().encode(`\ufeff${text}`))).toBe(text);
    for (const little of [true, false]) for (const mark of [true, false]) expect(xmlText(utf16(text, little, mark))).toBe(text);
    const old = '<?xml version="1.0" encoding="ISO-8859-1"?><a>Gr\u00f6\u00dfe</a>';
    expect(xmlText(Uint8Array.from(old, (letter) => letter.charCodeAt(0)))).toBe(old);
  });

  it.each([
    ['bytes that are no UTF-8', Uint8Array.from([0x3c, 0x61, 0x3e, 0xc3, 0x28])],
    ['an encoding nobody writes invoices in', new TextEncoder().encode('<?xml version="1.0" encoding="utf-7"?><a/>')],
    ['a file that says UTF-16 and is not', new TextEncoder().encode('<?xml version="1.0" encoding="UTF-16"?><a/>')],
  ])('are refused: %s', (_, bytes) => {
    expect(refusal(() => xmlText(bytes))).toBe('letters');
  });
});
