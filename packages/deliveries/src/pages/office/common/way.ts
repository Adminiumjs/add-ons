/** A round as the van drives it: its stops as doors, from its depot and back. */
import { suggest } from '../../../order/suggest.ts';
import { walk, type Door, type Start, type Way } from '../../../order/way.ts';
import { depotOf, inDoubt, inOrder, isOver, numbersOf, type Round, type Shop, type Stop } from './rows.ts';

export const doorOf = (stop: Stop): Door => ({ id: stop.id, place: stop.place, door: stop.door, from: stop.from, to: stop.to });

const wasThere = (stop: Stop): boolean => isOver(stop) || inDoubt(stop);

export interface Line {
  /** Done, given up or in doubt: the van was there, and they stay where they are. */
  over: readonly Stop[];
  /** Still to be driven to, in their order. */
  open: readonly Stop[];
  numbers: ReadonlyMap<string, number>;
  start: Start;
  /** When the van leaves the yard, or left it. */
  leaves: number;
  way: Way;
}

/** Those that ride along, the open ones walked from where the van is: the yard, or the last door somebody answered for. */
export function lineOf(shop: Shop, round: Round, stops: readonly Stop[], now = Date.now()): Line {
  const line = stops.filter((one) => one.state === 'planned' || one.state === 'on_way' || wasThere(one)).sort(inOrder);
  const over = line.filter(isOver).sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0));
  // One in doubt has no time of its own: it stands behind the door before it.
  for (const one of line.filter((stop) => !isOver(stop) && inDoubt(stop))) over.splice(over.map((before) => inOrder(before, one) < 0).lastIndexOf(true) + 1, 0, one);
  const open = line.filter((one) => !wasThere(one));
  const home = depotOf(shop, round)?.place ?? null;
  const last = over.filter((one) => one.place !== null && one.endedAt !== null).at(-1);
  const start: Start = round.state === 'out' ? { place: last?.place ?? home, at: last?.endedAt ?? round.leftAt ?? round.startsAt, home } : { place: home, at: round.startsAt };
  const doors = open.map(doorOf);
  const way = walk(start, doors);
  // Nobody is there at half past seven when it is ten: a van that is late is late at every door.
  const behind = round.state === 'out' ? Math.max(0, now - (way.stops.find((one) => one.at !== null)?.at ?? now)) : 0;
  const from = behind === 0 ? start : { ...start, at: start.at + behind };
  return { over, open, numbers: numbersOf(round, round.state === 'out' ? line : [...over, ...open]), start: from, leaves: round.leftAt ?? round.startsAt, way: behind === 0 ? way : walk(from, doors) };
}
/** The open stops in the order suggested, by id. */
export const suggested = (line: Line): string[] => suggest(line.start, line.open.map(doorOf));
export const walked = (line: Line, ids: readonly string[]): Way => walk(line.start, ids.map((id) => doorOf(line.open.find((one) => one.id === id)!)));
export const outside = (way: Way): number => way.stops.filter((one) => one.late > 0).length;
/** Sums of money in whole cents: what decimals add up to is not left to chance. */
export function sumOf(amounts: readonly (string | null)[]): string | null {
  const cents = amounts.flatMap((one) => {
    const found = one === null ? null : /^(-?)(\d+)(?:\.(\d{1,2}))?\d*$/.exec(one);
    return found === null ? [] : [(found[1] === '-' ? -1 : 1) * (Number(found[2]) * 100 + Number((found[3] ?? '').padEnd(2, '0')))];
  });
  if (cents.length === 0) return null;
  const sum = cents.reduce((all, one) => all + one, 0);
  return `${sum < 0 ? '-' : ''}${String(Math.floor(Math.abs(sum) / 100))}.${String(Math.abs(sum) % 100).padStart(2, '0')}`;
}
