/**
 * TWO DOORS OF ADMINIUM: the presses a shared tablet kept because the PIN did
 * not fit, and "work it out again" for taps nobody's hours were made of.
 */
import dataKit from '@adminium/add-on-contracts/runtime/data';

import { momentOf } from '../../shared/time.ts';
import { yes } from '../../ledger/read.ts';
import { api } from '../shared/host.ts';
import { DOOR as AT, doorQuery, tabletsHere, type Tablet } from '../shared/pin-door.ts';
import type { SetUp } from './data.ts';
import { said } from './use-ports.ts';

const http = api as { get: (path: string) => Promise<unknown>; post: (path: string, payload: unknown) => Promise<unknown> };

/** One press a tablet kept. */
export interface Noted {
  id: string;
  tablet: { id: string; label: string };
  placeId: string;
  memberId: string | null;
  name: string;
  act: string | null;
  saidAt: number;
  receivedAt: number;
  why: string;
  /** It fits the shift that was planned: looked at first, and never closed with the rest. */
  fits: boolean | null;
}
export interface Doors {
  noted: (setUp: SetUp) => Promise<{ presses: readonly Noted[]; more: boolean }>;
  tablets: (setUp: SetUp) => Promise<readonly Tablet[]>;
  /** Counts one press, or closes it. `act`: what was pressed, where nobody knows. */
  settle: (id: string, count: boolean, act?: string) => Promise<void>;
  /** "None of these count": what a tablet handed in between two moments, but for what fits a shift. */
  closeAll: (tablet: string, from: number, to: number) => Promise<{ closed: number; left: number }>;
  workOut: (tapId: string) => Promise<'made' | 'nothing' | 'not-due' | 'refused'>;
}

const text = (value: unknown): string => (value === null || value === undefined ? '' : String(value));
const row = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {});
const rows = (value: unknown): Record<string, unknown>[] => (Array.isArray(value) ? value.map(row) : []);

export const notedIn = (one: Record<string, unknown>): Noted => {
  const [device, person] = [row(one['device']), one['person'] === null ? null : row(one['person'])];
  return { id: text(one['id']), tablet: { id: text(device['id']), label: text(device['label']) }, placeId: text(one['place']), memberId: person === null ? null : text(person['row']), name: person === null ? '' : text(person['name']), act: one['act'] === null || one['act'] === undefined ? null : text(one['act']), saidAt: momentOf(one['saidAt']) ?? 0, receivedAt: momentOf(one['receivedAt']) ?? 0, why: text(one['why']), fits: typeof one['fits'] === 'boolean' ? one['fits'] : null };
};

/** Questions about hours are asked all the same where the presses cannot be read. */
const orNone = async <T>(ask: () => Promise<T>, none: T): Promise<T> => {
  try {
    return await ask();
  } catch {
    return none;
  }
};
/** No shared tablet, no presses: then nobody asks for them. */
const hasTablet = (setUp: SetUp): boolean => yes(setUp.settings['tablet']);

type Ask = (one: { table: string; key: string; posting: string }) => Promise<{ state: 'made' | 'nothing' | 'not-due' | 'refused' }>;
const { useWorkOutAgain } = dataKit as unknown as { useWorkOutAgain: (ledger: string) => { ask: Ask } };

export const DOORS: Omit<Doors, 'workOut'> = {
  noted: (setUp) =>
    !hasTablet(setUp)
      ? Promise.resolve({ presses: [], more: false })
      : orNone(async () => {
          const reply = row(await http.get(`/api/v1/pin-noted?${doorQuery()}`));
          return { presses: rows(reply['data']).map(notedIn), more: reply['more'] === true };
        }, { presses: [], more: false }),
  tablets: (setUp) => (!hasTablet(setUp) ? Promise.resolve([]) : orNone(async () => (await tabletsHere()).tablets, [])),
  settle: async (id, count, act) => void (await said(() => http.post(`/api/v1/pin-noted/${encodeURIComponent(id)}/settle`, { count, ...(act === undefined ? {} : { act }) }))),
  closeAll: async (tablet, from, to) => {
    const reply = row(await said(() => http.post('/api/v1/pin-noted/close', { ...AT, tablet, from: new Date(from).toISOString(), to: new Date(to).toISOString() })));
    const answer = 'closed' in reply ? reply : row(reply['data']);
    return { closed: Number(answer['closed'] ?? 0), left: Number(answer['left'] ?? 0) };
  },
};

export function useDoors(): Doors {
  const again = useWorkOutAgain('hours');
  return { ...DOORS, workOut: async (tapId) => (await said(() => again.ask({ table: 'taps', key: tapId, posting: 'worked-out' }))).state };
}
