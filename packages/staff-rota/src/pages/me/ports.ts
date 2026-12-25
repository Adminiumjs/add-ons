/**
 * WHAT THE PHONE ASKS OF ADMINIUM, as the person who is signed in. The
 * screens and the tests on a real server run the same questions and the same
 * saves through this, so a right that is missing shows in both.
 */
import type { DataFilter, DataRow, DataValue } from '../shared/host.ts';

export type Values = Readonly<Record<string, DataValue>>;
/** One list the phone reads, said once: a screen draws from it and a test asks it. */
export interface Question {
  table: string;
  filter: readonly DataFilter[];
  sort?: readonly { column: string; direction: 'asc' | 'desc' }[];
}

export interface MePorts {
  ask: (question: Question) => Promise<readonly DataRow[]>;
  create: (table: 'shift_answers' | 'corrections' | 'availability', values: Values) => Promise<DataRow>;
  /** Kept under its key: sent again after an answer that never came, it is the row the first one made. */
  once: (table: 'requests' | 'taps', values: Values, key: string) => Promise<DataRow>;
  /** A request moved on, and only from the state it was seen in. */
  move: (id: string, from: string, values: Values) => Promise<void>;
  remove: (table: 'availability', id: string) => Promise<void>;
}

/** Nothing was heard back: it may have been saved, or not. */
export class NoAnswer extends Error {
  override readonly name = 'NoAnswerError';
}

export const keyIn = (id: string): DataValue => (/^\d+$/.test(id) ? Number(id) : id);
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export const newKey = (): string => [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => LETTERS[byte % 64]!).join('');
