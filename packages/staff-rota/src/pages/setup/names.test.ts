import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import translations from '../../../translations/index.json' with { type: 'json' };

import { decoded } from './people/BringList.tsx';
import { COMMAS, partNamed, readList, rowsOf } from './bring.ts';
import type { Crew, Person } from './crew.ts';
import { dayTyped } from './dates.ts';
import { asHours, hoursOf, maybeSame, minutesIn, shortOf } from './names.ts';

const person = (id: string, short: string, full = ''): Person => ({ id, short, userId: null, active: true, leftOn: null, since: null, detailId: null, contactId: null, full, email: '', note: '', at: [] });
const crew = { places: [{ id: '1', name: 'Markt', zone: 'Europe/Berlin', starts: 'mon', contactId: null }, { id: '2', name: 'Weststadt', zone: 'Europe/Berlin', starts: 'mon', contactId: null }], jobs: [{ id: '5', name: 'Counter', order: 1 }], people: [person('9', 'Mia K.', 'Mia Keller')] } satisfies Pick<Crew, 'places' | 'jobs' | 'people'>;

describe('the name everybody reads', () => {
  it('is the first name and a letter, and one more where two would be alike', () => {
    expect(shortOf('Paul Weber')).toBe('Paul W.');
    expect(shortOf('  Anna  Maria   Schmidt ')).toBe('Anna S.');
    expect(shortOf('Paul Weiss', ['Paul W.'])).toBe('Paul We.');
    expect(shortOf('Paul Weber', ['Paul W.', 'paul we.'])).toBe('Paul Web.');
    expect(shortOf('Cher')).toBe('Cher');
    expect(shortOf('Cher', ['Cher'])).toBe('Cher 2');
    expect(shortOf('Li X', ['Li X'])).toBe('Li X. 2');
    expect(shortOf('محمد علي')).toBe('محمد ع.');
  });
  it('two names may be one person, accents and dots or not', () => {
    const one = { full: 'Mia Keller', short: 'Mia K.' };
    expect(maybeSame(one, { full: 'mia  KELLER', short: 'x' })).toBe(true);
    expect(maybeSame({ full: 'José Marti', short: 'José M.' }, { full: 'Jose Martí', short: '' })).toBe(true);
    expect(maybeSame(one, { full: '', short: 'Mia K' })).toBe(true);
    expect(maybeSame(one, { full: 'Mia Klein', short: 'Mia K.' })).toBe(false);
  });
});

it('hours as people type them, and back out of the column as they were', () => {
  expect(['40', '7:30', '7,5', '7.5', ''].map(hoursOf)).toEqual([2400, 450, 450, 450, null]);
  expect(['x', '7:75', '-3', '1000'].map(hoursOf)).toEqual([false, false, false, false]);
  for (let minutes = 0; minutes < 60; minutes += 1) expect(minutesIn(asHours(420 + minutes))).toBe(420 + minutes);
});

it('a day is read where it can be only one', () => {
  expect(['2028-02-14', '14.02.2028', '3.4.2028', '14/02/2028', '02/14/2028', '05/05/2028'].map(dayTyped)).toEqual(['2028-02-14', '2028-02-14', '2028-04-03', '2028-02-14', '2028-02-14', '2028-05-05']);
  expect(['03/04/2028', '31.02.2028', 'soon', ''].map(dayTyped)).toEqual([null, null, null, null]);
});

