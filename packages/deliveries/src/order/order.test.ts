import { describe, expect, it } from 'vitest';

import { helps, suggest } from './suggest.ts';
import { driving, road, straight, walk, type Door, type Place, type Start } from './way.ts';

const EIGHT = Date.UTC(2027, 2, 12, 7, 0, 0);
const at = (time: string): number => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return EIGHT + ((h - 8) * 60 + m) * 60_000;
};
/** Kilometres east and north of the depot. */
const place = (east: number, north: number, by: 'town' | 'exact' = 'exact'): Place => ({ lat: 51.66 + north / 111.2, lng: 9.63 + east / 69, by });
const depot: Start = { place: place(0, 0), at: EIGHT };
const door = (id: string, where: Place | null, window?: [string, string], same = id): Door => ({ id, place: where, door: same, from: window === undefined ? null : at(window[0]), to: window === undefined ? null : at(window[1]) });
const ordered = (doors: readonly Door[], ids: readonly string[]): Door[] => ids.map((id) => doors.find((one) => one.id === id)!);

interface Case {
  name: string;
  start?: Start;
  doors: Door[];
  /** The order that is suggested. */
  to: string;
  late?: number;
}

const CASES: Case[] = [
  { name: 'nothing to order', doors: [], to: '' },
  { name: 'one stop', doors: [door('a', place(2, 0))], to: 'a' },
  { name: 'a line of stops is not driven to and fro', doors: [door('a', place(2, 0)), door('b', place(6, 0)), door('c', place(4, 0)), door('d', place(6, 3))], to: 'a c b d' },
  { name: 'a ring stays as it stands, the way it is driven', doors: [door('a', place(3, 0)), door('b', place(3, 3)), door('c', place(0, 3))], to: 'a b c' },
  { name: 'an early window beats the shorter way', doors: [door('near', place(1, 0)), door('far', place(9, 0), ['08:00', '08:20'])], to: 'far near' },
  { name: 'a late window waits for its time', doors: [door('late', place(1, 0), ['10:00', '12:00']), door('any', place(3, 0)), door('early', place(5, 0), ['08:00', '09:00'])], to: 'early any late' },
  { name: 'windows one after another, whatever the map says', doors: [door('three', place(2, 0), ['10:00', '10:20']), door('one', place(2, 1), ['08:00', '08:30']), door('two', place(9, 0), ['09:00', '09:30'])], to: 'one two three' },
  { name: 'two orders for one door go together', doors: [door('a', place(5, 0), undefined, 'mill lane 4'), door('b', place(0, 5)), door('c', place(5, 0), undefined, 'mill lane 4')], to: 'a c b' },
  { name: 'two orders for one door, one with no pin: it stands with the other', doors: [door('a', null, undefined, 'mill lane 4'), door('b', place(1, 0)), door('c', place(9, 0), undefined, 'mill lane 4')], to: 'b a c' },
  { name: 'two orders for one door whose windows never meet: the driver comes twice', doors: [door('noon', place(2, 0), ['12:00', '13:00'], 'mill lane 4'), door('b', place(6, 0), ['09:00', '11:00']), door('morning', place(2, 0), ['08:00', '08:30'], 'mill lane 4')], to: 'morning b noon' },
  { name: 'a stop with no pin stands at the end', doors: [door('blind', null), door('b', place(2, 0)), door('a', place(1, 0))], to: 'a b blind' },
  { name: 'several with no pin keep the order they had', doors: [door('x', null), door('a', place(1, 0)), door('y', null), door('w', null)], to: 'a x y w' },
  { name: 'none has a pin: nothing is changed', doors: [door('c', null), door('a', null), door('b', null)], to: 'c a b' },
  { name: 'no pin for the depot: it begins where the first stop is', start: { place: null, at: EIGHT }, doors: [door('a', place(1, 0)), door('c', place(9, 0)), door('b', place(3, 0))], to: 'a b c' },
  { name: 'a window nobody can keep is still driven, and said', doors: [door('gone', place(2, 0), ['06:00', '07:00']), door('b', place(1, 0), ['08:00', '10:00'])], to: 'gone b', late: 1 },
  { name: 'only the towns are known: town by town', doors: [door('u1', place(8, 6, 'town')), door('h1', place(8, -6, 'town')), door('u2', place(8, 6, 'town')), door('h2', place(8, -6, 'town'))], to: 'u2 u1 h1 h2' },
  { name: 'a round that is out goes on from where the van is', start: { place: place(9, 0), at: at('10:00'), home: place(0, 0) }, doors: [door('a', place(1, 0)), door('b', place(8, 0)), door('c', place(5, 0))], to: 'b c a' },
  { name: 'two doors at one place stand beside each other', doors: [door('a', place(2, 0)), door('c', place(1, 0)), door('b', place(2, 0))], to: 'c a b' },
];

