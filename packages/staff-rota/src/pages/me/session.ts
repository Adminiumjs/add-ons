/** How a save of the phone reaches Adminium: once, whatever becomes of its answer. */
import type { QueueSaved, QueueSessionResult } from '@adminium/add-on-contracts/runtime';

import { LATE } from './clock.ts';
import type { QueueSession } from './kept/offline.ts';
import { NoAnswer } from './ports.ts';

/** No answer, or an answer that says nothing about the save. */
export const unheard = (caught: unknown): boolean => caught instanceof TypeError || caught instanceof NoAnswer || (typeof caught === 'object' && caught !== null && Number((caught as { status?: unknown }).status) >= 500);

/** Adminium could not work the hours out just then, too busy or being updated: nothing was saved, and nothing is wrong with the press. */
const LATER = new Set(['planner-failed', 'add-on-unavailable']);
const later = (saved: QueueSaved): QueueSaved => (saved.state === 'refused' && LATER.has(String((saved.error.details as Readonly<Record<string, unknown>> | undefined)?.['reason'])) ? { state: 'unknown' } : saved);

/**
 * The host's session, with two things a rota needs. A press says when it is
 * sent whether it comes late: only the phone knows. And hours that could not
 * be worked out just then are no refusal. Every table a phone writes keeps
 * the key it was sent with, so the same words sent twice are said once.
 */
export function sessionFor(host: QueueSessionResult): QueueSession {
  return {
    connectionId: host.connectionId,
    now: host.now,
    update: host.update,
    act: host.act,
    get: host.get,
    list: host.list,
    call: host.call,
    create: async (table, values, key): Promise<QueueSaved> => {
      const said = table === 'taps' ? { ...values, late: host.now().getTime() - Date.parse(String(values['said_at'])) > LATE } : values;
      return later(await host.create(table, said, key));
    },
  };
}
