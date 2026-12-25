/** A phone for the page tests: whose it is, whether anything gets through, and what Adminium does with a press. */
import dataKit from '@adminium/add-on-contracts/runtime/data';

import { Refused, seed, world } from '../../testing/host.tsx';

type Row = Record<string, unknown>;
export const phone = {
  person: 'u-tom',
  /** `lost`: it is saved, and the answer never comes. */
  line: 'on' as 'on' | 'off' | 'lost',
  refuse: null as null | string,
  sends: [] as { table: string; key: string; values: Row }[],
  tapped: ((_row: Row) => undefined) as (row: Row) => void,
};
export function resetPhone(): void {
  Object.assign(phone, { person: 'u-tom', line: 'on', refuse: null, sends: [], tapped: () => undefined });
}

const session = {
  connectionId: 'c1',
  now: () => new Date(),
  create: async (table: string, values: Row, key: string) => {
    if (phone.line === 'off') return { state: 'unknown' as const };
    phone.sends.push({ table, key, values });
    const had = (world.tables[table] ?? []).find((row) => row['sent_key'] === key);
    if (had !== undefined) return { state: 'saved' as const, row: had };
    if (phone.refuse !== null) return { state: 'refused' as const, error: { status: 409, code: phone.refuse, message: '' } };
    const row = { id: (world.nextId += 1), created_at: new Date().toISOString(), ...(table === 'requests' ? { state: 'asked' } : {}), ...values, sent_key: key } as Row;
    Object.assign(row, world.decide(table, { ...row } as never));
    const other = (world.tables['shifts'] ?? []).find((one) => String(one['id']) === String(values['other_shift_id']));
    if (table === 'requests') Object.assign(row, { to_member: other?.['member_id'] ?? null, begins_at: (world.tables['shifts'] ?? []).find((one) => String(one['id']) === String(values['shift_id']))?.['starts_at'] });
    seed(table, [...(world.tables[table] ?? []), row] as never);
    if (table === 'taps') phone.tapped(row);
    if (phone.line === 'lost') return { state: 'unknown' as const };
    return { state: 'saved' as const, row };
  },
  list: async (table: string, options: { where?: { column: string; value: unknown } }) => {
    if (phone.line === 'off') throw new TypeError('no line');
    return { rows: (world.tables[table] ?? []).filter((row) => options.where === undefined || String(row[options.where.column]) === String(options.where.value)) };
  },
  get: async () => null,
  update: async () => ({ state: 'unknown' }),
  act: async () => ({ state: 'unknown' }),
  call: async () => ({ state: 'unknown' }),
};
Object.assign(dataKit as object, {
  useQueueSession: () => ({ ...session, storeName: `adminium-queue:add-on.staff-rota:c1:${phone.person}` }),
});
export { Refused };
