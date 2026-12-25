import type { PostingInput } from '@adminium/add-on-contracts';
import { describe, expect, it } from 'vitest';

import { rows } from './index.ts';

const line = (id: number, person: number, from: string, to: string) => ({ id, ask_id: 1, place_id: 1, member_id: person, person_id: person, day: '2027-06-14', starts_at: from, ends_at: to });
const shift = (id: number, person: number, place: number, from: string, to: string) => ({ id, place_id: place, person_id: person, state: 'assigned', starts_at: from, ends_at: to });
const at = (time: string): string => `2027-06-14T${time}:00.000Z`;
const ask = (lines: ReturnType<typeof line>[], shifts: ReturnType<typeof shift>[], mode = 'dry') => rows({ mode, ledger: 'days', action: 'busy', phase: 'post', lines: lines.map((one) => ({ line: String(one.id), inputs: {} })), reads: { lines, shifts } } as unknown as PostingInput);

describe('already busy', () => {
  const there = shift(7, 2, 9, at('10:00'), at('12:00'));
  it('marks who has a shift at another place then: not before it, not after it, nobody else', () => {
    const lines = [line(1, 2, at('11:00'), at('14:00')), line(2, 2, at('12:00'), at('14:00')), line(3, 2, at('08:00'), at('10:00')), line(4, 3, at('11:00'), at('14:00'))];
    expect(ask(lines, [there])).toEqual({ rows: [], notes: [{ line: '1', note: 'to-check' }] });
  });
  it('says nothing of the place that asks: that is on the screen already', () => {
    expect(ask([line(1, 2, at('11:00'), at('14:00'))], [{ ...there, place_id: 1 }]).notes).toEqual([]);
  });
  it('compares moments that come without a zone, and leaves out what cannot be read', () => {
    const plain = (time: string): string => `2027-06-14 ${time}:00`;
    expect(ask([line(1, 2, plain('11:00'), plain('14:00')), line(2, 2, 'soon', plain('14:00'))], [shift(7, 2, 9, plain('10:00'), plain('12:00')), shift(8, 2, 9, '', '')]).notes).toEqual([{ line: '1', note: 'to-check' }]);
  });
  it('is only ever tried: a save is refused', () => {
    for (const mode of ['save', 'peek']) expect(ask([line(1, 2, at('11:00'), at('14:00'))], [there], mode)).toEqual({ rows: [], refusals: [{ line: '1', reason: 'not-valid' }] });
  });
});
