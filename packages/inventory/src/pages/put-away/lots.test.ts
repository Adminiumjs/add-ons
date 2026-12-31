import { describe, expect, it } from 'vitest';

import { carried, lotsOf, sent } from './lots.ts';

const level = (id: number, over: Record<string, unknown> = {}) => ({ id, item_id: 10, item_name: 'Work gloves', batch_id: 40 + id, batch_code: `B${String(id)}`, unassigned: false, expires_on: null, spot_id: 7, spot_code: 'A-01', qty: '5.000', set_aside: '0.000', held_back: false, ...over }) as never;

describe('what can be carried', () => {
  it('names what is not put away first, then what runs out first, then by shelf', () => {
    const lots = lotsOf([level(1, { spot_code: 'B-01' }), level(2), level(3, { expires_on: '2027-02-01T00:00:00.000Z', spot_code: 'C-01' }), level(4, { spot_id: null, spot_code: null })]);
    expect(lots.map((lot) => lot.key)).toEqual(['4', '3', '2', '1']);
    expect(lots[0]).toMatchObject({ spotId: null, spot: '', batch: 'B4' });
    expect(lots[1]?.expires).toBe('2027-02-01');
  });

  it('leaves out what is set aside by its batch, and what holds nothing or less', () => {
    expect(lotsOf([level(1, { set_aside: '2.000' }), level(2, { set_aside: '5.000' }), level(3, { qty: '0.000' }), level(4, { qty: '-3.000', spot_id: null })]).map((lot) => [lot.key, lot.able, lot.aside])).toEqual([['1', 3000, 2000]]);
  });

  it('knows goods of no batch, whatever the database writes for yes', () => {
    for (const yes of [true, 1]) expect(lotsOf([level(1, { unassigned: yes, batch_code: 'none' })])[0]).toMatchObject({ batchId: '41', batch: '' });
  });
});

describe('a pallet taken to another place', () => {
  it('goes with a line for each batch on it, goods of no batch among them, and nothing for what is empty', () => {
    const lines = carried([level(1, { unassigned: true, qty: '2.500' }), level(2), level(3, { qty: '0.000' })], '9', '1', '2');
    expect(lines).toEqual([
      { item_id: '10', batch_id: '41', qty: '2.5', place_id: '1', to_place_id: '2', from_spot_id: '9', to_spot_id: '9' },
      { item_id: '10', batch_id: '42', qty: '5', place_id: '1', to_place_id: '2', from_spot_id: '9', to_spot_id: '9' },
    ]);
  });

  it('writes an amount without noughts behind it, and keeps those before the point', () => {
    expect([sent(100_000), sent(1), sent(2500), sent(10)]).toEqual(['100', '0.001', '2.5', '0.01']);
  });
});
