/**
 * WHAT STOPPING A BATCH TOUCHES, SAID BEFORE IT IS DONE.
 *
 * The save works it all out again, on the rows as they are then; this is the
 * same rule over what the page has read, so a person sees whose order it hits
 * before the tap. Stock point by stock point:
 *
 * - what is stopped is no longer available, but for what was kept of these
 *   very goods, which was not available before either;
 * - an order that named this batch keeps its goods, stopped;
 * - an order that named none, and waits, gives way where the rest no longer
 *   covers everybody: the youngest first;
 * - let go again, whoever waits is served, the oldest first.
 */
import { milli, text, yes } from '../shared/amounts.ts';
import type { DataRow } from '../shared/host.ts';

/** The rows it is worked out of, as the page read them. */
export interface Facts {
  /** The batch's own levels, every place. */
  levels: readonly DataRow[];
  /** The stock points of the item, every place. */
  points: readonly DataRow[];
  /** What is set aside of the item, or waited for, at those points. */
  holds: readonly DataRow[];
}

export interface For {
  label: string;
  qty: number;
  /** It waits for some already: this comes on top. */
  more?: true;
}

export interface Touches {
  /** Where goods change, and how many. */
  places: { place: string; qty: number }[];
  qty: number;
  /** Of the batch, elsewhere: they stay as they are. */
  rest: number;
  /** Of the item, all places together. */
  availableBefore: number;
  availableAfter: number;
  /** Orders that named this batch. */
  keeps: For[];
  /** Orders that wait again. */
  back: For[];
  /** Orders that have what they waited for. */
  gets: For[];
  /** Orders that stay covered by other goods of the item. */
  others: For[];
}

const WAITS = ['waiting', 'ordered'];

/** One entry an order, whatever number of rows it is kept in. */
function together(list: readonly For[]): For[] {
  const out = new Map<string, number>();
  for (const { label, qty } of list) out.set(label, (out.get(label) ?? 0) + qty);
  return [...out].filter(([, qty]) => qty > 0).map(([label, qty]) => ({ label, qty }));
}

export function touches({ levels, points, holds }: Facts, act: { stop: boolean; place: string | null }): Touches {
  const all = levels.filter((level) => milli(level['qty']) > 0);
  const hit = all.filter((level) => (act.place === null || text(level['place_id']) === act.place) && yes(level['held_back']) !== act.stop);
  const qtyOf = (rows: readonly DataRow[]): number => rows.reduce((sum, row) => sum + milli(row['qty']), 0);
  const availableBefore = points.reduce((sum, point) => sum + milli(point['available']), 0);
  let availableAfter = availableBefore;
  const keeps: For[] = [];
  const back: For[] = [];
  const gets: For[] = [];
  const others: For[] = [];
  /** The orders that wait before the act, in any place. */
  const waited = new Set<string>();
  const name = (hold: DataRow): string => text(hold['for_label']);
  for (const point of points) {
    const here = hit.filter((level) => text(level['stock_point_id']) === text(point['id']));
    if (here.length === 0) continue;
    const moved = qtyOf(here);
    // Kept of these very goods: those were not available before either.
    const own = here.reduce((sum, level) => sum + Math.min(milli(level['qty']), milli(level['set_aside'])), 0);
    const mine = holds.filter((hold) => text(hold['stock_point_id']) === text(point['id']) && yes(hold['aside'])).sort((a, b) => Number(a['id']) - Number(b['id']));
    const held = mine.filter((hold) => text(hold['state']) === 'held');
    const ids = new Set(here.map((level) => text(level['id'])));
    for (const hold of held) if (ids.has(text(hold['level_id']))) keeps.push({ label: name(hold), qty: milli(hold['qty']) });
    const loose = held.filter((hold) => text(hold['level_id']) === '');
    const missing = mine.filter((hold) => WAITS.includes(text(hold['state']))).map((hold) => ({ id: Number(hold['id']), label: name(hold), qty: milli(hold['qty']), was: milli(hold['qty']) }));
    for (const one of missing) waited.add(one.label);
    let available = milli(point['available']) + (act.stop ? own - moved : moved - own);
    if (act.stop) {
      let lack = milli(point['reserved']) - (milli(point['blocked_aside']) + own) - (milli(point['on_hand']) - milli(point['blocked']) - moved);
      for (const hold of [...loose].reverse()) {
        const qty = milli(hold['qty']);
        // One that never said it waits stays as it is: a person decides.
        if (lack <= 0 || !yes(hold['waits'])) {
          others.push({ label: name(hold), qty });
          continue;
        }
        lack -= qty;
        available += qty;
        missing.push({ id: Number(hold['id']), label: name(hold), qty, was: 0 });
      }
    }
    // What is left goes to whoever waits, oldest first, in the same save.
    for (const one of missing.sort((a, b) => a.id - b.id)) {
      const give = Math.min(Math.max(0, available), one.qty);
      available -= give;
      one.qty -= give;
      if (one.qty > one.was) back.push({ label: one.label, qty: one.qty - one.was });
      else if (one.qty < one.was) gets.push({ label: one.label, qty: one.was - one.qty });
      else if (one.was === 0) others.push({ label: one.label, qty: give });
    }
    availableAfter += available - milli(point['available']);
  }
  return {
    // A place is named once, on however many shelves it lies there.
    places: [...new Set(hit.map((level) => text(level['place_name'])))].map((place) => ({ place, qty: qtyOf(hit.filter((level) => text(level['place_name']) === place)) })),
    qty: qtyOf(hit),
    rest: qtyOf(all) - qtyOf(hit),
    availableBefore,
    availableAfter,
    keeps: together(keeps),
    back: together(back).map((one) => (one.label !== '' && waited.has(one.label) ? { ...one, more: true as const } : one)),
    gets: together(gets),
    others: together(others),
  };
}
