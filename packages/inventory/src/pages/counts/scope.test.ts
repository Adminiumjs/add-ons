import { describe, expect, it } from 'vitest';

import type { DataFilter, DataRow, Reads } from '../shared/host.ts';
import { levelsInScope } from './scope.ts';

const LEVELS: DataRow[] = [
  { id: 1, place_id: 1, item_name: 'Tea lights', unassigned: false, qty: '4.000', spot_id: 7, lies_in_id: null, batch_id: 41 },
  { id: 2, place_id: 1, item_name: 'Gloves', unassigned: true, qty: '9.000', spot_id: 8, lies_in_id: 7, batch_id: 42 },
  { id: 3, place_id: 1, item_name: 'Gloves', unassigned: false, qty: '0.000', spot_id: 7, lies_in_id: null, batch_id: 43 },
  { id: 4, place_id: 1, item_name: 'Oil', unassigned: false, qty: '6.000', spot_id: 9, lies_in_id: null, batch_id: 41 },
  { id: 5, place_id: 1, item_name: 'Oil', unassigned: true, qty: '-2.000', spot_id: null, lies_in_id: null, batch_id: 44 },
];
const SPOTS: DataRow[] = [{ id: 7, place_id: 1, area: 'Hall A' }, { id: 9, place_id: 1, area: 'Hall B' }];

const reads = (): Reads =>
  ({
    list: async (table: string, ask: { filter?: readonly DataFilter[] }) => ({
      rows: (table === 'levels' ? LEVELS : SPOTS).filter((row) => (ask.filter ?? []).every((one) => (one.op === 'in' ? (one.value as unknown[]).map(String).includes(String(row[one.column])) : String(row[one.column]) === String(one.value)))),
      hasMore: false,
    }),
  }) as unknown as Reads;

describe('what a count of a part of the place starts with', () => {
  it('one shelf: what lies on it and on the pallets that stand on it, each once, and nothing that is empty', async () => {
    expect(await levelsInScope(reads(), { placeId: '1', scope: 'shelf', spotId: '7' })).toEqual(['2', '1']);
  });

  it('one area: every shelf of it', async () => {
    expect(await levelsInScope(reads(), { placeId: '1', scope: 'area', area: 'Hall B' })).toEqual(['4']);
    expect(await levelsInScope(reads(), { placeId: '1', scope: 'area', area: 'Hall C' })).toEqual([]);
  });

  it('one batch: wherever it lies', async () => {
    expect(await levelsInScope(reads(), { placeId: '1', scope: 'batch', batchId: '41' })).toEqual(['4', '1']);
  });

  it('the whole place: what is not put away too, also where it is below nothing', async () => {
    expect(await levelsInScope(reads(), { placeId: '1', scope: 'all' })).toEqual(['2', '3', '4', '5', '1']);
  });
});
