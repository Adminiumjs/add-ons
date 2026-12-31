/**
 * WHICH BATCH GOES FIRST.
 *
 * The earliest expiry first: real batches that have not expired, soonest
 * first (one with no date last), then the batch nobody has named. Of two with
 * the same date, the shelf marked "take from here first", then the shelves in
 * the order they are walked, and last what is not put away yet. A batch
 * past its date is never picked by itself; a person may still name it. Nor is
 * a stopped one, which is on hand and nobody's to sell.
 */

import { type Book, blank, type Level, NO_SPOT, type Point, same, yes } from './book.ts';
import { max, min } from './decimal.ts';

export interface Take {
  level: Level;
  amount: bigint;
}

export interface Picked {
  takes: Take[];
  /** What the levels could not give. */
  shortfall: bigint;
  /** Why: stock that is past its date was passed over, or there was simply not enough. */
  cause: 'stock' | 'expired';
  /** Whether the batch a person named is past its date. */
  namedExpired: boolean;
}

const expiryOf = (level: Level): string | null => {
  const value = level.row === null ? level.expires : level.row['expires_on'];
  return value === null || value === undefined || value === '' ? null : String(value).slice(0, 10);
};

/** Whether a level's batch is past its date on the day of the call. */
export const expired = (level: Level, today: string): boolean => {
  const expires = expiryOf(level);
  return expires !== null && expires < today;
};

/** What a level's shelf says, as the level carries it; a level this answer adds asks the shelf itself. */
const shelfOf = (level: Level, copy: string, column: string): unknown => (level.row === null ? level.shelf?.[column] : level.row[copy]);

/** Shelves to be emptied first, then the others, and last what is not put away; each in the order they are walked. */
export function byShelf(a: Level, b: Level): number {
  const rank = (level: Level): number => (level.spot === NO_SPOT ? 2 : yes(shelfOf(level, 'spot_first', 'first')) ? 0 : 1);
  const walk = (level: Level): number => {
    const value = shelfOf(level, 'spot_walk', 'walk');
    return blank(value) ? Number.MAX_SAFE_INTEGER : Number(value);
  };
  return rank(a) - rank(b) || walk(a) - walk(b);
}

export interface PickFrom {
  /** The one batch meant. */
  batch?: unknown;
  /** Stock past its date is taken as well. */
  anyDate?: boolean;
  /** Only what lies on this shelf (`NO_SPOT`: what is not put away). */
  spot?: string | null;
  /** Of a batch named, only what is set aside for nobody. */
  loose?: boolean;
  /** The levels that hold what is set aside for whoever takes: theirs first. */
  own?: ReadonlyMap<string, bigint>;
}

/** The levels a take would use, in order. */
export function order(book: Book, point: Point, today: string, options: PickFrom = {}): Level[] {
  const lies = (level: Level): boolean => options.spot === undefined || options.spot === null || level.spot === options.spot;
  const mine = (level: Level): number => ((options.own?.get(level.key) ?? 0n) > 0n ? 0 : 1);
  if (options.batch !== undefined && options.batch !== null)
    return book
      .levelsOf(point)
      .filter((level) => same(level.batch, options.batch) && lies(level) && book.left(level, options.loose !== true) > 0n)
      .sort((a, b) => mine(a) - mine(b) || byShelf(a, b));
  const stocked = book.levelsOf(point).filter((level) => lies(level) && book.pickable(level) > 0n);
  const real = stocked
    .filter((level) => !level.unassigned && (options.anyDate === true || !expired(level, today)))
    .sort((a, b) => {
      const [x, y] = [expiryOf(a), expiryOf(b)];
      if (x !== y) return x === null ? 1 : y === null ? -1 : x < y ? -1 : 1;
      return byShelf(a, b) || Number(a.batch) - Number(b.batch);
    });
  return [...real, ...stocked.filter((level) => level.unassigned).sort(byShelf)];
}

/**
 * What taking an amount from a stock point's levels would use, in order, and
 * what could not be had. Nothing is recorded here: the movement that takes
 * it is what counts it.
 */
export function pick(book: Book, point: Point, amount: bigint, today: string, options: PickFrom = {}): Picked {
  const takes: Take[] = [];
  let remaining = amount;
  const byName = options.batch !== undefined && options.batch !== null;
  const levels = order(book, point, today, options);
  for (const level of levels) {
    if (remaining <= 0n) break;
    // Of a batch named, first what is set aside for nobody, or for whoever takes: another shelf may hold enough of it.
    const part = min(max(0n, book.left(level) + (byName ? (options.own?.get(level.key) ?? 0n) : 0n)), remaining);
    if (part <= 0n) continue;
    takes.push({ level, amount: part });
    remaining -= part;
  }
  // Whoever names a batch means it: what is set aside from it goes last, and goes.
  if (byName && options.loose !== true)
    for (const level of levels) {
      if (remaining <= 0n) break;
      const known = takes.find((take) => take.level === level);
      const part = min(book.left(level, true) - (known?.amount ?? 0n), remaining);
      if (part <= 0n) continue;
      if (known === undefined) takes.push({ level, amount: part });
      else known.amount += part;
      remaining -= part;
    }
  const passedOver = options.anyDate !== true && !byName && book.levelsOf(point).some((level) => !level.unassigned && book.pickable(level) > 0n && expired(level, today));
  const named = byName && book.levelsOf(point).some((level) => same(level.batch, options.batch) && expired(level, today));
  return { takes, shortfall: remaining > 0n ? remaining : 0n, cause: remaining > 0n && passedOver ? 'expired' : 'stock', namedExpired: named };
}
