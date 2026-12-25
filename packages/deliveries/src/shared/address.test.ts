import { joinText } from '@adminiumjs/manifest';
import { expect, it } from 'vitest';

import { WHOLE_ADDRESS, wholeAddress } from './address.ts';

it('joins an address letter for letter as Adminium does, whatever of it is empty', () => {
  const columns = ['line1', 'line2', 'postcode', 'town', 'country'];
  for (let which = 0; which < 2 ** columns.length; which += 1) {
    const row = Object.fromEntries(columns.map((column, at) => [column, (which >> at) & 1 ? ` ${column} 1 ` : at % 2 === 0 ? null : '']));
    expect(wholeAddress(row), JSON.stringify(row)).toBe(joinText(WHOLE_ADDRESS, row));
  }
});
