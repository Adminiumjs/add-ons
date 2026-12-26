import { describe, expect, it } from 'vitest';

import type { DataFilter, DataRow } from '../shared/host.ts';
import { listOf } from './ports.ts';

const members = Array.from({ length: 200 }, (_, i) => String(i + 1));
const open: DataFilter = { column: 'state', op: 'eq', value: 'open' };
const reader = () => {
  const asked: (readonly DataFilter[])[] = [];
  const list = async (_table: string, filter: readonly DataFilter[] = []): Promise<readonly DataRow[]> => {
    asked.push(filter);
    const some = filter.find((one) => one.op === 'in')?.value as readonly number[] | undefined;
    return members.filter((id) => some === undefined || some.includes(Number(id))).map((id) => ({ id: Number(id), member_id: Number(id) }));
  };
  return { asked, list };
};
const whose = (rows: readonly DataRow[]): string[] => rows.map((row) => String(row['member_id']));

describe('the rows of many people', () => {
  it('nearly everybody is asked about in one question, and nobody else is handed on', async () => {
    const ports = reader();
    const some = members.slice(0, 190);
    expect(whose(await listOf(ports, members.length, 'sheets', some, [open]))).toEqual(some);
    expect(ports.asked).toEqual([[open]]);
  });

  it('a few of a large house are asked about by name', async () => {
    const ports = reader();
    const some = members.slice(0, 100);
    expect(whose(await listOf(ports, members.length, 'sheets', some, [open]))).toEqual(some);
    expect(ports.asked.map((filter) => filter.map((one) => one.op))).toEqual([['in', 'eq'], ['in', 'eq']]);
    expect(await listOf(ports, members.length, 'sheets', [], [open])).toEqual([]);
  });
});
