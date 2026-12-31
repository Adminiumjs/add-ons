/** A shop with its own van: the add-on, an app beside it, a planner, two drivers and somebody at the counter, each signed in as themselves. */
import { putOn } from '../shared/on-a-round.ts';
import { Caller, type Engine, ok, openWorld, type Row, until, type World } from './harness.ts';
import type { Bundle } from './pack.ts';
import { shopBundle } from './shop.ts';

/** A Thursday in March, eight in the morning in Berlin. */
export const NOW = Date.UTC(2027, 2, 4, 7, 0, 0);
export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;
export const iso = (at: number): string => new Date(at).toISOString();
export const dayOf = (at: number): string => iso(at).slice(0, 10);
export const T = (ref: string): string => `deliveries_${ref}`;
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1';

export interface Business {
  world: World;
  planner: Caller;
  ali: Caller;
  mia: Caller;
  reader: Caller;
  aliId: string;
  miaId: string;
  /** Saves as somebody, and says what came of it. */
  as(caller: Caller): Hand;
}
export interface Hand {
  make(ref: string, values: Row): Promise<Row>;
  set(ref: string, id: unknown, values: Row): Promise<Row>;
  tryMake(ref: string, values: Row): Promise<string>;
  trySet(ref: string, id: unknown, values: Row): Promise<string>;
  rows(ref: string): Promise<Row[]>;
  row(ref: string, id: unknown): Promise<Row>;
  /** The code of the refusal, or "ok". */
  tryRows(ref: string): Promise<string>;
}

const said = (reply: { status: number; code: string | undefined }): string => (reply.status < 300 ? 'ok' : (reply.code ?? String(reply.status)));

export async function open(engine: Engine, file: number, twoServers = false, other: { app?: Bundle; addOn?: Bundle } = {}): Promise<Business> {
  const world = await openWorld({ engine, file, now: NOW, app: shopBundle(), twoServers, ...other });
  try {
    const planner = await world.hire('Delivery planner');
    const ali = await world.hire('Driver');
    const mia = await world.hire('Driver');
    const reader = await world.hire('Delivery reader');
    const idOf = async (caller: Caller): Promise<string> => {
      const { data } = ok(await caller.send<{ data: { user: { id: string } } }>('GET', '/api/v1/bootstrap'));
      return data.user.id;
    };
    const as = (caller: Caller): Hand => ({
      make: async (ref, values) => ok(await world.save(T(ref), values, undefined, caller)).data,
      set: async (ref, id, values) => ok(await world.change(T(ref), id, values, caller)).data,
      tryMake: async (ref, values) => said(await world.save(T(ref), values, undefined, caller)),
      trySet: async (ref, id, values) => said(await world.change(T(ref), id, values, caller)),
      rows: (ref) => world.rows(T(ref), caller),
      row: async (ref, id) => {
        const found = (await world.rows(T(ref), caller)).find((one) => String(one['id']) === String(id));
        if (found === undefined) throw new Error(`no ${ref} ${String(id)} for this person`);
        return found;
      },
      tryRows: async (ref) => {
        try {
          await world.rows(T(ref), caller);
          return 'ok';
        } catch (error) {
          return /got (\d+)/.exec(String(error))?.[1] ?? String(error);
        }
      },
    });
    return { world, planner, ali, mia, reader, aliId: await idOf(ali), miaId: await idOf(mia), as };
  } catch (error) {
    await world.close();
    throw error;
  }
}

let turn = 0;
export async function van(business: Business, values: Row = {}): Promise<Row> {
  turn += 1;
  return business.as(business.planner).make('vehicles', { name: `Van ${String(turn)}`, plate: `MUE-K ${String(100 + turn)}`, ...values });
}
export function round(business: Business, vehicle: Row, driver: string | null, values: Row = {}): Promise<Row> {
  return business.as(business.planner).make('runs', { day: dayOf(NOW), name: 'North', vehicle_id: vehicle['id'], driver_id: driver, starts_at: iso(NOW + HOUR), ends_at: iso(NOW + 6 * HOUR), ...values });
}
export function typed(business: Business, reference: string, values: Row = {}): Promise<Row> {
  return business.as(business.planner).make('stops', { reference, name: 'Anna Berger', line1: 'Lindenweg 4', postcode: '84453', town: 'Mühldorf', country: 'DE', phone: '+49 8631 000000', email: 'anna@example.com', note: 'Ring twice', ...values });
}
/** The saves one after another, as the office's page makes them. */
export async function put(business: Business, stop: Row, run: Row, position = 1, now = NOW): Promise<Row> {
  let left = await business.as(business.planner).row('stops', stop['id']);
  const window = left['window_from'] === null && left['kept_from'] !== null ? { window_from: left['kept_from'], window_to: left['kept_to'] } : {};
  for (const save of putOn({ id: run['id'] as number, state: String(run['state']) }, position, iso(now))) {
    const values: Row = { ...save, ...('run_id' in save ? window : {}) };
    // A released version from before "Expected there" has no such column.
    if (!('comes_at' in left)) delete values['comes_at'];
    left = await business.as(business.planner).set('stops', stop['id'], values);
  }
  return left;
}
export const handedOver = (stop: Row, at: number, more: Row = {}): Row => ({ stop_id: stop['id'], kind: 'door', by_customer: true, said_at: iso(at), ...more });
/** Waits until the shop's order says so. It hears by way of Adminium's queue, behind the mails of a whole morning. */
export function heard(business: Business, order: Row, what: string, is: (row: Row) => boolean): Promise<Row> {
  let last: Row = {};
  const from = performance.now();
  return until(async () => {
    last = await business.world.row('counter_orders', order['id']);
    if (!is(last)) return undefined;
    const took = Math.round((performance.now() - from) / 1000);
    if (took > 15) console.log(`${what}: heard after ${String(took)} s`);
    return last;
  }, what, 90_000).catch((error: unknown) => {
    throw new Error(`${String(error)}; the order says ${JSON.stringify(last)}`);
  });
}
