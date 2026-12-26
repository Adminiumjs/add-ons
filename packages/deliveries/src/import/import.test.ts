/** Lists as strangers write them, as a table: what stands in the file, and what becomes of it. */
import { readFileSync } from 'node:fs';
import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

import translations from '../../translations/index.json' with { type: 'json' };

import { against, counted, daysOf, leftOut, needsLook, rowsOf, shortOf, type Known, type Row } from './check.ts';
import { amountOf, codeTown, countryOf, dayOf, decimalOf, doorOf, mailOf, orderOf, phoneOf, pointIn, postcodeOf, spanOf, thingsOf, tidy, windowOf } from './clean.ts';
import { alsoCalled, assigned, headed, kindOf, letterOf, meantBy } from './columns.ts';
import { FileRefused, openList } from './file.ts';
import { lettersOf, onceWritten } from './letters.ts';
import { linesOf } from './table.ts';
import { bring, lookUp, type Each, type ImportPorts, type Values } from './write.ts';

const TODAY = '2027-03-11';
const utf8 = (text: string): Uint8Array => new TextEncoder().encode(text);
const bytes = (...parts: (string | number[])[]): Uint8Array => new Uint8Array(parts.flatMap((one) => (typeof one === 'string' ? [...one].map((letter) => letter.charCodeAt(0)) : one)));

function read(text: string, more: { kind?: 'orders' | 'addresses'; country?: string; window?: number } = {}): Row[] {
  const { body, mapping } = headed(linesOf(text).lines);
  return rowsOf(body, { kind: more.kind ?? kindOf(mapping), mapping, today: TODAY, windowMinutes: more.window ?? 120, country: more.country ?? 'DE' });
}
/** A row in short, for a table. */
const short = (row: Row): string =>
  [
    row.lines.join('+'),
    row.out === null ? 'in' : `out ${row.out.code}${row.out.line === undefined ? '' : ` ${String(row.out.line)}`}`,
    row.reference,
    row.name,
    `${row.line1}/${row.postcode}/${row.town}`,
    ...(row.day === null ? [] : [`${row.day}${row.from === null ? '' : ` ${row.from}-${row.to ?? ''}`}`]),
    ...(row.things.length === 0 ? [] : [row.things.map((one) => `${one.quantity}${one.unit === '' ? '' : ` ${one.unit}`} ${one.name}`).join(', ')]),
    ...(row.amount === null ? [] : [`${row.amount}${row.currency === null ? '' : ` ${row.currency}`}`]),
    ...row.marks.map((one) => one.code),
  ].join(' | ');

describe('the letters of a file', () => {
  const cases: [string, Uint8Array, string, string][] = [
    ['plain UTF-8', utf8('Mühldorf;Çelik;北京'), 'utf-8', 'Mühldorf;Çelik;北京'],
    ['UTF-8 with its mark in front', bytes([0xef, 0xbb, 0xbf], [...utf8('Größe')]), 'utf-8', 'Größe'],
    ['two bytes a letter, marked', bytes([0xff, 0xfe], [0x55, 0, 0x73, 0, 0xfc, 0]), 'utf-16le', 'Usü'],
    ['two bytes a letter, unmarked', new Uint8Array(new Uint16Array([...'Uslar;Mühle'].map((one) => one.charCodeAt(0))).buffer), 'utf-16le', 'Uslar;Mühle'],
    ['an older German one', bytes('M', [0xfc], 'hlgrabenstieg 1;N', [0xf6], 'rten'), 'windows-1252', 'Mühlgrabenstieg 1;Nörten'],
    ['an older Polish one', bytes('Wroc', [0xb3], 'aw;', [0x8c], 'wi', [0xea], 'tokrzyska;Gda', [0xf1], 'sk;', [0xaf], [0xf3], [0xb3], 'ta'), 'windows-1250', 'Wrocław;Świętokrzyska;Gdańsk;Żółta'],
    ['an older Russian one', bytes([0xcc, 0xee, 0xf1, 0xea, 0xe2, 0xe0], ';', [0xd3, 0xeb, 0xe8, 0xf6, 0xe0]), 'windows-1251', 'Москва;Улица'],
    ['an old command line', bytes('M', [0x81], 'hlgrabenstieg;Sch', [0x94], 'n;Stra', [0xe1], 'e'), 'cp850', 'Mühlgrabenstieg;Schön;Straße'],
    ['an old Mac', bytes('M', [0x9f], 'hle;Sch', [0x9a], 'n;Stra', [0xa7], 'e'), 'macintosh', 'Mühle;Schön;Straße'],
    ['a Turkish one', bytes('A', [0xf0], 'a', [0xe7], ';', [0xde], 'i', [0xfe], 'li;Kad', [0xfd], 'k', [0xf6], 'y'), 'windows-1254', 'Ağaç;Şişli;Kadıköy'],
  ];
  it.each(cases)('%s', (_what, file, as, text) => {
    expect(lettersOf(file)).toMatchObject({ as, text });
  });
  it('takes the letters somebody chose', () => expect(lettersOf(bytes('M', [0xfc], 'hle'), 'windows-1252').text).toBe('Mühle'));
  it.each([
    ['MÃ¼hldorf', 'Mühldorf'],
    ['StraÃŸe', 'Straße'],
    ['CafÃ© â€“ Bar', 'Café – Bar'],
    ['Mühldorf', 'Mühldorf'],
    ['São Paulo', 'São Paulo'],
  ])('%s is %s', (from, to) => expect(onceWritten(from)).toBe(to));
});

