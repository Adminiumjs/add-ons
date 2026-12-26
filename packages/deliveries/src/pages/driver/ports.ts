/**
 * WHAT THE DRIVER'S PHONE ASKS OF ADMINIUM, as the person who is signed in.
 * The screens and the tests on a real server run the same questions, so a
 * right that is missing shows in both.
 */
import type { DataFilter } from '../shared/host.ts';

/** One list the phone reads, said once: a screen draws from it and a test asks it. */
export interface Question {
  table: string;
  filter: readonly DataFilter[];
  sort?: readonly { column: string; direction: 'asc' | 'desc' }[];
}

const keys = (ids: readonly string[]): (string | number)[] => ids.map((id) => (/^\d+$/.test(id) ? Number(id) : id));
/** The most values one question names. */
export const NAMED = 199;
const oneOf = (column: string, ids: readonly string[]): DataFilter => ({ column, op: 'in', value: keys(ids.slice(0, NAMED)) }) as DataFilter;

export const ask = {
  /** By the driver, and not by what the person may read: somebody who also puts rounds together reads them all. */
  runs: (person: string): Question => ({ table: 'runs', filter: [{ column: 'driver_id', op: 'eq', value: person }, { column: 'state', op: 'in', value: ['ready', 'out', 'done'] }] as DataFilter[], sort: [{ column: 'starts_at', direction: 'asc' }] }),
  stops: (runs: readonly string[]): Question => ({ table: 'stops', filter: [oneOf('run_id', runs)], sort: [{ column: 'position', direction: 'asc' }] }),
  items: (stops: readonly string[]): Question => ({ table: 'stop_items', filter: stops.length > NAMED ? [] : [oneOf('stop_id', stops)], sort: [{ column: 'id', direction: 'asc' }] }),
  handovers: (runs: readonly string[]): Question => ({ table: 'handovers', filter: [oneOf('run_id', runs)] }),
  tries: (runs: readonly string[]): Question => ({ table: 'tries', filter: [oneOf('run_id', runs)] }),
  lateActs: (runs: readonly string[]): Question => ({ table: 'late_acts', filter: [oneOf('run_ref', runs)] }),
  vans: (vans: readonly string[]): Question => ({ table: 'vehicles', filter: [oneOf('id', vans)] }),
  faults: (vans: readonly string[]): Question => ({ table: 'vehicle_faults', filter: [oneOf('vehicle_id', vans)], sort: [{ column: 'id', direction: 'desc' }] }),
  reasons: (): Question => ({ table: 'fail_reasons', filter: [], sort: [{ column: 'position', direction: 'asc' }] }),
  shop: (): Question => ({ table: 'settings', filter: [] }),
};

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const newKey = (): string => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => LETTERS[byte % 64]!).join('');
