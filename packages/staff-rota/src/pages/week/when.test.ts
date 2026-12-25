import { describe, expect, it } from 'vitest';

import { clockAt, hm, lengthOf, momentAt, onDay, spanOf, timeOf } from './when.ts';

const ZONE = 'Europe/Berlin';
const HOUR = 3_600_000;

describe('times as somebody types them', () => {
  it.each([['7', '07:00'], ['730', '07:30'], ['7:30', '07:30'], ['7.30', '07:30'], ['7h30', '07:30'], [' 1400 ', '14:00'], ['24:00', '00:00'], ['0', '00:00']])('%s is %s', (typed, time) => expect(timeOf(typed)).toBe(time));
  it.each(['', 'x', '25', '7:60', '24:30', '7:3', '12345'])('"%s" is no time', (typed) => expect(timeOf(typed)).toBeNull());
  it('a length is minutes, or hours and minutes', () => expect(['', '30', '0:30', '1:15', '1:75', 'a'].map(lengthOf)).toEqual([0, 30, 30, 75, null, null]));
  it('hours are never a decimal', () => expect([0, 390, 2400, -45].map(hm)).toEqual(['0:00', '6:30', '40:00', '-0:45']));
});

describe('a shift over midnight and over the change of the clocks', () => {
  it('an end before the start is on the day after', () => {
    const { startsAt, endsAt } = spanOf(ZONE, '2027-06-14', '22:00', '06:00');
    expect([(endsAt - startsAt) / HOUR, clockAt(ZONE, startsAt), clockAt(ZONE, endsAt)]).toEqual([8, '22:00', '06:00']);
  });
  it('the night the clocks go forward has an hour less, the night they go back one more', () => {
    const night = { zone: ZONE, ...spanOf(ZONE, '2027-03-20', '22:00', '06:00') };
    const long = (day: string): number => (({ startsAt, endsAt }) => (endsAt - startsAt) / HOUR)(onDay(night, day));
    expect([long('2027-03-20'), long('2027-03-27'), long('2027-10-30')]).toEqual([8, 7, 9]);
  });
  it('a time that is there twice is the first one, one that is missing is an hour later', () => {
    expect(new Date(momentAt(ZONE, '2027-10-31', '02:30')).toISOString()).toBe('2027-10-31T00:30:00.000Z');
    expect(clockAt(ZONE, momentAt(ZONE, '2027-03-28', '02:30'))).toBe('03:30');
  });
});
