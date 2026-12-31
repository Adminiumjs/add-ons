import { describe, expect, it } from 'vitest';

import { codeOf, NUMBER_MAX, numberOf, numbersIn } from './numbers.ts';

describe('the number of one piece', () => {
  it('is one number however it is typed or scanned', () => {
    expect(new Set(['sn-4471 a', 'SN4471A', ' Sn 4471-a '].map(codeOf))).toEqual(new Set(['SN4471A']));
    expect(numberOf('9'.repeat(80))).toHaveLength(NUMBER_MAX);
  });

  it('is taken from a pasted list, each named once, whatever stands between them', () => {
    expect(numbersIn('sn-1, SN 2;\nsn1\t sn3\r\n\n')).toEqual(['SN1', 'SN2', 'SN3']);
    expect(numbersIn(' - ')).toEqual([]);
  });
});
