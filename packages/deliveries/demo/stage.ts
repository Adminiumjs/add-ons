/** THE SHOP ON STAGE: the sample in a small Adminium in memory, the people a visitor can be, and what of the five steps is done. */
import { buildSample } from '../sample/bundle.ts';
import { resolveSample } from '../sample/resolve.ts';
import { accountOf, DRIVERS, OFFICE } from '../sample/facts.ts';
import { SCREENS } from '../src/manifest/pages.ts';
import { roles } from '../src/manifest/roles.ts';
import { suggest } from '../src/order/suggest.ts';
import { walk, type Door, type Place, type Start } from '../src/order/way.ts';
import { iso, momentOf } from '../src/shared/clock.ts';
import { Kernel, type Row, type Who } from './kernel.ts';

export type Part = 'planner' | 'driver' | 'customer' | 'shop';
export interface Visitor extends Who {
  pages: readonly string[];
}
const refOf = (path: string): string => path.split('/')[3] ?? '';
/** Whether one of these roles opens a page, as the manifest gives it to them. */
export const opens = (held: readonly string[], path: string): boolean => roles.some((role) => held.includes(String(role['key'])) && (role['permissions'] as string[]).includes(`page:@${refOf(path)}:view`));
/** The menu somebody with these roles has: what is on the rail, in its order. */
const menuOf = (held: readonly string[]): string[] =>
  [...SCREENS]
    .filter((one) => one.hidden !== true)
    .sort((a, b) => a.order - b.order)
    .map((one) => `/add-ons/deliveries/${one.ref}`)
    .filter((path) => opens(held, path));
const visitor = (id: string, name: string, ...held: string[]): Visitor => ({ id, name, roles: held, pages: menuOf(held) });
export const VISITORS: Readonly<Record<Part, Visitor>> = {
  planner: visitor('u-hanna', OFFICE, 'planner'),
  driver: visitor(accountOf('emre'), DRIVERS.emre.name, 'driver'),
  customer: { id: '', name: '', roles: [], pages: ['/customer'] },
  shop: visitor('u-counter', 'Counter', 'reader'),
};
export const PARTS = Object.keys(VISITORS) as readonly Part[];

export const STEPS = ['plan', 'order', 'hand', 'signal', 'customer'] as const;
export type Step = (typeof STEPS)[number];

/** What the demo itself does as the driver is told apart from what the visitor does as the driver. */
const OWN = 'demo-';

export class Stage {
  kernel!: Kernel;
  /** Pictures and files made here, by their reference: shown to the visitor, and handed to nobody. */
  files = new Map<string, Blob>();
  turn = 0;
  private readonly zone: string;
  private readonly now: () => number;
  private readonly heard = new Set<() => void>();
  private had = new Set<Step>();
  /** The keys of the presses that waited on the phone. */
  private waited = new Set<string>();
  private first = { round: 0, stops: 0, acts: 0 };
  /** What the phone last read before the signal went. */
  private frozen: Kernel['tables'] | null = null;
  private keys = 0;

  constructor(now: () => number, zone: string, locale: string) {
    this.now = now;
    this.zone = zone;
    this.begin(locale);
  }
  begin(locale: string): void {
    const rows = resolveSample(buildSample(), { now: this.now(), zone: this.zone, locale });
    this.kernel = new Kernel(rows, this.now, this.zone);
    this.kernel.tick();
    this.files = new Map();
    this.had = new Set();
    this.waited = new Set();
    this.frozen = null;
    const round = this.kernel.tables['runs']!.find((one) => one['state'] === 'planning')!;
    this.first = { round: Number(round['id']), stops: this.on(round['id']!).length, acts: this.kernel.tables['handovers']!.length };
    this.changed();
  }
  changed(): void {
    this.look();
    this.turn += 1;
    for (const one of this.heard) one();
  }
  listen = (one: () => void): (() => void) => {
    this.heard.add(one);
    return () => this.heard.delete(one);
  };
  /** What somebody does: whole or not at all, and every page hears of it. */
  act<T>(does: () => T): T {
    const out = this.kernel.save(does);
    this.changed();
    return out;
  }
  tick(): void {
    if (this.kernel.tick()) this.changed();
  }

  /* ── the phone without a signal ── */

