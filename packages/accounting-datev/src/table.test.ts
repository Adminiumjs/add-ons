import { describe, expect, it } from 'vitest';

import { bookingLine, cellText, COLUMNS, euros, fileBytes, headLine } from './table.ts';

/** The rules DATEV publishes for the fields that are filled in. */
const RULES: Readonly<Record<number, RegExp>> = { 1: /^(?!0{1,10},00)\d{1,10},\d{2}$/, 2: /^"[SH]"$/, 3: /^"[A-Z]{3}"$/, 7: /^(?!0{1,9}$)\d{1,9}$/, 8: /^(?!0{1,9}$)\d{1,9}$/, 9: /^"\d{0,4}"$/, 10: /^\d{4}$/, 11: /^"[\w$&%*+\-/]{0,36}"$/, 12: /^"[\w$&%*+\-/]{0,12}"$/, 14: /^".{0,60}"$/, 114: /^[01]$/ };

describe('the table', () => {
  it('has the 125 columns, each once', () => {
    expect(COLUMNS).toHaveLength(125);
    expect(new Set(COLUMNS).size).toBe(125);
    expect([COLUMNS[0], COLUMNS[13], COLUMNS[113], COLUMNS[117], COLUMNS[124]]).toEqual(['Umsatz (ohne Soll/Haben-Kz)', 'Buchungstext', 'Festschreibung', 'Generalumkehr (GU)', 'Abw. Skontokonto']);
  });
  it('fills a booking by the rules of its fields', () => {
    const line = bookingLine({ cents: 5, side: 'H', account: '10000', against: '8200', key: '101', day: '2027-06-01', number: 'A-1', due: '2028-01-31', text: 'Rechnung "A"' }).split(';');
    expect(line).toHaveLength(125);
    for (const [at, rule] of Object.entries(RULES)) expect(line[Number(at) - 1], at).toMatch(rule);
    expect([line[0], line[9], line[11], line[13]]).toEqual(['0,05', '0106', '"310128"', '"Rechnung ""A"""']);
  });
  it('begins as DATEV’s own example does', () => {
    const line = headLine({ madeAt: '2024-01-30T13:04:40.439Z', adviser: '29098', client: '55003', yearStart: '2024-01-01', digits: 4, from: '2024-01-01', to: '2024-08-31', title: 'Buchungsstapel', chart: '03' });
    const example = '"EXTF";700;21;"Buchungsstapel";13;20240130140440439;;"RE";"";"";29098;55003;20240101;4;20240101;20240831;"Buchungsstapel";"WD";1;0;0;"EUR";;"";;;"03";;;"";""';
    expect(line).toBe(example.replace('"RE";""', '"AD";"Adminium"').replace('"WD"', '""'));
  });
  it('writes cents', () => expect([0, 7, 70, 700, -123_456].map(euros)).toEqual(['0,00', '0,07', '0,70', '7,00', '1234,56']));
  it('is written in the letters of Windows-1252, and in no others', () => {
    expect([...fileBytes(['ÄäÖöÜüß€'])]).toEqual([0xc4, 0xe4, 0xd6, 0xf6, 0xdc, 0xfc, 0xdf, 0x80, 13, 10]);
    expect(() => fileBytes(['日'])).toThrow();
    expect(cellText('A\u0000\u001b[31m  B\u202e\ud83d\ude00', 60)).toBe('A [31m B ?');
    expect(cellText(`${'x'.repeat(59)} y`, 60)).toBe('x'.repeat(59));
  });
});