describe('lines and cells', () => {
  const cases: [string, string, string, (string | number)[][]][] = [
    ['semicolons', 'a;b\n1;2', ';', [[1, 'a', 'b'], [2, '1', '2']]],
    ['tabs', 'a\tb\r\n1\t2\r\n', '\t', [[1, 'a', 'b'], [2, '1', '2']]],
    ['commas, with one in quotes', 'a,b\n"x, y",2', ',', [[1, 'a', 'b'], [2, 'x, y', '2']]],
    ['commas inside a list of semicolons', 'a;b;c\nx, y;1,5;3\nz, q;2,5;4', ';', [[1, 'a', 'b', 'c'], [2, 'x, y', '1,5', '3'], [3, 'z, q', '2,5', '4']]],
    ['the separator said in the first line', 'sep=;\na;b\n1;2', ';', [[2, 'a', 'b'], [3, '1', '2']]],
    ['empty lines keep their number', 'a;b\n\n;\n1;2\n\n', ';', [[1, 'a', 'b'], [4, '1', '2']]],
    ['a line break and a quote in quotes', 'a;b\n"x\ny";"say ""hi"""\n1;2', ';', [[1, 'a', 'b'], [2, 'x\ny', 'say "hi"'], [3, '1', '2']]],
    ['a quote that never closes', 'a;b\n"x;1\ny;2', ';', [[1, 'a', 'b'], [2, '"x', '1'], [3, 'y', '2']]],
    ['an inch mark', 'a;b\n5" pot;1', ';', [[1, 'a', 'b'], [2, '5" pot', '1']]],
    ['one column', 'Salbeiweg 3 37170 Uslar\nMinzweg 5 37194 Bodenfelde', '', [[1, 'Salbeiweg 3 37170 Uslar'], [2, 'Minzweg 5 37194 Bodenfelde']]],
    ['old Mac line ends', 'a;b\r1;2', ';', [[1, 'a', 'b'], [2, '1', '2']]],
  ];
  it.each(cases)('%s', (_what, text, by, rows) => {
    const cut = linesOf(text);
    expect(cut.by).toBe(by);
    expect(cut.lines.map((line) => [line.no, ...line.cells])).toEqual(rows);
  });
});

describe('what a heading means', () => {
  it.each([
    ['Straße', 'line1', 2],
    ['Straße / Hausnr.', 'line1', 2],
    ['PLZ', 'postcode', 2],
    ['PLZ/Ort', 'postcodeTown', 2],
    ['Shipping Zip', 'postcode', 3],
    ['Shipping Address1', 'line1', 3],
    ['Lieferadresse PLZ', 'postcode', 3],
    ['Liefer-Ort', 'town', 3],
    ['Address 1 (Shipping)', 'line1', 3],
    ['Billing City', 'town', 1],
    ['Rechnungsadresse Ort', 'town', 1],
    ['Lieferhinweis', 'note', 2],
    ['Offener Betrag', 'amount', 2],
    ['Lineitem quantity', 'quantity', 2],
    ['Code postal', 'postcode', 2],
    ['Číslo objednávky', 'reference', 2],
    ['收件人', 'name', 2],
    ['رقم الهاتف', 'phone', 2],
  ])('%s', (heading, field, weight) => expect(meantBy(heading)).toEqual({ field, weight }));
  // An order's sum is not what is still to be paid at the door.
  it.each(['Total', 'Gesamt', 'Betrag', 'Subtotal', 'Position', ''])('%s means nothing here', (heading) => expect(meantBy(heading)).toBeNull());
  it('names columns as a spreadsheet does', () => expect([0, 25, 26, 52].map(letterOf)).toEqual(['A', 'Z', 'AA', 'BA']));
});

describe('days', () => {
  it.each([
    ['2027-03-12', '2027-03-12'],
    ['12.03.2027', '2027-03-12'],
    ['12.3.27', '2027-03-12'],
    ['Fr, 12.03.2027', '2027-03-12'],
    ['Freitag 12.03.', '2027-03-12'],
    ['12/03/2027', '2027-03-12'],
    ['12. März 2027', '2027-03-12'],
    ['12 mars 2027', '2027-03-12'],
    ['12. března 2027', '2027-03-12'],
    ['Mar 12, 2027', '2027-03-12'],
    ['12-Mar-27', '2027-03-12'],
    ['2027年3月12日', '2027-03-12'],
    ['20270312', '2027-03-12'],
    ['02.01.', '2028-01-02'],
    ['31.02.2027', null],
    ['asap', null],
    ['nächste Woche', null],
  ])('%s', (text, day) => expect(dayOf(text, 'dmy', TODAY).day).toBe(day));
  it('keeps a time that stands behind', () => expect(dayOf('12.03.2027 14:00', 'dmy', TODAY)).toEqual({ day: '2027-03-12', time: '14:00' }));
  it('reads the month first where the list does', () => expect(dayOf('03/12/2027', 'mdy', TODAY).day).toBe('2027-03-12'));
  it('lets a dot say the day comes first', () => expect(dayOf('12.03.2027', 'mdy', TODAY).day).toBe('2027-03-12'));
  it.each([
    [['12/03/2027', '25/03/2027'], 'dmy'],
    [['03/12/2027', '03/25/2027'], 'mdy'],
    [['03/12/2027', '04/05/2027'], null],
  ])('%s are written %s', (cells, order) => expect(orderOf(cells)).toBe(order));
  it('asks where nothing in the list decides', () => {
    const { body, mapping } = headed(linesOf('Name;Street;Zip;Date\nA;Way 1;37170;03/12/2027').lines);
    expect(daysOf(body, mapping, 'GB')).toEqual({ order: null, guess: 'dmy' });
  });
});

