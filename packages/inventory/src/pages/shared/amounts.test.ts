import { describe, expect, it } from 'vitest';

import { measured } from './amounts.ts';

describe('an amount in a sentence', () => {
  it('is only the number for what is counted by the piece, and keeps every other unit', () => {
    expect(measured('12', 'each')).toBe('12');
    expect(measured('12', '')).toBe('12');
    expect(measured('1.5', 'kg')).toBe('1.5 kg');
    expect(measured('3', 'box')).toBe('3 box');
  });
});
