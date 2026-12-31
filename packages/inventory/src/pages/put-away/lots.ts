/**
 * WHERE A THING LIES IN ONE PLACE, AS LOTS A PERSON CAN CARRY.
 *
 * One lot is one batch on one shelf. What is set aside from it by its batch
 * stays where it is, so a lot counts what is left beside that. Goods that are
 * not put away come first: they are what the page is mostly opened for.
 */
import type { DataRow } from '../shared/host.ts';
import { milli, text, yes } from '../shared/amounts.ts';

export const LEVEL_COLUMNS = ['id', 'item_id', 'item_name', 'batch_id', 'batch_code', 'unassigned', 'expires_on', 'spot_id', 'spot_code', 'lies_in_id', 'qty', 'set_aside', 'held_back'] as const;

export interface Lot {
  key: string;
  itemId: string;
  itemName: string;
  /** The key of its batch. Goods of no batch have one as well, the batch nobody has named: said outright, or a move would take of whatever batch lies there. */
  batchId: string;
  batch: string;
  expires: string;
  /** Null: not put away yet. */
  spotId: string | null;
  spot: string;
  /** Thousandths that can be carried away. */
  able: number;
  aside: number;
  stopped: boolean;
}

export function lotOf(level: DataRow): Lot {
  const loose = yes(level['unassigned']);
  const qty = milli(level['qty']);
  const aside = Math.max(0, milli(level['set_aside']));
  const spotId = text(level['spot_id']);
  return {
    key: text(level['id']),
    itemId: text(level['item_id']),
    itemName: text(level['item_name']),
    batchId: text(level['batch_id']),
    batch: loose ? '' : text(level['batch_code']),
    expires: text(level['expires_on']).slice(0, 10),
    spotId: spotId === '' ? null : spotId,
    spot: text(level['spot_code']),
    able: Math.max(0, qty - aside),
    aside,
    stopped: yes(level['held_back']),
  };
}

/** The lots with something to carry: what is not put away first, then by date, then by shelf. */
export function lotsOf(levels: readonly DataRow[]): Lot[] {
  return levels
    .map(lotOf)
    .filter((lot) => lot.able > 0)
    .sort((a, b) => Number(a.spotId !== null) - Number(b.spotId !== null) || (a.expires || '9').localeCompare(b.expires || '9') || a.spot.localeCompare(b.spot) || Number(a.key) - Number(b.key));
}

/** An amount in thousandths as it is sent: text with a point, and no noughts behind it. */
export const sent = (thousandths: number): string => (thousandths / 1000).toFixed(3).replace(/\.?0+$/, '');

/**
 * The lines that carry a pallet's goods to another place: one for each batch
 * on it, all of it, and one for what has no batch. Adminium refuses the move
 * when they are not exactly what lies on it by then.
 */
export function carried(levels: readonly DataRow[], palletId: string, from: string, to: string): Record<string, string | null>[] {
  return levels
    .filter((level) => milli(level['qty']) > 0)
    .sort((a, b) => Number(a['id']) - Number(b['id']))
    .map((level) => ({ item_id: text(level['item_id']), batch_id: text(level['batch_id']), qty: sent(milli(level['qty'])), place_id: from, to_place_id: to, from_spot_id: palletId, to_spot_id: palletId }));
}
