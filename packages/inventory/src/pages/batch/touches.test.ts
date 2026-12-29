import { describe, expect, it } from 'vitest';

import type { DataRow } from '../shared/host.ts';
import { figuresOf } from './figures.ts';
import { touches, type Facts } from './touches.ts';

/**
 * 71 jars in three places, 39 of them of one batch. In the cellar lie 21 of
 * the batch and 20 others: 4 of the batch are kept for A, 6 of whatever is
 * there for B, 18 for C, who came last.
 */
const level = (id: number, point: number, place: number, name: string, qty: string, aside: string, held: boolean): DataRow => ({ id, stock_point_id: point, place_id: place, place_name: name, qty, set_aside: aside, held_back: held });
const facts = (held = false): Facts => ({
  levels: [level(1, 10, 1, 'Cellar', '21.000', '4.000', held), level(2, 20, 2, 'Shop floor', '14.000', '0.000', held), level(3, 30, 3, 'Market van', '4.000', '0.000', held)],
  points: [
    { id: 10, on_hand: '41.000', reserved: '28.000', blocked: '0.000', blocked_aside: '0.000', available: '13.000' },
    { id: 20, on_hand: '20.000', reserved: '0.000', blocked: '0.000', blocked_aside: '0.000', available: '20.000' },
    { id: 30, on_hand: '10.000', reserved: '0.000', blocked: '0.000', blocked_aside: '0.000', available: '10.000' },
  ],
  holds: [
    { id: 1, stock_point_id: 10, level_id: 1, state: 'held', qty: '4.000', aside: true, waits: false, for_label: 'A' },
    { id: 2, stock_point_id: 10, level_id: null, state: 'held', qty: '6.000', aside: true, waits: true, for_label: 'B' },
    { id: 3, stock_point_id: 10, level_id: null, state: 'held', qty: '18.000', aside: true, waits: true, for_label: 'C' },
  ],
});

describe('what stopping a batch touches', () => {
  it('names who keeps stopped goods, who waits again and for how much, and who is covered by others', () => {
    const what = touches(facts(), { stop: true, place: null });
    expect(what.qty).toBe(39_000);
    expect(what.places).toEqual([{ place: 'Cellar', qty: 21_000 }, { place: 'Shop floor', qty: 14_000 }, { place: 'Market van', qty: 4000 }]);
    expect(what.keeps).toEqual([{ label: 'A', qty: 4000 }]);
    // 20 others are left in the cellar: B has its 6, and C the 14 that remain of its 18.
    expect(what.others).toEqual([{ label: 'B', qty: 6000 }]);
    expect(what.back).toEqual([{ label: 'C', qty: 4000 }]);
    expect([what.availableBefore, what.availableAfter]).toEqual([43_000, 12_000]);
  });

  it('takes what is kept of the stopped goods off once: 26 are left, not 22', () => {
    const { levels, points, holds } = facts();
    const without = { levels, holds: holds.slice(0, 2), points: points.map((point) => (point['id'] === 10 ? { ...point, reserved: '10.000', available: '31.000' } : point)) };
    const what = touches(without, { stop: true, place: null });
    expect(what.availableAfter).toBe(26_000);
    expect([what.back, what.keeps]).toEqual([[], [{ label: 'A', qty: 4000 }]]);
  });

  it('says of an order that waits already that it waits for more', () => {
    const { levels, points, holds } = facts();
    const what = touches({ levels, points, holds: [...holds, { id: 4, stock_point_id: 10, level_id: null, state: 'waiting', qty: '12.000', aside: true, waits: true, for_label: 'C' }] }, { stop: true, place: '1' });
    // The 14 that C keeps of its 18, and the 12 it waited for before.
    expect(what.back).toEqual([{ label: 'C', qty: 4000, more: true }]);
  });

  it('stops one place alone and leaves the rest', () => {
    const what = touches(facts(), { stop: true, place: '2' });
    expect([what.qty, what.rest, what.availableAfter]).toEqual([14_000, 25_000, 29_000]);
    expect([what.keeps, what.back]).toEqual([[], []]);
  });

  it('leaves somebody who never said they wait where they are: a person decides', () => {
    const { levels, points, holds } = facts();
    const what = touches({ levels, points, holds: holds.map((hold) => ({ ...hold, waits: false })) }, { stop: true, place: null });
    expect(what.back).toEqual([]);
    expect(what.others.map((one) => one.label)).toEqual(['C', 'B']);
  });

  it('gives what is let go to whoever waits, the oldest first', () => {
    const stopped: Facts = {
      levels: facts(true).levels,
      points: [{ id: 10, on_hand: '41.000', reserved: '24.000', blocked: '21.000', blocked_aside: '4.000', available: '0.000' }, { id: 20, on_hand: '20.000', reserved: '0.000', blocked: '14.000', blocked_aside: '0.000', available: '6.000' }, { id: 30, on_hand: '10.000', reserved: '0.000', blocked: '4.000', blocked_aside: '0.000', available: '6.000' }],
      holds: [facts().holds[0] as DataRow, { id: 3, stock_point_id: 10, level_id: null, state: 'waiting', qty: '4.000', aside: true, waits: true, for_label: 'C' }, { id: 5, stock_point_id: 10, level_id: null, state: 'waiting', qty: '20.000', aside: true, waits: true, for_label: 'D' }],
    };
    const what = touches(stopped, { stop: false, place: null });
    expect(what.gets).toEqual([{ label: 'C', qty: 4000 }, { label: 'D', qty: 13_000 }]);
    expect(what.keeps).toEqual([{ label: 'A', qty: 4000 }]);
    expect(what.availableAfter).toBe(30_000);
  });
});

describe('a batch in figures', () => {
  it('adds up what came in and where it went; goods put back come off what was sold, a move changes nothing', () => {
    expect(figuresOf({ made: 60_000, sold: -22_000, returned: 2000, written_off: -1000, moved_out: -34_000, moved_in: 34_000 })).toEqual({ came: 60_000, made: true, parts: [{ part: 'sold', qty: 20_000 }, { part: 'off', qty: 1000 }] });
  });
  it('says what counts found missing, and what they found', () => {
    expect(figuresOf({ received: 12_000, adjusted: -2000 }).parts).toEqual([{ part: 'gone', qty: 2000 }]);
    expect(figuresOf({ received: 12_000, adjusted: 1000 })).toEqual({ came: 12_000, made: false, parts: [{ part: 'found', qty: 1000 }] });
  });
});
