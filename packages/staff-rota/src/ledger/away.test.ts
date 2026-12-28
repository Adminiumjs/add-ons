/** Days off that another app says: whose they are, and never why. */
import { beforeAll, describe, expect, it } from 'vitest';

import { littleStage } from '../cases/little.ts';
import { buildServer } from '../testing/build.ts';
import { builtProvider } from '../testing/vm.ts';

beforeAll(() => buildServer());

const ask = (row: string, first: string | null = '2026-12-28', last: string | null = '2026-12-30') => ({ employee: { table: 'people_employees', row }, who: 'Mia K.', first_day: first, last_day: last, first_part: 'full', last_part: 'am' }) as never;
const from = (row: string) => ({ table: 'people_leave_requests', row });

describe('somebody is away', () => {
  it('at every place they work at, with the days and nothing else', async () => {
    const stage = littleStage(builtProvider());
    await stage.person('Mia', ['A', 'B']);
    Object.assign(stage.all('people')[0]!, { source_table: 'people_employees', source_row: '7' });
    expect(stage.post('days', 'away', 'leave', 'post', from('1'), ask('7')).refused).toBeNull();
    expect(stage.all('away').map((row) => [row['member_id'], row['first_day'], row['last_day'], row['last_part'], row['who'], row['state']])).toEqual([[1, '2026-12-28', '2026-12-30', 'am', null, 'active'], [2, '2026-12-28', '2026-12-30', 'am', null, 'active']]);
    expect(stage.post('days', 'away', 'leave', 'reverse', from('1'), ask('7')).refused).toBeNull();
    expect(stage.all('away').map((row) => row['state'])).toEqual(['withdrawn', 'withdrawn']);
  });

  it('is kept with the name that was given while nobody here is linked, and somebody says who it is', async () => {
    const stage = littleStage(builtProvider());
    await stage.person('Mia');
    stage.post('days', 'away', 'leave', 'post', from('2'), ask('8'));
    expect(stage.all('away').map((row) => [row['member_id'], row['who'], row['person_row']])).toEqual([[null, 'Mia K.', '8']]);
  });

  it('never without days, and never backwards', () => {
    const stage = littleStage(builtProvider());
    for (const [first, last] of [[null, '2026-12-30'], ['2026-12-28', null], ['2026-12-30', '2026-12-28']] as const) expect(stage.post('days', 'away', 'leave', 'post', from('3'), ask('7', first, last)).refused).toBe('not-valid');
    expect(stage.all('away')).toEqual([]);
  });
});
