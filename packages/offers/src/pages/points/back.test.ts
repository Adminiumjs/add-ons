import { describe, expect, it } from 'vitest';

import { backOf, dearest, endOf, nextMonth, range, suggested, tooMuch, type Rate, type Reward } from './back.ts';

const money: Rate = { by: 'money', each: 1, from: 0 };
const reward = (id: string, points: number, worth: number | null, more: Partial<Reward> = {}): Reward => ({ id, row: {}, name: id, points, thing: false, worth, app: null, active: true, gone: false, ...more });

describe('what the points give back', () => {
  it('is what a hundred spent buys of one reward', () => {
    expect(backOf(3.8, 180, money)).toBeCloseTo(2.111, 3);
    expect(backOf(5, 250, { ...money, each: 2 })).toBeCloseTo(4, 6);
    // By the order: ten orders of at least 8 for a coffee of 4 is 4 of every 80.
    expect(backOf(4, 10, { by: 'order', each: 1, from: 8 })).toBeCloseTo(5, 6);
    // The last order that is begun counts whole.
    expect(backOf(4, 10, { by: 'order', each: 3, from: 8 })).toBeCloseTo((4 / 32) * 100, 6);
  });

  it('is not said where it cannot be known', () => {
    expect(backOf(null, 100, money)).toBeNull();
    expect(backOf(5, 0, money)).toBeNull();
    expect(backOf(5, 100, { ...money, each: 0 })).toBeNull();
    // An order of any size earns: nobody knows what was spent on ten of them.
    expect(backOf(4, 10, { by: 'order', each: 1, from: 0 })).toBeNull();
  });

  it('goes by the dearest reward in use, and by none that is off, gone or without a price', () => {
    const all = [reward('a', 100, 2), reward('b', 100, 9, { active: false }), reward('c', 100, 9, { gone: true }), reward('d', 100, null), reward('e', 50, 1.5)];
    expect(dearest(all)?.id).toBe('e');
    expect(dearest([])).toBeNull();
    expect(range(all, money)).toEqual({ least: 2, most: 3 });
    expect(range(all, money, 'e')).toEqual({ least: 2, most: 2 });
    expect(range([reward('b', 1, 1, { active: false })], money)).toBeNull();
  });

  it('warns of a reward worth more than twice the next one, or a tenth of the money where it is the first', () => {
    expect(tooMuch(4.1, { most: 2 })).toBe(true);
    expect(tooMuch(4, { most: 2 })).toBe(false);
    expect(tooMuch(10.1, null)).toBe(true);
    expect(tooMuch(3, null)).toBe(false);
    expect(tooMuch(null, { most: 2 })).toBe(false);
  });

  it('proposes points that give back about what the others do, and never more', () => {
    expect(suggested(5, money, null)).toBe(250);
    expect(suggested(3.8, money, { least: 2, most: 2 })).toBe(200);
    for (const worth of [0.5, 1.2, 3.8, 5, 12, 49.9]) expect(backOf(worth, suggested(worth, money, { least: 2, most: 2 })!, money)!).toBeLessThanOrEqual(2 + 1e-9);
    expect(suggested(4, { by: 'order', each: 1, from: 0 }, null)).toBe(10);
    expect(suggested(4, { by: 'order', each: 1, from: 8 }, null)).toBe(25);
    expect(suggested(null, money, null)).toBeNull();
    expect(suggested(0, money, null)).toBeNull();
  });
});

describe('the end of points', () => {
  it('is the last day of the month, so many months on, whatever the month is long', () => {
    expect(endOf('2026-01-31', 1)).toBe('2026-02-28');
    expect(endOf('2027-12-05', 2)).toBe('2028-02-29');
    expect(endOf('2026-12-24', 36)).toBe('2029-12-31');
    expect(endOf('2026-12-24', 0)).toBeNull();
    expect(nextMonth('2026-12-24')).toBe('2027-01-01');
  });
});
