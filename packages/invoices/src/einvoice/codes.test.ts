/** The forms of a VAT ID, an IBAN and a unit: what is taken, and what is asked about instead of guessed. */
import { describe, expect, it } from 'vitest';

import { compactVatId, isIban, isVatId, namesAnIban } from './codes.ts';
import { NO_UNIT, UNITS, unitCode } from './units.ts';

describe('a VAT ID', () => {
  it.each(['DE123456788', 'FR40303265045', 'ATU12345678', 'EL123456789', 'XI123456789', 'NL123456789B01', 'ESB12345678', 'ESX1234567L', 'IE1234567FA', 'PL1234567890', 'BE0123456789', 'CY12345678L', 'XIGD123'])('takes %s', (value) => {
    expect(isVatId(value)).toBe(true);
  });
  it.each(['', '48/123/45678', 'DE12345678', 'DE1234567890', 'US123456789', 'GR123456789', 'DEABCDEFGHI', 'ATU', 'AT12', 'ATU1234567', 'FR4030326504', 'PL12345'])('does not take "%s"', (value) => {
    expect(isVatId(value)).toBe(false);
  });
  it('is read without the spaces and points people write in one', () => {
    expect(compactVatId(' de 123.456-788 ')).toBe('DE123456788');
  });
});

describe('an IBAN', () => {
  it('has to have its two check digits right', () => {
    expect(isIban('DE89370400440532013000')).toBe(true);
    expect(isIban('DE89370400440532013001')).toBe(false);
    expect(isIban('DE8937040044053201300')).toBe(false);
    expect(isIban('GB82WEST12345698765432')).toBe(true);
    expect(isIban('')).toBe(false);
  });
  it('is found in a text about how to pay', () => {
    expect(namesAnIban('Bitte auf DE89 3704 0044 0532 0130 00 überweisen')).toBe(true);
    expect(namesAnIban('Bar oder mit Karte, Zimmer 12')).toBe(false);
  });
});

describe('a unit', () => {
  /** What Adminium's own apps and add-ons write in a unit column. */
  it.each([
    ['each', 'H87'], ['ea', 'H87'], ['pair', 'PR'], ['set', 'SET'], ['box', 'XBX'], ['pack', 'XPK'], ['roll', 'XRO'], ['sheet', 'XST'], ['sheets', 'XST'],
    ['g', 'GRM'], ['kg', 'KGM'], ['ml', 'MLT'], ['l', 'LTR'], ['L', 'LTR'], ['m', 'MTR'], ['mm', 'MMT'],
    ['h', 'HUR'], ['min', 'MIN'], ['day', 'DAY'], ['week', 'WEE'], ['month', 'MON'],
    ['piece', 'H87'], ['hour', 'HUR'], ['km', 'KMT'], ['m²', 'MTK'], ['m³', 'MTQ'], ['package', 'XPK'], ['litre', 'LTR'],
  ])('%s is %s', (word, code) => {
    expect(unitCode(word)).toBe(code);
  });

  it.each([['Std.', 'HUR'], ['Stück', 'H87'], [' Tage ', 'DAY'], ['heures', 'HUR'], ['hodin', 'HUR'], ['timer', 'HUR'], ['小时', 'HUR'], ['公升', 'LTR'], ['كيلوجرام', 'KGM'], ['pauschal', 'LS']])('reads what somebody typed: %s', (word, code) => {
    expect(unitCode(word)).toBe(code);
  });

  it('is "one" where a line has none, and never a guess where it is not known', () => {
    expect(unitCode('')).toBe(NO_UNIT);
    for (const word of ['set of 4', 'tubs', 'blanks', 'kit of 7 pieces', 'gallon', 'x', 'kgs?']) expect(unitCode(word), word).toBeNull();
  });

  it('has one code for a word, so no word is two units', () => {
    const words = Object.values(UNITS).flat();
    expect(words.filter((word, at) => words.indexOf(word) !== at)).toEqual([]);
  });
});