/** Every order there is, for a few stops. */
function all(ids: readonly string[]): string[][] {
  if (ids.length < 2) return [[...ids]];
  return ids.flatMap((id, index) => all([...ids.slice(0, index), ...ids.slice(index + 1)]).map((rest) => [id, ...rest]));
}
/** Numbers that look like chance and are the same in every run. */
function dice(seed: number): () => number {
  let now = seed;
  return () => {
    now = (now * 48271) % 2147483647;
    return now / 2147483647;
  };
}
const some = (count: number, seed: number): Door[] => {
  const next = dice(seed);
  return Array.from({ length: count }, (_, index) => {
    const from = 8 + Math.floor(next() * 4);
    return door(`s${String(index)}`, place(next() * 20 - 10, next() * 16 - 8), next() < 0.7 ? [`${String(from)}:00`, `${String(from + 2)}:00`] : undefined);
  });
};

describe('the suggested order', () => {
  it.each(CASES.map((one) => [one.name, one] as const))('%s', (_name, one) => {
    const start = one.start ?? depot;
    const ids = suggest(start, one.doors);
    expect(ids.join(' ')).toBe(one.to);
    expect(walk(start, ordered(one.doors, ids)).late).toBe(one.late ?? 0);
  });

  it('names each stop once, for a full van and for sixty', () => {
    for (const count of [24, 60]) {
      const doors = some(count, count);
      const began = performance.now();
      const ids = suggest(depot, doors);
      expect(performance.now() - began).toBeLessThan(5000);
      expect([...ids].sort()).toEqual(doors.map((one) => one.id).sort());
    }
  });

  it('is never worse than what stands, and says the same each time', () => {
    for (let seed = 1; seed <= 25; seed += 1) {
      const doors = some(9, seed);
      const [now, then] = [walk(depot, doors), walk(depot, ordered(doors, suggest(depot, doors)))];
      expect(then.late).toBeLessThanOrEqual(now.late);
      if (then.late === now.late && then.lateMinutes === now.lateMinutes) expect(then.minutes + then.waits * 0.5).toBeLessThanOrEqual(now.minutes + now.waits * 0.5 + 0.01);
      expect(suggest(depot, doors)).toEqual(suggest(depot, doors));
    }
  });

  it('is close to the best there is, where that can be tried out', () => {
    for (let seed = 1; seed <= 12; seed += 1) {
      const doors = some(6, seed * 7);
      const ways = all(doors.map((one) => one.id)).map((ids) => walk(depot, ordered(doors, ids)));
      const least = Math.min(...ways.map((way) => way.late));
      const found = walk(depot, ordered(doors, suggest(depot, doors)));
      expect(found.late).toBe(least);
      const best = Math.min(...ways.filter((way) => way.late === least).map((way) => way.lateMinutes * 1000 + way.minutes + way.waits * 0.5));
      expect(found.lateMinutes * 1000 + found.minutes + found.waits * 0.5).toBeLessThanOrEqual(best * 1.1 + 1);
    }
  });
});

describe('how far and when', () => {
  it('measures over the globe', () => {
    // Göttingen to Kassel.
    expect(straight({ lat: 51.5339, lng: 9.9355 }, { lat: 51.3127, lng: 9.4797 })).toBeCloseTo(40.2, 0);
    expect(road(place(0, 0), place(10, 0))).toBeCloseTo(13, 0);
  });
  it('drives slowly in the streets and faster outside', () => {
    expect(driving(3)).toBeCloseTo(7.2, 1);
    expect(driving(13)).toBeCloseTo(18.1, 1);
  });
  it('says no nought between two addresses of one town', () => {
    expect(road(place(1, 0, 'town'), place(1, 0, 'town'))).toBe(2);
    expect(road(place(1, 0), place(1, 0))).toBe(0);
  });
  it('spends four minutes at a door, one more for a second order there, and counts the way back', () => {
    const [a, b] = [door('a', place(0, 0), undefined, 'x'), door('b', place(0, 0), undefined, 'x')];
    const way = walk(depot, [a, b, door('c', place(0, 0))]);
    expect(way.stops.map((one) => (one.at! - EIGHT) / 60_000)).toEqual([0, 4, 5]);
    expect(walk(depot, [door('d', place(10, 0))]).km).toBeCloseTo(26, 0);
  });
  it('waits for a window, and says by how much another is missed', () => {
    const way = walk(depot, [door('a', place(0, 0), ['08:30', '09:00']), door('b', place(0, 0), ['08:00', '08:10'])]);
    expect(way.stops[0]).toMatchObject({ at: at('08:30'), waits: 30, late: 0 });
    expect(way.stops[1]).toMatchObject({ late: 24 });
    expect(way.late).toBe(1);
  });
  it('gives no time for a stop with no pin, and goes on without it', () => {
    const way = walk(depot, [door('a', place(3, 0)), door('blind', null), door('b', place(3, 0))]);
    expect(way.stops[1]!.at).toBeNull();
    expect((way.stops[2]!.at! - way.stops[0]!.at!) / 60_000).toBe(4);
    expect(walk(depot, [door('blind', null)]).back).toBeNull();
  });
  it('calls a suggestion a help only when it is more than a guess is off', () => {
    const doors = [door('a', place(9, 0)), door('b', place(-9, 0)), door('c', place(8, 0))];
    expect(helps(walk(depot, doors), walk(depot, ordered(doors, suggest(depot, doors))))).toBe(true);
    expect(helps(walk(depot, doors), walk(depot, doors))).toBe(false);
  });
});
