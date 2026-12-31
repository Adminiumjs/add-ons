/** Every worked example, in the order the actions were built. */
import { ASIDE_CASES } from './aside.ts';
import { CORE_CASES } from './core.ts';
import { MADE_CASES } from './made.ts';
import { SHELF_CASES } from './shelves.ts';
import { STOCK_CASES } from './stock.ts';
import type { Case } from './world.ts';

/** Which paper a movement names, said once here: Inventory's own always; of an app its name, and its row only where the example says so itself. */
const withPaper = (one: Case): Case => {
  const { source } = one.input;
  const paper = source.table.startsWith('inventory:') ? { by_app: null, source_table: source.table, source_row: source.row } : { by_app: source.table.split(':')[0]!, source_table: null, source_row: null };
  /** A hold always keeps its row where only this code finds it; the stockroom's own columns are the example's to say. */
  const kept = (values: Record<string, unknown>) => (values['aside'] === true ? { by_app: null, held_table: values['source_table'], held_row: values['source_row'], ...values } : values);
  const rows = one.expect.rows?.map((row) => {
    if (row.op !== 'insert') return row;
    if (row.table === 'movements') return { ...row, values: { ...paper, ...row.values } };
    return row.table === 'reservations' ? { ...row, values: kept(row.values) as typeof row.values } : row;
  });
  return rows === undefined ? one : { ...one, expect: { ...one.expect, rows } };
};

export const CASES: Case[] = [...CORE_CASES, ...STOCK_CASES, ...ASIDE_CASES, ...MADE_CASES, ...SHELF_CASES].map(withPaper);
export type { Case } from './world.ts';
