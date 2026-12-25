import { describe, expect, it } from 'vitest';

import { heardIn, lastOf, sorted } from './order-of-acts.ts';

const row = (id: number, received: string, said: string, more: Record<string, unknown> = {}) => ({ id, received_at: received, said_at: said, ...more });
const ids = (rows: { id: number }[]): number[] => sorted(rows, heardIn).map((one) => one.id);

describe('which word on a stop came last', () => {
  it('the one heard last, whatever the phone says the time was', () => {
    expect(ids([row(2, '2027-03-11T08:05:00Z', '2027-03-11T07:00:00Z'), row(1, '2027-03-11T08:00:00Z', '2027-03-11T09:00:00Z')])).toEqual([1, 2]);
  });
  it('within one second by the time of the press, though one database knows it was a blink earlier', () => {
    const [hand, again] = [{ said: '2027-03-11T07:10:00Z', id: 8 }, { said: '2027-03-11T07:12:00Z', id: 9 }];
    const beside = { stop_ref: 11 };
    // The same three acts as the three databases give them back: with parts of a second and a zone, without a zone, by the second.
    for (const heard of [['2027-03-11T08:00:01.900Z', '2027-03-11T08:00:01.200Z', '2027-03-11T08:00:01.500Z'], ['2027-03-11 08:00:01+00', '2027-03-11 08:00:01.7+00', '2027-03-11 08:00:01.1+00'], ['2027-03-11 08:00:01', '2027-03-11 08:00:01', '2027-03-11 08:00:01']] as const) {
      expect(ids([row(again.id, heard[1], again.said), row(3, heard[2], '2027-03-11T07:11:00Z', beside), row(hand.id, heard[0], hand.said)]), heard[0]).toEqual([8, 3, 9]);
    }
  });
  it('a message beside the stop comes after the hand-over of the same moment, and a higher number after a lower', () => {
    const at = '2027-03-11 08:00:01';
    expect(ids([row(1, at, at, { stop_ref: 11 }), row(9, at, at), row(8, at, at)])).toEqual([8, 9, 1]);
  });
  it('answers none where nothing was said', () => {
    expect(lastOf([], heardIn)).toBeNull();
  });
});
