import { describe, expect, it } from 'vitest';

import { clockIn, clockTrouble, NO_CLOCK, placeOfZone, sameClock, tenHere } from './mail-clock.ts';

const AT = Date.parse('2027-03-11T09:00:00Z');
const told = (zone: string | null, guessed = false) => ({ told: true, zone, guessed });

describe('the clock customers read', () => {
  it('is read out of the kit, in an envelope or not, and an older Adminium says nothing', () => {
    expect(clockIn({ data: { timeZone: 'Europe/Berlin' } })).toEqual(told('Europe/Berlin'));
    expect(clockIn({ timeZone: 'Etc/UTC', timeZoneGuessed: true })).toEqual(told('Etc/UTC', true));
    expect(clockIn({ timeZone: null })).toEqual(told(null));
    for (const none of [{ currency: 'EUR' }, null, undefined]) expect(clockIn(none)).toEqual(NO_CLOCK);
  });
  it.each([
    ['the same', told('Europe/Berlin'), '', null],
    ['another name for the same wall', told('Europe/Vienna'), '', null],
    ['another wall', told('UTC'), '', 'differs'],
    ['only the server’s own, even where it fits', told('Europe/Berlin', true), '', 'unset'],
    ['none at all', told(null), 'Europe/Berlin', 'unset'],
    ['one no computer knows', told('Mars/Base'), '', 'differs'],
    ['not said, and nobody looked', NO_CLOCK, '', 'unasked'],
    ['not said, and somebody looked', NO_CLOCK, 'Europe/Berlin', null],
    ['not said, looked at from elsewhere', NO_CLOCK, 'Asia/Tokyo', 'unasked'],
  ] as const)('%s', (_what, clock, said, trouble) => expect(clockTrouble(clock, said, 'Europe/Berlin', AT)).toBe(trouble));
  it('two zones may agree in winter and not in summer', () => {
    expect(sameClock('Europe/London', 'UTC', AT)).toBe(true);
    expect(sameClock('Europe/London', 'UTC', Date.parse('2027-07-11T09:00:00Z'))).toBe(false);
  });
  it('shows a sample hour, and a place by its own name', () => {
    expect(tenHere('Europe/Berlin', 'UTC', '2027-03-11')).toBe('09:00');
    expect(placeOfZone('America/New_York')).toBe('New York');
  });
});
