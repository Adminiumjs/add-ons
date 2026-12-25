/**
 * THE LINE BETWEEN THE PHONE AND ADMINIUM. A press is written on the phone
 * before it is sent, with a key made at the press: sent again after an answer
 * that never came it is still one press, and one that could not be sent waits
 * here and says so. The waiting list is Adminium's own (`kept/offline.ts`).
 *
 * It belongs to the tab and not to one screen: somebody who clocks out in a
 * cellar and goes on to another page still has it sent when the line is back.
 */
import dataKit from '@adminium/add-on-contracts/runtime/data';
import type { QueueSessionResult } from '@adminium/add-on-contracts/runtime';
import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';

import { asDataError, listAll, useRead, useWrite, type DataValue } from '../shared/host.ts';
import { Refusal } from '../week/ports.ts';
import { openQueue, phoneStore, type Queue, type QueueLine } from './kept/offline.ts';
import { newKey, NoAnswer, type MePorts, type Values } from './ports.ts';
import { sessionFor, unheard, type Plain } from './session.ts';

const useQueueSession = (dataKit as unknown as { useQueueSession: () => QueueSessionResult }).useQueueSession;

const open = new Map<string, { queue: Queue; plain: { current: Plain } }>();

function queueFor(host: QueueSessionResult, plain: Plain): Queue {
  const had = open.get(host.storeName);
  if (had !== undefined) {
    had.plain.current = plain;
    return had.queue;
  }
  const store = phoneStore(host.storeName);
  const latest = { current: plain };
  const queue = openQueue({ session: sessionFor(host, () => latest.current, asDataError), store });
  open.set(host.storeName, { queue, plain: latest });
  const stop = queue.watch();
  // Signed out in another tab: what was kept is gone, and the next person or the next sign-in begins anew.
  store.onGone?.(() => {
    stop();
    open.delete(host.storeName);
  });
  return queue;
}
/** For tests: forgets every open waiting list. */
export const forgetQueues = (): void => open.clear();

/** Whose phone this is. The host names the store after the person, so it is known without asking, also without a signal. */
export const personOf = (session: Pick<QueueSessionResult, 'storeName' | 'connectionId'>): string => session.storeName.slice(session.storeName.indexOf(`:${session.connectionId}:`) + session.connectionId.length + 2);

export interface Phone {
  userId: string;
  ports: MePorts;
  queue: Queue;
  lines: readonly QueueLine[];
  /** Nothing gets through right now. */
  offline: boolean;
  /** Keeps a save on the phone and sends it: what somebody cannot say again later. */
  keep: (kind: string, table: 'taps' | 'corrections' | 'availability', values: Values, key?: string, meta?: Record<string, unknown>) => Promise<QueueLine>;
}

export function usePhone(): Phone {
  const session = useQueueSession();
  const read = useRead();
  const writes = { shift_answers: useWrite('shift_answers'), corrections: useWrite('corrections'), availability: useWrite('availability'), requests: useWrite('requests') };
  const latest = useRef({ writes, session });
  latest.current = { writes, session };
  const plain = useCallback<Plain>(async (table, values) => (await latest.current.writes[table as keyof typeof writes].create(values)).row, []);
  const queue = queueFor(session, plain);
  const lines = useSyncExternalStore(queue.subscribe, queue.lines);
  const offline = useSyncExternalStore(queue.subscribe, queue.offline);
  const ports = useMemo<MePorts>(() => {
    const said = async <T>(act: () => Promise<T>): Promise<T> => {
      try {
        return await act();
      } catch (caught) {
        if (unheard(caught)) throw new NoAnswer('no answer');
        throw caught instanceof Refusal ? caught : new Refusal(asDataError(caught));
      }
    };
    const now = () => latest.current.writes;
    return {
      ask: ({ table, filter, sort }) => said(() => listAll(read, table, { filter, ...(sort === undefined ? {} : { sort }) })),
      create: async (table, values) => (await said(() => now()[table].create(values))).row,
      once: async (table, values, key) => {
        const saved = await said(() => latest.current.session.create(table, values, key));
        if (saved.state === 'saved') return saved.row;
        if (saved.state === 'unknown') throw new NoAnswer('no answer');
        throw new Refusal({ code: saved.error.code, message: saved.error.message, ...(typeof saved.error.details === 'object' && saved.error.details !== null ? { details: saved.error.details as Readonly<Record<string, unknown>> } : {}) });
      },
      move: async (id, from, values) => {
        const [result] = await said(() => now().requests.updateEach([id], values, { from }));
        if (result?.ok === true) return;
        const error = result !== undefined && 'error' in result ? result.error : { code: 'CLIENT_ERROR', message: '' };
        // A change of rows answers a lost line as a refusal of the row.
        if (error.code === 'CLIENT_ERROR' || error.code === 'INTERNAL') throw new NoAnswer('no answer');
        throw new Refusal(error);
      },
      remove: async (table, id) => {
        try {
          await said(() => now()[table].remove(id));
        } catch (caught) {
          // Taken away already: from the other phone, or by the first of two presses.
          if (!(caught instanceof Refusal) || caught.said.code !== 'NOT_FOUND') throw caught;
        }
      },
    };
  }, [read]);
  const keep = useCallback<Phone['keep']>(
    async (kind, table, values, key, meta) => {
      const { line } = await queue.add({ kind, op: { type: 'create', table, values: values as Record<string, DataValue>, key: key ?? newKey() }, ...(meta === undefined ? {} : { meta }) });
      return line;
    },
    [queue],
  );
  return { userId: personOf(session), ports, queue, lines, offline, keep };
}