  freeze(off: boolean): void {
    this.frozen = off ? Object.fromEntries(Object.entries(this.kernel.tables).map(([ref, rows]) => [ref, rows.map((row) => ({ ...row }))])) : null;
    this.changed();
  }
  /** Reads as the phone may: what is there now, or what was there when it last heard anything. */
  onPhone<T>(read: () => T): T {
    if (this.frozen === null) return read();
    const live = this.kernel.tables;
    this.kernel.tables = this.frozen;
    try {
      return read();
    } finally {
      this.kernel.tables = live;
    }
  }

  /* ── the stops of a round ── */

  on(round: unknown): Row[] {
    return this.kernel.tables['stops']!.filter((one) => String(one['run_id']) === String(round)).sort((a, b) => Number(a['position']) - Number(b['position']));
  }
  /** The round to plan: its page is where the order is suggested. */
  get planned(): number {
    return this.first.round;
  }
  /** Emre's stops still to come, the next one first. */
  toCome(): Row[] {
    const out = this.kernel.tables['runs']!.find((one) => one['state'] === 'out' && one['driver_id'] === VISITORS.driver.id);
    return out === undefined ? [] : this.on(out['id']).filter((one) => ['planned', 'on_way'].includes(String(one['state'])) && one['recalled'] !== true);
  }
  /** Whoever the driver set off to, or was at, last. */
  lastSeen(): string {
    const at = (one: Row): number => Math.max(momentOf(one['on_way_at']) ?? 0, momentOf(one['ended_heard_at']) ?? 0);
    const seen = this.kernel.tables['stops']!.filter((one) => ['out', 'done'].includes(String(one['run_state'])));
    return String(seen.reduce((last, one) => (at(one) >= at(last) ? one : last))['id']);
  }
  /** One step further on the road, while the visitor looks at the customer's page: on the way, then at the door. */
  drive(id: string): void {
    const stop = this.toCome().find((one) => String(one['id']) === id) ?? this.toCome()[0];
    if (stop === undefined) return;
    const at = iso(this.now());
    this.act(() => {
      if (stop['state'] === 'planned') this.kernel.update(VISITORS.driver, 'stops', stop['id'], { state: 'on_way', on_way_said_at: at });
      else this.kernel.create(VISITORS.driver, 'handovers', { stop_id: stop['id']!, kind: 'door', by_customer: true, said_at: at, client_key: `${OWN}${String((this.keys += 1))}` });
    });
  }

  /* ── the five steps ── */

  /** Read from the rows, whichever way it was done; and what was done once stays done. */
  private look(): void {
    const stops = this.on(this.first.round);
    if (stops.length >= this.first.stops + 3) this.had.add('plan');
    if (!this.had.has('order') && this.inOrder(stops)) this.had.add('order');
    const said = this.kernel.tables['handovers']!.slice(this.first.acts).filter((one) => one['by_id'] === VISITORS.driver.id && !String(one['client_key']).startsWith(OWN));
    if (said.some((one) => !this.waited.has(String(one['client_key'])))) this.had.add('hand');
  }
  private inOrder(stops: readonly Row[]): boolean {
    const run = this.kernel.row('runs', this.first.round);
    if (run === undefined || stops.length < 2) return false;
    const doors = stops.map((one): Door => ({ id: String(one['id']), place: one['place'] as unknown as Place | null, door: String(one['address_key'] ?? ''), from: momentOf(one['window_from']), to: momentOf(one['window_to']) }));
    const start: Start = { place: (this.kernel.tables['depots']![0]?.['place'] ?? null) as unknown as Place | null, at: momentOf(run['starts_at'])! };
    const [now, better] = [walk(start, doors), walk(start, suggest(start, doors).map((id) => doors.find((one) => one.id === id)!))];
    const late = (way: typeof now): number => way.stops.filter((one) => one.late > 0).length;
    return late(now) <= late(better) && now.km <= better.km + 0.1;
  }
  /** The phone keeps a hand-over it could not send. */
  waits(key: string): void {
    if (this.waited.has(key)) return;
    this.waited.add(key);
    this.mark('signal');
  }
  mark(step: Step): void {
    if (this.had.has(step)) return;
    this.had.add(step);
    this.changed();
  }
  done(): ReadonlySet<Step> {
    return this.had;
  }
}