describe('times', () => {
  it.each([
    ['14:00-16:00', '14:00', '16:00'],
    ['14–16 Uhr', '14:00', '16:00'],
    ['zwischen 14 und 16 Uhr', '14:00', '16:00'],
    ['14.30 bis 16.00', '14:30', '16:00'],
    ['2pm - 4pm', '14:00', '16:00'],
    ['2-4 pm', '14:00', '16:00'],
    ['11-1 pm', '11:00', '13:00'],
    ['14h30 à 16h', '14:30', '16:00'],
    ['ab 14 Uhr', '14:00', null],
    ['until 4 pm', null, '16:00'],
    ['14:00', '14:00', null],
    ['12 am - 2 am', '00:00', '02:00'],
  ])('%s', (text, from, to) => expect(spanOf(text)).toEqual({ from, to }));
  it.each(['vormittags', '16-14 Uhr', '25:00', 'egal'])('%s is no time', (text) => expect(spanOf(text)).toBeNull());
  it('gives a missing end the length the shop has', () => {
    expect(windowOf({ from: '14:00', to: null }, 120)).toEqual({ from: '14:00', to: '16:00' });
    expect(windowOf({ from: null, to: '16:00' }, 60)).toEqual({ from: '15:00', to: '16:00' });
    expect(windowOf({ from: '23:30', to: null }, 120)).toEqual({ from: '23:30', to: '23:59' });
  });
});

describe('amounts', () => {
  it.each([
    ['38,40 €', null, '38.40', 'EUR', false],
    ['€38.40', null, '38.40', 'EUR', false],
    ['1.234,50', null, '1234.50', null, false],
    ['1,234.50', null, '1234.50', null, false],
    ['1.234.567', null, '1234567', null, false],
    ['1.234', null, '1234', null, true],
    ['1.234', ',', '1234', null, false],
    ['1.234', '.', '1.234', null, false],
    ['CHF 12.-', null, '12', 'CHF', false],
    ["1'250.00", null, '1250.00', null, false],
    ['-5,00', null, '-5.00', null, false],
    ['0,00', null, '0.00', null, false],
  ] as const)('%s', (text, decimal, value, currency, unsure) => expect(amountOf(text, decimal)).toEqual({ value, currency, unsure }));
  it.each(['bezahlt', '', '1.2.3,4,5'])('%s is none', (text) => expect(amountOf(text, null)).toBeNull());
  it('learns from the column what parts the cents', () => {
    expect(decimalOf(['1.234', '12,50'])).toBe(',');
    expect(decimalOf(['1,234', '12.50'])).toBe('.');
    expect(decimalOf(['1.234', '15'])).toBeNull();
  });
});

