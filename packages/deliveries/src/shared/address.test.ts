import { expect, it } from 'vitest';

import { keyOf, shortOf } from './address.ts';

it.each([
  [{ postcode: '37170', line1: 'Salbei-weg 3 a', town: 'Uslar' }, '37170SALBEIWEG3A'],
  [{ postcode: ' ', line1: ' Hof 3 ', town: 'Uslar' }, 'USLARHOF3'],
  [{ postcode: null, line1: 'Hof 3', town: undefined }, null],
  [{ postcode: '37170', line1: null, town: 'Uslar' }, null],
])('writes an address in short, or none: %j', (door, short) => {
  expect(keyOf(door)).toBe(short);
  expect(shortOf(door)).toBe(short ?? '');
});
