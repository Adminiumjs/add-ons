/** Every worked example, in the order the actions were built. */
import { ASIDE_CASES } from './aside.ts';
import { CORE_CASES } from './core.ts';
import { MADE_CASES } from './made.ts';
import { STOCK_CASES } from './stock.ts';
import type { Case } from './world.ts';

export const CASES: Case[] = [...CORE_CASES, ...STOCK_CASES, ...ASIDE_CASES, ...MADE_CASES];
export type { Case } from './world.ts';
