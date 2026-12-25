/**
 * WHAT THE WEEK ASKS OF ADMINIUM: reads and saves, one save each, as the
 * person who is signed in. The screens and the tests on a real server run the
 * same code through this, so a right that is missing shows in both.
 */
import type { DataError, DataFilter, DataRow, DataValue } from '../shared/host.ts';

export type Values = Readonly<Record<string, DataValue>>;
export type Table = 'away' | 'weeks' | 'week_private' | 'shifts' | 'shift_notes' | 'shift_answers' | 'offers';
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
  /** Of these people and times, the places in the list of those who have a shift at another place then. Tried, and never saved. */
  busy: (placeId: DataValue, lines: readonly Values[]) => Promise<readonly number[]>;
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

/** What Adminium said of a question about who is busy: the marked lines, or a refusal where it could not say. */
export function busyIn(reply: unknown): readonly number[] {
  const [said] = (reply as { postings?: readonly { state?: string; notes?: readonly { line?: number }[] }[] } | null)?.postings ?? [];
  if (said?.state !== 'ok') throw new Refusal({ code: 'CLIENT_ERROR', message: '' });
  return (said.notes ?? []).flatMap(({ line }) => (line === undefined ? [] : [line]));
}
