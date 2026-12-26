/** An amount reads the same whichever database holds it. */
import { expect, it } from 'vitest';

import { money } from './host.ts';

it('leaves the noughts out that a database adds, and none that say something', () => {
  for (const same of ['38.4', '38.40', '38.4000']) expect(money(same, 'en-US', 'EUR')).toBe('€38.40');
  for (const same of ['18', '18.0000']) expect(money(same, 'de-DE', 'EUR').replace(/\s/g, ' ')).toBe('18,00 €');
  expect(money('0.1250', 'en-US', 'EUR')).toBe('€0.125');
  expect(money('1.2500', 'en-US', 'KWD').replace(/\s/g, ' ')).toBe('KWD 1.250');
  expect(money('100.0000', 'en-US')).toBe('100.00');
});
