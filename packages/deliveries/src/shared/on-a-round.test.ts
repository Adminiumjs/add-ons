import { describe, expect, it } from 'vitest';

import { comesOff, moveTo, putOn, takeOff } from './on-a-round.ts';

const NOW = '2027-03-04T09:20:00.000Z';
describe('putting a stop on a round, and taking it off', () => {
  it('is one save while the round is put together, and tells the customer where it was let out already', () => {
    expect(putOn({ id: 3, state: 'planning' }, 4, NOW)).toEqual([{ run_id: 3, position: 4, comes_at: null, again_said: null, state: 'planned' }]);
    expect(putOn({ id: 3, state: 'ready' }, 4, NOW)).toEqual([{ run_id: 3, position: 4, comes_at: null, again_said: null, state: 'planned', released_at: NOW }]);
  });
  it('is two saves on a round that is running: the round first, then the state', () => {
    expect(putOn({ id: 3, state: 'out' }, 4, NOW)).toEqual([{ run_id: 3, position: 4, comes_at: null, again_said: null }, { state: 'planned', released_at: NOW, loaded_at: NOW, left_news_at: NOW }]);
  });
  it('takes the state back before the round, and leaves nothing of the round behind', () => {
    const [first, second] = takeOff({ state: 'planned', from: null, to: null }, { wanted_day: '2027-03-05' });
    expect(first).toEqual({ state: 'waiting' });
    expect(second).toEqual({ run_id: null, position: null, comes_at: null, released_at: null, loaded_at: null, left_news_at: null, before: null, on_way_said_at: null, told_delivered: false, ended_at: null, outcome: null, ended_how: null, left_note: null, wanted_day: '2027-03-05' });
    expect(takeOff({ state: 'waiting', from: null, to: null })).toHaveLength(1);
    const window = { from: Date.parse('2027-03-04T10:00:00Z'), to: Date.parse('2027-03-04T12:00:00Z') };
    // No window is left standing for a day nobody comes on; what it was is kept.
    expect(takeOff({ state: 'waiting', ...window })[0]).toMatchObject({ window_from: null, window_to: null, kept_from: '2027-03-04T10:00:00.000Z', kept_to: '2027-03-04T12:00:00.000Z' });
    const there = { window_from: '2027-03-05T10:00:00.000Z', window_to: '2027-03-05T12:00:00.000Z' };
    expect(takeOff({ state: 'waiting', ...window }, there)[0]).toMatchObject(there);
    const moved = moveTo({ state: 'planned', ...window }, { id: 4, state: 'out' }, 1, NOW, there);
    expect(moved).toHaveLength(4);
    expect(moved[2]).toMatchObject({ run_id: 4, ...there });
  });
  it('never takes one the van is out with, unless it could not be delivered', () => {
    expect([comesOff('planned', 'ready'), comesOff('planned', 'out'), comesOff('on_way', 'out'), comesOff('on_way', 'closed'), comesOff('failed', 'out'), comesOff('delivered', 'done')]).toEqual([true, false, false, true, true, false]);
  });
});
