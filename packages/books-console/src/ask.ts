/**
 * AN ANSWER, KEPT WHILE A PAGE SHOWS IT. Two parts that ask the same question
 * share one answer; `again` asks anew and leaves the old one standing until
 * the new one is here, so nothing on the page jumps.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useDoors, type Doors } from './doors.ts';

interface Kept {
  data: unknown;
  error: unknown;
  /** The question that is on its way. */
  going: Promise<void> | null;
  heard: Set<() => void>;
  ask: (() => Promise<unknown>) | null;
}

const kept = new WeakMap<Doors, Map<string, Kept>>();
const shelf = (doors: Doors): Map<string, Kept> => {
  const held = kept.get(doors) ?? new Map<string, Kept>();
  kept.set(doors, held);
  return held;
};
const tell = (one: Kept): void => {
  for (const heard of one.heard) heard();
};

function begin(one: Kept): Promise<void> {
  if (one.ask === null) return Promise.resolve();
  const ask = one.ask;
  const mine: Promise<void> = ask().then(
    (data) => {
      // An answer that was asked for before a newer question does not stand in its place.
      if (one.going === mine) Object.assign(one, { data, error: undefined, going: null });
    },
    (error: unknown) => {
      if (one.going === mine) Object.assign(one, { error, going: null });
    },
  ).then(() => tell(one));
  one.going = mine;
  return mine;
}

export interface Asked<T> {
  data: T | undefined;
  error: unknown;
  again: () => Promise<void>;
}

/** `key`: the question, by name. Null: not asked yet. */
export function useAsk<T>(key: string | null, ask: (doors: Doors) => Promise<T>): Asked<T> {
  const doors = useDoors();
  const [, draw] = useState(0);
  const latest = useRef(ask);
  latest.current = ask;
  const one = ((): Kept | null => {
    if (key === null) return null;
    const held = shelf(doors).get(key) ?? { data: undefined, error: undefined, going: null, heard: new Set(), ask: null };
    shelf(doors).set(key, held);
    return held;
  })();
  useEffect(() => {
    if (one === null) return;
    const heard = (): void => draw((n) => n + 1);
    one.heard.add(heard);
    one.ask = () => latest.current(doors);
    if (one.going === null) void begin(one);
    return () => {
      one.heard.delete(heard);
      if (one.heard.size === 0 && key !== null) shelf(doors).delete(key);
    };
  }, [doors, key, one]);
  const again = useCallback(async () => (one === null ? undefined : begin(one)), [one]);
  return { data: one?.data as T | undefined, error: one?.error, again };
}

/** Asks again every so often, as long as something is on its way that nobody has to press for. */
export function useWatch(on: boolean, again: () => Promise<void>, seconds: number): void {
  useEffect(() => {
    if (!on) return;
    const timer = setInterval(() => void again(), seconds * 1000);
    return () => clearInterval(timer);
  }, [on, again, seconds]);
}

/** Asks everything a page shows again: after a wish was done, much of it may stand elsewhere. */
export function useAskAll(): () => Promise<void> {
  const doors = useDoors();
  return useCallback(async () => {
    await Promise.all([...shelf(doors).values()].filter((one) => one.heard.size > 0).map(begin));
  }, [doors]);
}