describe('the other cells', () => {
  it.each([
    ['37170', 'DE', '37170', null],
    ['1067', 'DE', '01067', 'postcodeZero'],
    ['37170.0', 'DE', '37170', null],
    ['D-37170', 'DE', '37170', null],
    ['3717O', 'DE', '3717O', 'postcodeOdd'],
    ['1010', 'AT', '1010', null],
    ['SW1A 1AA', 'GB', 'SW1A 1AA', null],
    ['110 00', 'CZ', '110 00', null],
  ])('the postcode %s in %s', (text, country, value, mark) => expect(postcodeOf(text, country)).toMatchObject({ value, mark }));
  it('hears a country in front of a postcode', () => expect(postcodeOf('A-1010', 'DE')).toEqual({ value: '1010', country: 'AT', mark: null }));
  it.each([
    ['Deutschland', 'DE'],
    ['Germany', 'DE'],
    ['Allemagne', 'DE'],
    ['Österreich', 'AT'],
    ['CHE', 'CH'],
    ['uk', 'GB'],
    ['مصر', 'EG'],
    ['德国', 'DE'],
    ['Atlantis', null],
  ])('the country %s', (text, code) => expect(countryOf(text)).toBe(code));
  it.each([
    ['0171 39200 10', '0171 39200 10', null],
    ['Tel. 05571 123', '05571 123', null],
    ['1713920010', '01713920010', 'phoneZero'],
    ['491713920010', '+491713920010', null],
    ['4,91714E+11', '', 'phoneLost'],
    ['-', '', 'phoneOdd'],
  ])('the phone %s', (text, value, mark) => expect(phoneOf(text, 'DE')).toEqual({ value, mark }));
  it.each([
    ['anna@example.com', 'anna@example.com'],
    ['mailto:anna@example.com', 'anna@example.com'],
    ['Anna <anna@example.com>', 'anna@example.com'],
    ['anna@example.com; b@example.com', 'anna@example.com'],
    ['anna@example', null],
    ['anna(at)example.com', null],
  ])('the mail %s', (text, mail) => expect(mailOf(text)).toBe(mail));
  it.each([
    ['2 x Brot; 1 Kiste', '2 Brot, 1 Kiste'],
    ['Brot (3)', '3 Brot'],
    ['Large box\nBread x2', '1 Large box, 2 Bread'],
    ['Brot, frisch', '1 Brot, frisch'],
    ['2x Brot, 1x Eier', '2 Brot, 1 Eier'],
    ['7-Korn-Brot', '1 7-Korn-Brot'],
  ])('the things %s', (text, things) => expect(thingsOf(text).map((one) => `${one.quantity} ${one.name}`).join(', ')).toBe(things));
  it.each([
    ['Salbeiweg 3, 37170 Uslar', '|Salbeiweg 3||37170|Uslar|'],
    ['Greta Feldhus, Salbeiweg 3, 37170 Uslar, Germany', 'Greta Feldhus|Salbeiweg 3||37170|Uslar|DE'],
    ['Greta Feldhus\nSalbeiweg 3\nHinterhaus\nD-37170 Uslar', 'Greta Feldhus|Salbeiweg 3|Hinterhaus|37170|Uslar|DE'],
    ['Salbeiweg 3 37170 Uslar', '|Salbeiweg 3||37170|Uslar|'],
    ['12 High Street, Leeds LS1 4AP', '|12 High Street||LS1 4AP|Leeds|'],
    ['Hauptstraße 5, Uslar, 37170', '|Hauptstraße 5||37170|Uslar|'],
  ])('the address %s', (text, door) => {
    const one = doorOf(text)!;
    expect([one.name, one.line1, one.line2, one.postcode, one.town, one.country].join('|')).toBe(door);
  });
  it('gives up on an address without a town', () => expect(doorOf('bei Müllers am Bach')).toBeNull());
  it('reads postcode and town either way round', () => {
    expect(codeTown('37170 Uslar')).toEqual({ postcode: '37170', town: 'Uslar', country: '' });
    expect(codeTown('Uslar 37170')).toEqual({ postcode: '37170', town: 'Uslar', country: '' });
  });
  it.each([
    ['51.6612, 9.6354', { lat: 51.6612, lng: 9.6354 }],
    ['https://maps.example.com/?q=51.6612,9.6354&z=3', { lat: 51.6612, lng: 9.6354 }],
    ['51,6612; 9,6354', { lat: 51.6612, lng: 9.6354 }],
    ['Uslar', null],
  ])('the point %s', (text, point) => expect(pointIn(text)).toEqual(point));
  it('sees through what cannot be seen', () => expect(tidy(' \u200bUs\u00a0lar\u202e\t ')).toBe('Us lar'));
  it('reads digits however they are written', () => expect(tidy('٣٧١٧٠')).toBe('37170'));
  it.each([
    [{ postcode: '37170', line1: 'Salbei-weg 3 a', town: 'Uslar' }, '37170SALBEIWEG3A'],
    [{ postcode: '', line1: 'Hof 3', town: 'Uslar' }, 'USLARHOF3'],
    // A street alone is one of many of that name: it is no door to be known again by.
    [{ postcode: '', line1: 'Hof 3', town: '' }, ''],
    [{ postcode: '37170', line1: '', town: 'Uslar' }, ''],
  ])('writes an address in short as Adminium does: %j', (door, short) => expect(shortOf(door)).toBe(short));
});

