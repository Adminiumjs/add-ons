/** An amount reads the same whichever database holds it. */
import { expect, it } from 'vitest';

import { money } from './host.ts';

it('leaves the noughts out that a database adds, and none that say something', () => {
  for (const same of ['38.4', '38.40', '38.4000']) expect(money(same, 'en-US')).toBe('38.40');
  expect(money('18.0000', 'de-DE')).toBe('18,00');
  expect(money('0.1250', 'en-US')).toBe('0.125');
});
