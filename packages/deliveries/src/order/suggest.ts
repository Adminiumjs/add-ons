/**
 * THE SUGGESTED ORDER OF A ROUND. A suggestion, never "the best": windows
 * first, then the shorter way. It starts from the order that stands, so it is
 * never worse than that by its own measure, and the same stops in the same
 * order always give the same answer.
 */
import { DOOR_MINUTES, driving, road, SAME_DOOR_MINUTES, type Door, type Place, type Start, type Way } from './way.ts';

const LEAST = 0.001;
/** Rounds of looking for something better; reached by no round of a real size. */
const TURNS = 200;
const MINUTE = 60_000;

/** Orders for one door go together, unless their windows do not meet: then the driver comes twice. */
function together(doors: readonly Door[]): Door[][] {
  const out: Door[][] = [];
  for (const one of doors) {
    const mate = one.door === '' ? undefined : out.find((group) => group[0]!.door === one.door && group.every((other) => (one.from ?? -Infinity) <= (other.to ?? Infinity) && (other.from ?? -Infinity) <= (one.to ?? Infinity)));
    if (mate === undefined) out.push([one]);
    else mate.push(one);
  }
  // Two orders for one door, one of them with a pin: the other stands there too. The narrower window goes first.
  return out.map((group) => {
    const place = group.find((one) => one.place !== null)?.place ?? null;
    return group.map((one) => ({ ...one, place: one.place ?? place })).sort((a, b) => (a.to ?? Infinity) - (b.to ?? Infinity) || 0);
  });
}

/** What an order of these doors costs. The legs are measured once: a full van is tried in many thousand orders. */
function measure(start: Start, groups: readonly Door[][]): (line: readonly number[]) => number {
  const home = start.home === undefined ? start.place : start.home;
  const places = groups.map((group) => group[0]!.place!);
  const leg = (a: Place | null, b: Place | null): number => (a === null || b === null ? 0 : driving(road(a, b)));
  const out = places.map((one) => leg(start.place, one));
  const back = places.map((one) => leg(one, home));
  const between = places.map((a) => places.map((b) => leg(a, b)));
  const windows = groups.map((group) => group.map((one) => [one.from === null ? -Infinity : (one.from - start.at) / MINUTE, one.to === null ? Infinity : (one.to - start.at) / MINUTE] as const));
  return (line) => {
    let [now, minutes, late, over, waits, sooner] = [0, 0, 0, 0, 0, 0];
    let last = -1;
    for (const at of line) {
      const drive = last === -1 ? out[at]! : between[last]![at]!;
      minutes += drive;
      now += drive;
      let first = true;
      for (const [from, to] of windows[at]!) {
        if (now < from) {
          waits += from - now;
          now = from;
        }
        if (now > to) {
          late += 1;
          over += now - to;
        }
        sooner += now;
        now += first ? DOOR_MINUTES : SAME_DOOR_MINUTES;
        first = false;
      }
      last = at;
    }
    if (last !== -1) minutes += back[last]!;
    // A stop outside its window weighs more than any way round; of two equal ways, the one on which people wait less.
    return late * 1_000_000 + over * 1_000 + minutes + waits * 0.5 + sooner * 0.001;
  };
}

type Cost = (line: readonly number[]) => number;

function nearest(cost: Cost, count: number): number[] {
  const left = Array.from({ length: count }, (_, at) => at);
  const out: number[] = [];
  while (left.length > 0) {
    let best = 0;
    let least = Infinity;
    left.forEach((one, at) => {
      const tried = cost([...out, one]);
      if (tried < least - LEAST) [best, least] = [at, tried];
    });
    out.push(...left.splice(best, 1));
  }
  return out;
}

/** The one whose window ends first is put in first, each where it costs least. */
function fitted(cost: Cost, groups: readonly Door[][]): number[] {
  const ends = groups.map((group) => Math.min(...group.map((one) => one.to ?? Infinity)));
  const line = groups.map((_, at) => at).sort((a, b) => (ends[a] === ends[b] ? a - b : ends[a]! < ends[b]! ? -1 : 1));
  let out: number[] = [];
  for (const one of line) {
    let best = [...out, one];
    let least = cost(best);
    for (let at = 0; at < out.length; at += 1) {
      const tried = [...out.slice(0, at), one, ...out.slice(at)];
      const now = cost(tried);
      if (now < least - LEAST) [best, least] = [tried, now];
    }
    out = best;
  }
  return out;
}

/** Moves a few stops elsewhere or turns a stretch round, as long as that helps. */
function better(cost: Cost, line: readonly number[]): number[] {
  let now = [...line];
  let least = cost(now);
  for (let turn = 0; turn < TURNS; turn += 1) {
    const before = least;
    // What helps is taken at once, and the looking goes on from there.
    const look = (tried: number[]): void => {
      const sum = cost(tried);
      if (sum < least - LEAST) [now, least] = [tried, sum];
    };
    for (let from = 0; from < now.length; from += 1) {
      for (let to = from + 1; to < now.length; to += 1) look([...now.slice(0, from), ...now.slice(from, to + 1).reverse(), ...now.slice(to + 1)]);
      for (let many = 1; many <= 3 && from + many <= now.length; many += 1) {
        const line = now;
        const moved = line.slice(from, from + many);
        const rest = [...line.slice(0, from), ...line.slice(from + many)];
        for (let to = 0; to <= rest.length; to += 1) if (to !== from) look([...rest.slice(0, to), ...moved, ...rest.slice(to)]);
      }
    }
    if (least === before) break;
  }
  return now;
}

/** The ids in the order suggested. A stop with no pin stands at the end, as it stood: nobody can say where it goes. */
export function suggest(start: Start, doors: readonly Door[]): string[] {
  const groups = together(doors);
  const placed = groups.filter((group) => group[0]!.place !== null);
  const blind = groups.filter((group) => group[0]!.place === null);
  const cost = measure(start, placed);
  let best = placed.map((_, at) => at);
  let least = Infinity;
  for (const line of [best, nearest(cost, placed.length), fitted(cost, placed)]) {
    const tried = better(cost, line);
    const now = cost(tried);
    if (now < least - LEAST) [best, least] = [tried, now];
  }
  return [...best.map((at) => placed[at]!), ...blind].flat().map((one) => one.id);
}

/** Whether a suggestion is worth taking: fewer stops outside their window, or a way that is shorter by more than a guess is off. */
export const helps = (now: Way, then: Way): boolean => then.late < now.late || (then.late === now.late && (then.lateMinutes < now.lateMinutes - 1 || then.minutes + then.waits < now.minutes + now.waits - 1));
