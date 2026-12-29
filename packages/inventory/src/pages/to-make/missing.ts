/** What is missing of a made item in one place: up to its reorder level, and for whoever waits there. */
import type { DataRow } from '../shared/host.ts';
import { milli, text } from '../shared/amounts.ts';

export const missing = (point: DataRow): number => Math.max(0, milli(point['reorder_level']) - Math.max(0, milli(point['available']))) + milli(point['to_order']);

/** The two questions' answers as one list, each point once: the names in order. */
export function together(...lists: (readonly DataRow[])[]): DataRow[] {
  const out = new Map<string, DataRow>();
  for (const row of lists.flat()) out.set(text(row['id']), row);
  return [...out.values()].sort((a, b) => text(a['item_name']).localeCompare(text(b['item_name'])) || Number(a['id']) - Number(b['id']));
}

export interface Got {
  label: string;
  qty: number;
}

/**
 * Who has what is added at once: whoever waits in that place, the oldest
 * first, as the save does it. `available` below nothing is made up first.
 */
export function whoGets(qty: number, available: number, waiting: readonly DataRow[]): { got: Got[]; rest: number } {
  let spare = Math.max(0, qty + Math.min(0, available));
  const got = new Map<string, number>();
  for (const hold of [...waiting].sort((a, b) => Number(a['id']) - Number(b['id']))) {
    const give = Math.min(spare, milli(hold['qty']));
    if (give <= 0) continue;
    spare -= give;
    got.set(text(hold['for_label']), (got.get(text(hold['for_label'])) ?? 0) + give);
  }
  return { got: [...got].map(([label, amount]) => ({ label, qty: amount })), rest: spare };
}
