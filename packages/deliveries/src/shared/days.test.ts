/** When and where a shop delivers, as a table of cases. */
import { describe, expect, it } from 'vitest';

import { areaOf, codesOf, daysIn, isSpan, NO_LAW, nextOpen, oddWindow, offOn, shutOn, windowFor, type Area, type Law } from './days.ts';

const area = (id: string, codes: string, more: Partial<Area> = {}): Area => ({ id, name: `Area ${id}`, codes, days: '', active: true, ...more });
const law = (more: Partial<Law>): Law => ({ ...NO_LAW, openDays: '123456', ...more });
const windows = [
  { id: '1', from: '08:00', to: '12:00' },
  { id: '2', from: '14:00', to: '18:00' },
  { id: '3', from: '08:00', to: '18:00' },
];

describe('the postcodes of an area', () => {
  it.each([
    ['37170', '37170', true],
    ['37170', '37171', false],
    ['3718*', '37181', true],
    ['3718*', '37190', false],
    ['37190-37199', '37195', true],
    ['37190 – 37199', '37199', true],
    ['37190-37199', '37200', false],
    ['01067-01099', '1080', false],
    ['SW1A 1AA', 'sw1a1aa', true],
    ['SW1*', 'SW1A 2BB', true],
    ['1012 AB', '1012AB', true],
    ['37170; 37194\n37181', '37194', true],
    ['', '37170', false],
  ])('"%s" holds %s: %s', (codes, postcode, is) => {
    expect(codesOf(codes).read.some((one) => one(postcode.toUpperCase().replace(/\s/g, '')))).toBe(is);
  });
  it('names what is no postcode', () => {
    expect(codesOf('37170, Uslar, 37199-37190').odd).toEqual(['Uslar', '37199-37190']);
  });
  it('finds the area, says "in none", and says nothing where the shop has none', () => {
    const some = law({ areas: [area('1', '37170', { active: false }), area('2', '3717*')] });
    expect(areaOf(some, '37170')?.id).toBe('2');
    expect(areaOf(some, '10115')).toBeNull();
    expect(areaOf(law({ areas: [area('1', '37170', { active: false })] }), '10115')).toBeUndefined();
  });
});

describe('the days', () => {
  const shop = law({ closed: [{ id: '1', day: '2027-03-29', name: 'Easter Monday' }] });
  it.each([
    ['2027-03-27', null],
    ['2027-03-28', { why: 'weekday' }],
    ['2027-03-29', { why: 'closed', name: 'Easter Monday' }],
  ])('%s', (day, why) => expect(shutOn(shop, day)).toEqual(why));
  it('goes on to the next day it goes out, over a weekend and a closed day', () => {
    expect(nextOpen(shop, '2027-03-28')).toBe('2027-03-30');
    expect(nextOpen(shop, '2027-03-30')).toBe('2027-03-30');
    expect(nextOpen(shop, '2027-03-28', area('1', '', { days: '5' }))).toBe('2027-04-02');
    expect(nextOpen(shop, '2027-03-28', area('1', '', { days: '7' }))).toBeNull();
  });
  it('keeps them in their order', () => expect(daysIn('731x3')).toBe('137'));
});

describe('the windows', () => {
  it.each([
    ['09:00', '1'],
    ['12:00', '3'],
    ['14:00', '2'],
    ['19:00', '2'],
    ['06:00', '1'],
  ])('a van at %s comes in window %s', (time, id) => expect(windowFor(law({ windows }), time)?.id).toBe(id));
  it('is laid around the time where there are none', () => expect(windowFor(NO_LAW, '09:00')).toBeNull());
  it.each([
    ['08:00', '12:00', 'same'],
    ['12:00', '08:00', 'order'],
    ['12:00', '12:10', 'order'],
    ['', '12:00', 'time'],
    ['10:00', '11:00', null],
  ])('%s to %s: %s', (from, to, odd) => expect(oddWindow({ from, to }, windows)).toBe(odd));
});

describe('a driver', () => {
  const one = { active: true, days: '135', awayFrom: '2027-03-10', awayTo: '2027-03-12' };
  it.each([
    [one, '2027-03-08', null],
    [one, '2027-03-09', 'weekday'],
    [one, '2027-03-10', 'away'],
    [one, '2027-03-12', 'away'],
    [one, '2027-03-15', null],
    [{ ...one, awayTo: null }, '2027-05-03', 'away'],
    [{ ...one, active: false }, '2027-03-08', 'notNow'],
    [{ ...one, days: '', awayFrom: null }, '2027-03-14', null],
  ])('%#', (who, day, off) => expect(offOn(who, day)).toBe(off));
  it('is away from a day to one not before it, or with no end', () => {
    expect([isSpan('2027-03-10', ''), isSpan('2027-03-10', '2027-03-09'), isSpan('', '2027-03-09')]).toEqual([true, false, false]);
  });
});
