/**
 * WHAT THE WEEK ASKS OF ADMINIUM: reads and saves, one save each, as the
 * person who is signed in. The screens and the tests on a real server run the
 * same code through this, so a right that is missing shows in both.
 */
import type { DataError, DataFilter, DataRow, DataValue } from '../shared/host.ts';

export type Values = Readonly<Record<string, DataValue>>;
export type Table = 'weeks' | 'shifts' | 'shift_notes';
export interface Changed {
  key: string;
  ok: boolean;
  error?: DataError;
}

export interface Ports {
  list: (table: string, filter?: readonly DataFilter[]) => Promise<readonly DataRow[]>;
  get: (table: string, key: string) => Promise<DataRow | null>;
  create: (table: Table, values: Values) => Promise<DataRow>;
  /** A week with its shifts: all of them or none. */
  createWeek: (values: Values, shifts: readonly Values[]) => Promise<DataRow>;
  update: (table: Table, key: string, values: Values) => Promise<DataRow>;
  /** Each row in a save of its own, and only from the state it was seen in. */
  changeEach: (table: Table, keys: readonly string[], values: Values, from: string) => Promise<readonly Changed[]>;
  remove: (table: Table, key: string) => Promise<void>;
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
export const refusalOf = (caught: unknown): DataError => (caught instanceof Refusal ? caught.said : { code: 'CLIENT_ERROR', message: String(caught) });
