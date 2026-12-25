/** Making the file: only of what was looked at, all of it, and never half of it. */
import { beforeEach, describe, expect, it } from 'vitest';

import type { DataFilter, DataRow } from '../shared/host.ts';
import { openFull } from '../../cases/bakery-page.ts';
import { BAKERY_NOW, type Bakery } from '../../cases/bakery.ts';
import { addAll, loadPay, makeFile, monthAround, Moved, Unsound } from './pay.ts';
import type { FilePorts, Values } from './ports.ts';

let bakery: Bakery;
let files: Record<string, string>;
const meets = (row: DataRow, { column, op, value }: DataFilter): boolean => {
  const held = String(row[column] ?? '');
  if (op === 'in') return (value as readonly unknown[]).map(String).includes(held);
  if (op === 'gte') return held.slice(0, 10) >= String(value);
  if (op === 'lte') return held.slice(0, 10) <= String(value);
  return held === String(value);
};
const ports = (): FilePorts => ({
  list: async (table, filter = []) => (bakery.tables[table] as DataRow[]).filter((row) => filter.every((one) => meets(row, one))),
  createFile: async (values, lines) => {
    const row = { id: bakery.tables['exports']!.length + 1, file: null, created_at: new Date(BAKERY_NOW).toISOString(), by_id: 'u-selin', ...values };
    bakery.tables['exports']!.push(row);
    await add(lines.map((line) => ({ ...line, export_id: row.id })));
    return row as DataRow;
  },
  addLines: async (lines) => (await add(lines), []),
  keepFile: async (id, name, text) => {
    files[name] = text;
    bakery.tables['exports']!.find((row) => String(row['id']) === id)!['file'] = `ref ${id}`;
  },
  addressOf: async () => null,
});
const add = async (lines: readonly Values[]): Promise<void> => {
  for (const line of lines) bakery.tables['export_lines']!.push({ id: bakery.tables['export_lines']!.length + 1, member_id: bakery.tables['stints']!.find((row) => row['id'] === line['stint_id'])!['member_id'], ...line });
};
const write = (): { name: string; text: string } => ({ name: 'hours.csv', text: 'x' });
const MAY = { from: '2027-05-01', to: '2027-05-31', placeId: null };

beforeEach(async () => {
  bakery = await openFull();
  files = {};
  for (const name of ['Olga P.', 'Jon P.']) Object.assign(bakery.sheet(name, '2027-05-31'), { state: 'approved', approved_by: 'u-lena', approved_at: new Date(BAKERY_NOW).toISOString() });
});

describe('the pay file of a month', () => {
  it('has everybody’s approved hours, and keeps each line it sent', async () => {
    const read = await loadPay(ports(), MAY, BAKERY_NOW, true);
    expect([read.pay.people, read.pay.minutes, read.pay.open]).toEqual([2, 360 + 447, []]);
    expect([...read.people.names.values()].find((one) => one.name === 'Olga Petrova')?.staffNumber).toBe('107');
    await makeFile(ports(), MAY, read, BAKERY_NOW, true, write);
    expect(bakery.tables['exports']![0]).toMatchObject({ people: 2, minutes: 807, left_out: 0, file: 'ref 1' });
    expect(bakery.tables['export_lines']!.reduce((all, row) => all + Number(row['minutes']), 0)).toBe(807);
    // Made once more, nothing has changed, and it takes the place of the first.
    const second = await loadPay(ports(), MAY, BAKERY_NOW, true);
    expect([second.pay.changes.length, second.pay.replaces?.id]).toEqual([0, '1']);
  });

  it('is not made of figures that are others by now', async () => {
    const read = await loadPay(ports(), MAY, BAKERY_NOW, true);
    Object.assign(bakery.stay('Jon P.', '2027-05-31'), { minutes: 480 });
    Object.assign(bakery.sheet('Jon P.', '2027-05-31'), { minutes: 480 });
    await expect(makeFile(ports(), MAY, read, BAKERY_NOW, true, write)).rejects.toBeInstanceOf(Moved);
    expect(bakery.tables['exports']).toEqual([]);
  });

  it('is not made of a week that contradicts its own stays', async () => {
    Object.assign(bakery.sheet('Jon P.', '2027-05-31'), { minutes: 480 });
    const read = await loadPay(ports(), MAY, BAKERY_NOW, true);
    await expect(makeFile(ports(), MAY, read, BAKERY_NOW, true, write)).rejects.toBeInstanceOf(Unsound);
  });

  it('of two people who make it at once the second is told to look again', async () => {
    const [mine, theirs] = [await loadPay(ports(), MAY, BAKERY_NOW, true), await loadPay(ports(), MAY, BAKERY_NOW, false)];
    await makeFile(ports(), MAY, mine, BAKERY_NOW, true, write);
    await expect(makeFile(ports(), MAY, theirs, BAKERY_NOW, false, write)).rejects.toBeInstanceOf(Moved);
  });
});

describe('lines there was no time for', () => {
  const lines = Array.from({ length: 1100 }, (_, index): Values => ({ stint_id: index }));

  it('go once more, each kept a single time', async () => {
    const kept: Values[] = [];
    const calls: number[] = [];
    await addAll({ addLines: async (part) => (calls.push(part.length), kept.push(...part.slice(0, 300)), part.slice(300)) }, lines);
    expect(kept).toEqual(lines);
    expect(Math.max(...calls)).toBe(500);
  });

  it('end it where none is kept any more', async () => {
    await expect(addAll({ addLines: async (part) => part }, lines)).rejects.toThrow();
  });
});

it('months, over the turn of a year', () => {
  expect([monthAround('2027-01-15', -1), monthAround('2027-01-31', 0), monthAround('2028-03-31', -1)]).toEqual([{ from: '2026-12-01', to: '2026-12-31' }, { from: '2027-01-01', to: '2027-01-31' }, { from: '2028-02-01', to: '2028-02-29' }]);
});
