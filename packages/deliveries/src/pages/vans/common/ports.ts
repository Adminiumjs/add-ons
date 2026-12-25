/**
 * WHAT THE VANS' PAGES AND THE SET-UP ASK OF ADMINIUM: reads and saves, one
 * save each, as the person who is signed in. The screens and the tests on a
 * real server run the same code through this, so a right that is missing
 * shows in both.
 */
import type { DataError, DataFilter, DataRow, DataValue } from '../../shared/host.ts';

export type Values = Readonly<Record<string, DataValue>>;
export interface Each {
  ok: boolean;
  key?: string;
  error?: DataError;
  notRun?: boolean;
}
export interface Ports {
  /** Every row a question answers. */
  list: (table: string, filter?: readonly DataFilter[]) => Promise<readonly DataRow[]>;
  get: (table: string, key: string) => Promise<DataRow | null>;
  create: (table: string, values: Values) => Promise<DataRow>;
  /** Each row in a save of its own, in one call. */
  createEach: (table: string, rows: readonly Values[]) => Promise<readonly Each[]>;
  update: (table: string, key: string, values: Values) => Promise<DataRow>;
  remove: (table: string, key: string) => Promise<void>;
  /** Adminium's own doors: people, roles, maps, places. */
  ask: (method: 'GET' | 'POST' | 'PUT' | 'DELETE', path: string, body?: unknown) => Promise<unknown>;
}

/** A refusal thrown on, with Adminium's code. */
export class Refusal extends Error {
  readonly said: DataError;
  constructor(said: DataError) {
    super(said.message);
    this.name = 'Refusal';
    this.said = said;
  }
}
export const refusalOf = (caught: unknown): DataError => (caught instanceof Refusal ? caught.said : { code: 'CLIENT_ERROR', message: caught instanceof Error ? caught.message : String(caught) });
export const isRefused = (caught: unknown, ...codes: readonly string[]): boolean => codes.includes(refusalOf(caught).code);

/** The towns of up to 200 addresses, by their number in the list Adminium brings along; null where it knows none. Nobody outside is asked. */
export const townsOf = async (ports: Pick<Ports, 'ask'>, items: readonly { town: string; country: string | null }[]): Promise<(number | null)[]> => {
  const out: (number | null)[] = [];
  for (let from = 0; from < items.length; from += 200) out.push(...((await ports.ask('POST', '/api/v1/geo/places/match', { items: items.slice(from, from + 200) })) as { data: readonly ({ id: number } | null)[] }).data.map((one) => one?.id ?? null));
  return out;
};