describe('whole lists', () => {
  const cases: [string, string, string[]][] = [
    [
      'a German list with semicolons',
      'Auftrag;Kunde;Straße;PLZ;Ort;Telefon;Liefertag;Zeitfenster;Artikel;Menge;Offener Betrag;Hinweis\n1021;Greta Feldhus;Salbeiweg 3;37170;Uslar;0171 3920010;12.03.2027;14-16 Uhr;Kiste;2;38,40 €;Zweimal klingeln',
      ['2 | in | 1021 | Greta Feldhus | Salbeiweg 3/37170/Uslar | 2027-03-12 14:00-16:00 | 2 Kiste | 38.40 EUR'],
    ],
    [
      'an order over several lines, named each time',
      'Order;Name;Street;Zip;City;Item;Qty\n7;Ann;Way 1;37170;Uslar;Box;1\n7;Ann;Way 1;37170;Uslar;Bread;2\n8;Bob;Way 2;37170;Uslar;Box;1',
      ['2+3 | in | 7 | Ann | Way 1/37170/Uslar | 1 Box, 2 Bread', '4 | in | 8 | Bob | Way 2/37170/Uslar | 1 Box'],
    ],
    [
      'a shop that writes the address once an order',
      'Name,Shipping Name,Shipping Street,Shipping City,Shipping Zip,Billing Name,Billing Street,Lineitem quantity,Lineitem name\n#1001,Ann,Way 1,Uslar,\'37170,Firm,Other 9,1,Box\n#1001,,,,,,,2,Bread\n#1002,Bob,Way 2,Uslar,\'37170,Bob,Way 2,1,Box',
      ['2+3 | in | #1001 | Ann | Way 1/37170/Uslar | 1 Box, 2 Bread', '4 | in | #1002 | Bob | Way 2/37170/Uslar | 1 Box'],
    ],
    [
      'the same line twice, and an order with two addresses',
      'Order;Name;Street;Zip;City\n7;Ann;Hauptstr. 1;37170;Uslar\n7;Ann;Hauptstr. 1;37170;Uslar\n7;Ann;Hauptstraße 1;37170;Uslar\n7;Ann;Other 5;37170;Uslar',
      [
        '2 | in | 7 | Ann | Hauptstr. 1/37170/Uslar',
        '3 | out twice 2 | 7 | Ann | Hauptstr. 1/37170/Uslar',
        '4 | out twice 2 | 7 | Ann | Hauptstraße 1/37170/Uslar',
        '5 | out other 2 | 7 | Ann | Other 5/37170/Uslar',
      ],
    ],
    [
      'titles above, a sum below and gaps between',
      'Touren KW 10;;;\nStand: 10.03.2027;;;\n\nKunde;Straße;PLZ Ort;Bestellnr.\nAnn;Weg 1;37170 Uslar;1001\n;;;\nBob;Weg 2;37170 Uslar;1002\nSumme;;;2',
      ['5 | in | 1001 | Ann | Weg 1/37170/Uslar', '7 | in | 1002 | Bob | Weg 2/37170/Uslar', '8 | out sum | 2 | Summe | //'],
    ],
    ['no heading at all', 'Greta Feldhus;Salbeiweg 3;37170;Uslar\nNils Brackmann;Minzweg 5;37194;Bodenfelde\nTom Reinders;Thymianweg 31;37170;Uslar', []],
    [
      'lines with something missing or odd',
      'Bestellnr;Name;Straße;PLZ;Ort;Datum;Zeit;E-Mail\n1;Ann;;37170;Uslar;;;\n2;Bob;Weg 2;;;;;\n3;Cem;Weg 3;1067;Dresden;01.03.2027;vormittags;cem@\n4;Dora;Am Bach;37170;Uslar;12.03.2027;8-10;\n5;;Weg 5;37170;Uslar;32.03.2027;;\n6;Eva;Postfach 12;37170;Uslar;;9-11;',
      [
        '2 | out noStreet | 1 | Ann | /37170/Uslar',
        '3 | out noTown | 2 | Bob | Weg 2//',
        '4 | in | 3 | Cem | Weg 3/01067/Dresden | postcodeZero | mailOdd | dayPast | timeOdd',
        '5 | in | 4 | Dora | Am Bach/37170/Uslar | 2027-03-12 08:00-10:00 | noNumber',
        '6 | in | 5 |  | Weg 5/37170/Uslar | dayOdd | noName',
        '7 | in | 6 | Eva | Postfach 12/37170/Uslar | postBox | timeNoDay',
      ],
    ],
    [
      'first name, last name, house number and firm apart',
      'Vorname,Nachname,Firma,Straße,Hausnummer,PLZ,Ort,Bestellnummer\nGreta,Feldhus,,Salbeiweg,3,37170,Uslar,1\nIda,Wessel,Kita Regenbogen,Weg,14 a,37170,Uslar,2',
      ['2 | in | 1 | Greta Feldhus | Salbeiweg 3/37170/Uslar', '3 | in | 2 | Kita Regenbogen, Ida Wessel | Weg 14 a/37170/Uslar'],
    ],
    [
      'letters written down twice',
      'Kunde;StraÃŸe;PLZ;Ort;Auftrag\nFamilie Ã–zkan;MÃ¼hlweg 1;37170;Uslar;9',
      ['2 | in | 9 | Familie Özkan | Mühlweg 1/37170/Uslar'],
    ],
    [
      'an English list with the month first',
      'Order no.,Customer,Address,City,Zip,Delivery date,Time from,Time to,Amount due\nA1,Ann,1 Main St,Dover,19901,03/12/2027,2:00 pm,4:00 pm,"$1,250.00"\nA2,Bob,2 Main St,Dover,19901,03/25/2027,9:00 am,,0',
      ['2 | in | A1 | Ann | 1 Main St/19901/Dover | 2027-03-12 14:00-16:00 | 1250.00 USD', '3 | in | A2 | Bob | 2 Main St/19901/Dover | 2027-03-25 09:00-11:00'],
    ],
    [
      'the same person without a number, two things on one day',
      'Kunde;Straße;PLZ;Ort;Artikel\nAnn;Weg 1;37170;Uslar;Kiste\nAnn;Weg 1;37170;Uslar;Brot',
      ['2+3 | in | Ann | Ann | Weg 1/37170/Uslar | 1 Kiste, 1 Brot'],
    ],
  ];
  it.each(cases.filter(([, , rows]) => rows.length > 0))('%s', (_what, text, rows) => expect(read(text, { country: text.startsWith('Order no') ? 'US' : 'DE' }).map(short)).toEqual(rows));

  it('finds its way in a list without headings', () => {
    const one = headed(linesOf(cases[5]![1]).lines);
    expect(one.heading).toBeNull();
    expect(one.mapping).toEqual(['name', 'line1', 'postcode', 'town']);
    expect(one.guessed.size).toBe(4);
  });
  it('reads one column with whole addresses', () => {
    const rows = read('Greta Feldhus, Salbeiweg 3, 37170 Uslar\nNils Brackmann, Minzweg 5, 37194 Bodenfelde'.replace(/, /g, ', ').split('\n').map((line) => `"${line}"`).join('\n'), { kind: 'addresses' });
    expect(rows.map((row) => row.key)).toEqual(['37170SALBEIWEG3', '37194MINZWEG5']);
  });
  it('keeps of an address no name, no phone and no mail', () => {
    const [row] = read('Name;Telefon;E-Mail;Straße;PLZ;Ort;Hinweis\nAnn;0171 1234567;ann@example.com;Weg 1;37170;Uslar;Hinten klingeln', { kind: 'addresses' });
    expect(row).toMatchObject({ name: '', phone: '', email: '', key: '37170WEG1', note: 'Hinten klingeln', out: null, marks: [] });
  });
  it('merges what only the second line of an address knows', () => {
    const rows = read('Straße;PLZ;Ort;Hinweis\nWeg 1;37170;Uslar;\nWeg 1;37170;Uslar;Hof', { kind: 'addresses' });
    expect(rows.map((row) => [row.note, row.out?.code])).toEqual([['Hof', undefined], ['Hof', 'twice']]);
  });
  it('lets somebody say what a column is', () => {
    expect(assigned(['name', 'line1', null], 2, 'name')).toEqual([null, 'line1', 'name']);
    expect(assigned(['note', 'line1', null], 2, 'note')).toEqual(['note', 'line1', 'note']);
  });
  it('cuts what is too long, and says so', () => {
    const [row] = read(`Kunde;Straße;PLZ;Ort;Bestellnr\n${'A'.repeat(130)};Weg 1;37170;Uslar;1`);
    expect(row!.name).toHaveLength(120);
    expect(row!.marks.map((one) => one.code)).toEqual(['cut']);
  });
  it('marks a stop only where something was left behind', () => {
    const [zero, odd] = read('Kunde;Straße;PLZ;Ort;Bestellnr;Datum\nAnn;Weg 1;1067;Dresden;1;\nBob;Weg 2;37170;Uslar;2;bald');
    expect([needsLook(zero!), needsLook(odd!)]).toEqual([false, true]);
  });
  it('gives the lines left out back as a list that can be brought again', () => {
    const lines = linesOf('Name;Straße;PLZ;Ort;Bestellnr\nAnn;;37170;Uslar;1\nBob;Weg 2;37170;Uslar;2\n=1+1;;37170;Uslar;3').lines;
    const one = headed(lines);
    const rows = rowsOf(one.body, { kind: 'orders', mapping: one.mapping, today: TODAY, windowMinutes: 120, country: 'DE' });
    expect(counted(rows).out).toHaveLength(2);
    expect(leftOut(one.heading, one.body, rows, () => 'No street', 'Why')).toBe("\ufeffName;Straße;PLZ;Ort;Bestellnr;Why\r\nAnn;;37170;Uslar;1;No street\r\n'=1+1;;37170;Uslar;3;No street\r\n");
  });
});

