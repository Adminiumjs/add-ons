import { describe, expect, it } from 'vitest';

import { nextCode, rowOf } from './codes.ts';
import { barsOf, labelPage, widthsOf } from './labels.ts';

describe('a row of shelves', () => {
  it('runs from the first code to the last, with the noughts as typed', () => {
    expect(rowOf('A-08', 'A-11')).toEqual({ ok: true, codes: ['A-08', 'A-09', 'A-10', 'A-11'] });
    expect(rowOf(' B1 ', '')).toEqual({ ok: true, codes: ['B1'] });
    expect(rowOf('A-1', 'A-2', 2)).toEqual({ ok: true, codes: ['A-1-1', 'A-1-2', 'A-2-1', 'A-2-2'] });
  });
  it('says what is wrong with it', () => {
    expect(rowOf('', 'A-2')).toEqual({ ok: false, why: 'empty' });
    expect(rowOf('A-01', 'B-02')).toEqual({ ok: false, why: 'apart' });
    expect(rowOf('North', 'South')).toEqual({ ok: false, why: 'apart' });
    expect(rowOf('A-9', 'A-2')).toEqual({ ok: false, why: 'backwards' });
    expect(rowOf('1', '501')).toEqual({ ok: false, why: 'many' });
    expect(rowOf('1', '200', 4)).toEqual({ ok: false, why: 'many' });
    expect(rowOf('A'.repeat(41), '')).toEqual({ ok: false, why: 'long' });
  });
  it('knows the next number of a pallet', () => {
    expect(nextCode([])).toBe('P-0001');
    expect(nextCode(['P-0009', 'P-0002', 'Old one'])).toBe('P-0010');
    expect(nextCode(['PAL 99'])).toBe('PAL 100');
  });
});

describe('a label', () => {
  it('writes the bars of the published example', () => {
    // In every account of these bars "Wikipedia" is 104 55 73 75 73 80 69 68 73 65 88 106.
    expect(widthsOf('Wikipedia')?.join('')).toBe(['211214', '311321', '142112', '241211', '142112', '111242', '112214', '141221', '142112', '121124', '421211', '2331112'].join(''));
    expect(widthsOf('Wikipedia')!.reduce((sum, width) => sum + width, 0)).toBe(11 * 11 + 13);
  });
  it('has no bars for a code they cannot write, and still its letters', () => {
    expect(widthsOf('Größe')).toBeNull();
    expect(barsOf('棚1')).toBe('');
    const page = labelPage('Shelves', [{ code: '<A&1>', under: 'Hall "1"' }], 'roll');
    expect(page).toContain('&lt;A&amp;1&gt;');
    expect(page).toContain('Hall &quot;1&quot;');
    expect(page).toContain('<svg');
  });
});
