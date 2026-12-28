/** Every worked example, in the order the actions were built. */
import { ASIDE_CASES } from './aside.ts';
import { CORE_CASES } from './core.ts';
import { MADE_CASES } from './made.ts';
import { STOCK_CASES } from './stock.ts';
import type { Case } from './world.ts';

/** Every movement names the paper it was written for, in every example alike: said once here. */
const withPaper = (one: Case): Case => {
  const { table: source_table, row: source_row } = one.input.source;
  const rows = one.expect.rows?.map((row) => (row.op === 'insert' && row.table === 'movements' ? { ...row, values: { ...row.values, source_table, source_row } } : row));
  return rows === undefined ? one : { ...one, expect: { ...one.expect, rows } };
};

export const CASES: Case[] = [...CORE_CASES, ...STOCK_CASES, ...ASIDE_CASES, ...MADE_CASES].map(withPaper);
export type { Case } from './world.ts';