describe('files that are something else', () => {
  it.each([
    ['nothing', 'a.csv', new Uint8Array(), 'empty'],
    ['blank lines', 'a.csv', utf8('\n;;\n\n'), 'empty'],
    ['an old spreadsheet', 'a.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]), 'oldSheet'],
    ['a spreadsheet with a password', 'a.xlsx', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0]), 'locked'],
    ['a document', 'a.pdf', utf8('%PDF-1.7'), 'notAList'],
    ['a page', 'a.csv', utf8('<!DOCTYPE html><html>'), 'notAList'],
    ['a broken spreadsheet', 'a.xlsx', bytes('PK', [3, 4, 0, 0, 0]), 'notAList'],
  ])('%s', async (_what, name, file, why) => {
    await expect(openList(name, file)).rejects.toMatchObject({ why });
    await expect(openList(name, file)).rejects.toBeInstanceOf(FileRefused);
  });
});

/* ── a spreadsheet's own file ────────────────────────────────────────── */

function zip(files: Record<string, string>): Uint8Array {
  const local: Buffer[] = [];
  const central: Buffer[] = [];
  let at = 0;
  Object.entries(files).forEach(([name, text], index) => {
    const raw = Buffer.from(text);
    // One of them stands there as it is: both ways are met.
    const how = index === 0 ? 0 : 8;
    const packed = how === 0 ? raw : deflateRawSync(raw);
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(how, 8);
    head.writeUInt32LE(packed.length, 18);
    head.writeUInt16LE(name.length, 26);
    local.push(head, Buffer.from(name), packed);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(how, 10);
    entry.writeUInt32LE(packed.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(at, 42);
    central.push(entry, Buffer.from(name));
    at += 30 + name.length + packed.length;
  });
  const directory = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(at, 16);
  return new Uint8Array(Buffer.concat([...local, directory, end]));
}
const BOOK = {
  'xl/workbook.xml': '<?xml version="1.0"?><workbook xmlns:r="x"><workbookPr/><sheets><sheet name="Notes" sheetId="1" state="hidden" r:id="rId1"/><sheet name="Orders &amp; more" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>Kunde</t></si><si><t>Straße</t></si><si><t>PLZ</t></si><si><t>Liefertag</t></si><si><r><t>Greta </t></r><r><rPr/><t xml:space="preserve">Feldhus</t></r><rPh sb="0"><t>no</t></rPh></si><si><t>Salbeiweg&#32;3</t></si></sst>',
  'xl/styles.xml': '<styleSheet><numFmts><numFmt numFmtId="164" formatCode="ddd\\ dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="00000"/><numFmt numFmtId="166" formatCode="#,##0.00\\ &quot;days&quot;"/></numFmts><cellStyleXfs><xf numFmtId="14"/></cellStyleXfs><cellXfs><xf numFmtId="0"/><xf numFmtId="164"/><xf numFmtId="165"/><xf numFmtId="20"/><xf numFmtId="166"/></cellXfs></styleSheet>',
  'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>hidden</t></is></c></row></sheetData></worksheet>',
  'xl/worksheets/sheet2.xml':
    '<worksheet><sheetData><row r="2"><c r="A2" t="s"><v>0</v></c><c r="B2" t="s"><v>1</v></c><c r="C2" t="s"><v>2</v></c><c r="D2" t="s"><v>3</v></c><c r="E2" t="inlineStr"><is><t>Zeit ab</t></is></c><c r="F2" t="str"><v>Telefon</v></c><c r="G2" t="str"><v>x</v></c></row><row r="4"><c r="A4" t="s"><v>4</v></c><c r="B4" t="s"><v>5</v></c><c r="C4" s="2"><v>1067</v></c><c r="D4" s="1"><v>46458</v></c><c r="E4" s="3"><v>0.58333333333333337</v></c><c r="F4"><v>4.91713920010E11</v></c><c r="G4" s="4"><v>0.1</v></c><c r="H4" s="1"/></row></sheetData></worksheet>',
};
describe('a spreadsheet', () => {
  it('gives its visible sheets, days as days and postcodes with their zeros', async () => {
    const opened = await openList('orders.xlsx', zip(BOOK));
    expect(opened.sheets.map((one) => one.name)).toEqual(['Orders & more']);
    expect(opened.sheets[0]!.lines).toEqual([
      { no: 2, cells: ['Kunde', 'Straße', 'PLZ', 'Liefertag', 'Zeit ab', 'Telefon', 'x'] },
      { no: 4, cells: ['Greta Feldhus', 'Salbeiweg 3', '01067', '2027-03-12', '14:00', '491713920010', '0.1'] },
    ]);
  });
  it('is no list without a workbook in it', async () => expect(openList('a.docx', zip({ 'word/document.xml': '<a/>' }))).rejects.toMatchObject({ why: 'notAList' }));
});

/* ── writing it ──────────────────────────────────────────────────────── */

function shelf(more: { fail?: (table: string, call: number) => boolean; perCall?: number } = {}): ImportPorts & { rows: Record<string, Record<string, unknown>[]>; calls: number } {
  const rows: Record<string, Record<string, unknown>[]> = { stops: [], stop_items: [], addresses: [] };
  let id = 0;
  const self = {
    rows,
    calls: 0,
    list: async (table: string, filter: readonly { column: string; value: readonly string[] }[]) => rows[table]!.filter((row) => filter.every((one) => one.value.includes(String(row[one.column])))),
    createEach: async (table: string, list: readonly Values[]): Promise<Each[]> => {
      self.calls += 1;
      if (more.fail?.(table, self.calls) === true) throw new Error('gone');
      return list.map((values, at) => {
        if (at >= (more.perCall ?? 500)) return { ok: false, notRun: true };
        if (table === 'addresses' && rows['addresses']!.some((row) => row['address_key'] === values['address_key'])) return { ok: false, error: { code: 'UNIQUE_VIOLATION', message: '' } };
        id += 1;
        rows[table]!.push({ state: 'waiting', ...values, id, ...(table === 'stops' ? { address_key: shortOf({ postcode: String(values['postcode'] ?? ''), line1: String(values['line1'] ?? ''), town: String(values['town'] ?? '') }) } : {}) });
        return { ok: true, key: String(id) };
      });
    },
    update: async (table: string, key: string, values: Values) => Object.assign(rows[table]!.find((row) => String(row['id']) === key)!, values),
    towns: async (items: readonly { town: string }[]) => items.map((one) => (one.town === 'Uslar' ? 7 : null)),
  };
  return self as never;
}
const FIVE_HUNDRED = `Bestellnr;Kunde;Straße;PLZ;Ort;Liefertag;Artikel\n${Array.from({ length: 500 }, (_, at) => `${String(at + 1)};Kunde ${String(at)};Weg ${String(at)};37170;Uslar;12.03.2027;Kiste`).join('\n')}`;
const go = (ports: ImportPorts, rows: Row[], kind: 'orders' | 'addresses' = 'orders') => bring({ ports, kind, rows, zone: 'Europe/Berlin', currency: 'EUR' });

describe('bringing it in', () => {
  it('writes five hundred orders once, however often the file comes', async () => {
    const ports = shelf({ perCall: 17 });
    const rows = read(FIVE_HUNDRED);
    expect(await go(ports, rows)).toMatchObject({ made: 500, here: 0, left: 0, refused: [], trouble: null });
    expect(ports.rows['stops']).toHaveLength(500);
    expect(ports.rows['stop_items']).toHaveLength(500);
    expect(await go(ports, rows)).toMatchObject({ made: 0, here: 500 });
    expect((await lookUp(ports, 'orders', rows)).every((row) => row.out?.code === 'here')).toBe(true);
    expect(ports.rows['stops']).toHaveLength(500);
    expect(ports.rows['stop_items']).toHaveLength(500);
  });
  it('goes on where the line went dead, and gives a stop the things it lacks', async () => {
    const ports = shelf({ fail: (_table, call) => call === 4 });
    const rows = read(FIVE_HUNDRED).slice(0, 100);
    const first = await go(ports, rows);
    expect(first).toMatchObject({ made: 80, left: 60 });
    expect(first.trouble).toBeInstanceOf(Error);
    expect(await go(ports, rows)).toMatchObject({ made: 20, filled: 40, here: 40, left: 0, trouble: null });
    expect(ports.rows['stops']).toHaveLength(100);
    expect(ports.rows['stop_items']).toHaveLength(100);
  });
  it('writes the window as a moment where the shop stands', async () => {
    const ports = shelf();
    await go(ports, read('Bestellnr;Kunde;Straße;PLZ;Ort;Liefertag;Zeit;Betrag offen\n1;Ann;Weg 1;37170;Uslar;12.03.2027;14-16;5'));
    expect(ports.rows['stops']![0]).toMatchObject({ wanted_day: '2027-03-12', window_from: '2027-03-12T13:00:00.000Z', window_to: '2027-03-12T15:00:00.000Z', amount_open: '5', currency: 'EUR' });
  });
  it('stops when somebody says so', async () => {
    const ports = shelf();
    let steps = 0;
    const done = await bring({ ports, kind: 'orders', rows: read(FIVE_HUNDRED), zone: 'UTC', currency: null, onStep: () => void (steps += 1), stopped: () => steps >= 2 });
    expect(done).toMatchObject({ made: 80, left: 420 });
  });
  it('gives addresses the middle of their town, never over a pin set by hand', async () => {
    const ports = shelf();
    const rows = read('Straße;PLZ;Ort;Hinweis;Lat;Lng\nWeg 1;37170;Uslar;Hof;;\nWeg 2;37170;Uslar;;51.6612;9.6354\nWeg 3;99999;Nirgends;;;', { kind: 'addresses' });
    expect(await go(ports, rows, 'addresses')).toMatchObject({ made: 3, byTown: 1 });
    expect(ports.rows['addresses']!.map((row) => row['place'])).toEqual([{ placeId: 7 }, { lat: 51.6612, lng: 9.6354 }, undefined]);
    const again = read('Straße;PLZ;Ort;Hinweis;Lat;Lng\nWeg 1;37170;Uslar;Anders;51.7;9.7\nWeg 2;37170;Uslar;Neu;50.0;9.0', { kind: 'addresses' });
    expect(await go(ports, again, 'addresses')).toMatchObject({ made: 0, filled: 2 });
    expect(ports.rows['addresses']!.slice(0, 2)).toMatchObject([{ note: 'Hof', place: { lat: 51.7, lng: 9.7 } }, { note: 'Neu', place: { lat: 51.6612, lng: 9.6354 } }]);
  });
});

describe('an order that may be here already', () => {
  const [row] = read('Bestellnr;Kunde;Straße;PLZ;Ort;Liefertag\n1042;Ann;Weg 1;37170;Uslar;12.03.2027');
  const known = (more: Partial<Known>): Known => ({ id: '1', reference: '1042', name: 'Ann', key: '37170WEG1', day: '2027-03-12', ended: false, things: 1, ...more });
  const cases: [string, Known[], string, string | undefined, boolean][] = [
    ['nothing like it', [known({ reference: '1', key: 'X' })], 'new', undefined, false],
    ['the same', [known({})], 'here', 'here', false],
    ['delivered already', [known({ ended: true })], 'here', 'here', false],
    ['moved to another day in the office', [known({ day: '2027-03-16' })], 'here', 'here', false],
    ['moved to a later day and delivered', [known({ day: '2027-03-16', ended: true })], 'here', 'here', false],
    ['the week before, delivered: a customer number, not an order', [known({ day: '2027-03-05', ended: true })], 'new', undefined, true],
    ['the number at another door', [known({ key: '37170WEG9' })], 'here', 'otherHere', false],
    ['the number at another door, long over', [known({ key: '37170WEG9', ended: true })], 'new', undefined, false],
  ];
  it.each(cases)('%s', (_what, list, doing, out, before) => {
    const said = against(row!, list);
    expect([said.doing, said.out?.code, said.before === true]).toEqual([doing, out, before]);
  });
});

describe('a list made after the names this page gives its columns', () => {
  const wordsOf = (tag: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../translations/staff/${tag}.json`, import.meta.url), 'utf8')) as Record<string, string>;
  const tags = ['en-US', ...translations.languages.filter((tag) => tag !== 'en-US')];
  it('is read in all eight languages, each column as what it is called', () => {
    expect(tags).toHaveLength(8);
    for (const tag of tags) alsoCalled(wordsOf(tag));
    for (const tag of tags) {
      const named = Object.entries(wordsOf(tag)).filter(([key]) => key.startsWith('setup.field.'));
      expect(named.length, tag).toBeGreaterThan(20);
      // The French "Nom" is a family name beside "Prénom" and the whole name without it.
      const wrong = named.filter(([key, name]) => meantBy(name)?.field !== key.slice('setup.field.'.length) && !(tag === 'fr-FR' && name === 'Nom')).map(([key, name]) => `${key} ${name}`);
      expect(wrong, tag).toEqual([]);
    }
  });
  it('a French list with a "Nom" and no "Prénom" has the whole name in it', () => {
    expect(headed([['Nom', 'Adresse', 'Code postal', 'Ville'], ['Anna Roth', 'Rue des Lilas 4', '37170', 'Uslar']].map((cells, at) => ({ no: at + 1, cells }))).mapping).toContain('name');
  });
});
