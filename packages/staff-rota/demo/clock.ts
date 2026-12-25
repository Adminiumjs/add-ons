/**
 * THE DEMO'S CLOCK. It opens on the Wednesday of the visitor's own week at
 * twenty past ten, when the bakery is open and somebody is on a break, and
 * runs on from there. So nobody meets an empty shop at night or on a Sunday.
 * And nothing stays in the browser: what a page would keep is kept in memory.
 *
 * Read before any page is, because a page asks for the time as it loads.
 */
const Real = Date;
/** How far the demo's clock is from the real one, for somebody who opens it at `now`. */
export function aheadBy(now: Date): number {
  const there = new Real(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + 2, 10, 20);
  return there.getTime() - now.getTime();
}

export function setTheStage(): void {
  const ahead = aheadBy(new Real());
  const here = (): number => Real.now() + ahead;
  globalThis.Date = new Proxy(Real, {
    construct: (target, given: unknown[], as) => Reflect.construct(target, given.length === 0 ? [here()] : given, as === globalThis.Date ? target : as) as object,
    get: (target, name, as) => (name === 'now' ? here : (Reflect.get(target, name, as === globalThis.Date ? target : as) as unknown)),
  });
  const kept = new Map<string, string>();
  const memory: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'clear' | 'key' | 'length'> = {
    getItem: (key) => kept.get(key) ?? null,
    setItem: (key, value) => void kept.set(key, value),
    removeItem: (key) => void kept.delete(key),
    clear: () => kept.clear(),
    key: (index) => [...kept.keys()][index] ?? null,
    get length() {
      return kept.size;
    },
  };
  for (const name of ['localStorage', 'sessionStorage']) Object.defineProperty(window, name, { configurable: true, value: memory });
  Object.defineProperty(window, 'indexedDB', { configurable: true, value: undefined });
}