describe('a list somebody brings', () => {
  it('is one name in each line at the least', () => {
    expect(readList('Paul Weber\n\n  \nWeber, Anna\r\n12\n', crew)).toMatchObject({ lines: [{ full: 'Paul Weber' }, { full: 'Anna Weber' }], left: 1 });
    expect(readList('Anna\tWeber\nPaul\tOtt', crew).lines.map((one) => one.full)).toEqual(['Anna Weber', 'Paul Ott']);
  });
  it('says by its first line what stands where', () => {
    const { lines } = readList('Vorname;Nachname;Filiale;Tätigkeit;Wochenstunden;E-Mail;Telefon;Personalnummer;Unter 18 bis\nPaul;Weber;weststadt;Counter/Kitchen;20,5;p@example.com;0170 1234567;12;14.02.2028\n', crew);
    expect(lines).toEqual([{ full: 'Paul Weber', place: 'weststadt', jobs: ['Counter', 'Kitchen'], agreed: 1230, email: 'p@example.com', phone: '0170 1234567', staffNo: 12, payrollNo: '', under18Until: '2028-02-14' }]);
  });
  it('knows our own names for the columns, in every language we ship', () => {
    const wordsOf = (part: string, tag: string): Record<string, string> => JSON.parse(readFileSync(new URL(`../../../translations/${part}/${tag}.json`, import.meta.url), 'utf8')) as Record<string, string>;
    const onThePage = { 'setup.full': 'full', 'setup.new.name': 'full', 'setup.short': 'short', 'setup.new.place': 'place', 'setup.new.job': 'jobs', 'setup.jobs': 'jobs', 'setup.hours': 'agreed', 'setup.new.hours': 'agreed', 'setup.email': 'email', 'setup.phone': 'phone', 'setup.staffNo': 'staffNo', 'setup.payrollNo': 'payrollNo', 'setup.under18Until': 'under18Until' };
    const inAList = { 'Full name': 'full', 'Short name': 'short', Place: 'place', Job: 'jobs', 'Trained for': 'jobs', 'Agreed hours a week': 'agreed', Email: 'email', Phone: 'phone', 'Staff number': 'staffNo', 'Payroll number': 'payrollNo', 'Under 18 until': 'under18Until' };
    for (const tag of translations.languages) {
      const [page, list] = [wordsOf('staff', tag), wordsOf('manifest', tag)];
      for (const [key, part] of Object.entries(onThePage)) expect(partNamed(page[key]!), `${tag} ${key}: ${page[key]!}`).toBe(part);
      for (const [key, part] of Object.entries(inAList)) expect(partNamed(list[key]!), `${tag} ${key}: ${list[key]!}`).toBe(part);
      const { lines } = readList([['setup.full', 'setup.new.place', 'setup.jobs', 'setup.hours', 'setup.payrollNo'].map((key) => page[key]!).join('\t'), 'Anna Ott\tMarkt\tCounter\t20\tL-7'].join('\n'), crew);
      expect(lines, tag).toEqual([{ full: 'Anna Ott', place: 'Markt', jobs: ['Counter'], agreed: 1200, email: '', phone: '', staffNo: null, payrollNo: 'L-7', under18Until: null }]);
    }
  });
  it('takes the commas, the digits and the dates of Arabic and Chinese', () => {
    expect(readList('الاسم،الموقع،الساعات المتفق عليها\nسارة علي،Markt،٤٠', crew).lines).toMatchObject([{ full: 'سارة علي', place: 'Markt', agreed: 2400 }]);
    expect(readList('姓名，岗位，未满 18 岁\n王芳，柜台、咖啡，2028年2月14日', crew).lines).toMatchObject([{ full: '王芳', jobs: ['柜台', '咖啡'], under18Until: '2028-02-14' }]);
    expect('柜台、咖啡，Bar;Küche، مطبخ'.split(COMMAS).map((one) => one.trim())).toEqual(['柜台', '咖啡', 'Bar', 'Küche', 'مطبخ']);
  });
  it('"Name" beside a first or a last name is the other half', () => {
    expect(readList('Name;Vorname\nWeber;Paul', crew).lines[0]!.full).toBe('Paul Weber');
    expect(readList('Jméno;Příjmení\nJan;Novák', crew).lines[0]!.full).toBe('Jan Novák');
    expect(readList('Short name;Phone\nMia K.;0170 1234567', crew).lines[0]!.full).toBe('Mia K.');
  });
  it('and without one by what the columns hold', () => {
    const { lines } = readList('Paul Weber\t20:00\tCounter\tp@example.com\nAnna Ott\t\t\t', crew);
    expect(lines.map((one) => [one.full, one.agreed, one.jobs, one.email])).toEqual([['Paul Weber', 1200, ['Counter'], 'p@example.com'], ['Anna Ott', null, [], '']]);
  });
  it('a quoted cell keeps its comma, and what is no hours or no address is left empty', () => {
    expect(readList('name,hours,e-mail\n"Weber, ""Pauli""",lots,nobody\n', crew).lines[0]).toMatchObject({ full: '"Pauli" Weber', agreed: null, email: '' });
  });
  it('each line knows its place, its short name, and who it may be', () => {
    const rows = rowsOf(readList('Name;Place\nMia Keller;Weststadt\nMia Klein;\nMia Kohl;Mars', crew).lines, crew, '1');
    expect(rows.map((row) => [row.short, row.placeId, row.same?.id ?? null])).toEqual([['Mia Ke.', '2', '9'], ['Mia Kl.', '1', null], ['Mia Ko.', '1', null]]);
  });
  it('a file in the letters of an old spreadsheet is read all the same', () => {
    expect(decoded(new Uint8Array([0x4a, 0xf6, 0x72, 0x67]).buffer)).toBe('Jörg');
    expect(decoded(new TextEncoder().encode('Jörg').buffer as ArrayBuffer)).toBe('Jörg');
  });
});
