/**
 * WHAT THE OFFICE ASKS OF ADMINIUM: reads and saves, one save each, as the
 * person who is signed in. The screens and the tests on a real server run the
 * same code through this, so a right that is missing shows in both.
 */
import type { MailClock } from '../../shared/mail-clock.ts';
import type { DataError, DataFilter, DataRow, DataValue } from '../../shared/host.ts';

export type Values = Readonly<Record<string, DataValue>>;
export type Table = 'runs' | 'stops' | 'stop_items' | 'handovers' | 'tries' | 'late_acts' | 'addresses' | 'proofs' | 'removals' | 'messages';
export interface Changed {
  key: string;
  ok: boolean;
  error?: DataError;
}
export interface Sort {
  column: string;
  direction: 'asc' | 'desc';
}

export interface Ports {
  /** Every row a question answers. */
  list: (table: string, filter?: readonly DataFilter[]) => Promise<readonly DataRow[]>;
  /** The first few rows of a question that may have thousands. */
  few: (table: string, filter: readonly DataFilter[], sort: Sort, count: number) => Promise<readonly DataRow[]>;
  get: (table: string, key: string) => Promise<DataRow | null>;
  create: (table: Table, values: Values) => Promise<DataRow>;
  update: (table: Table, key: string, values: Values) => Promise<DataRow>;
  /** Each row in a save of its own, and only from the state it was seen in. */
  changeEach: (table: Table, keys: readonly string[], values: Values, from: string) => Promise<readonly Changed[]>;
  remove: (table: Table, key: string) => Promise<void>;
  /** The towns of up to 200 addresses, by their number in the list Adminium brings along; null where it knows none. Nobody outside is asked. */
  towns: (items: readonly { town: string; country: string | null }[]) => Promise<readonly (number | null)[]>;
  /** Which clock the mails are written by, as far as this Adminium says. */
  clock: () => Promise<MailClock>;
  /** The private link of a stop's page for its customer. */
  link: (stopId: string) => Promise<string>;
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
