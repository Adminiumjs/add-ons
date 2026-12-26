/** How a save of the phone reaches Adminium: once, whatever becomes of its answer. */
import type { QueueSessionResult } from '@adminium/add-on-contracts/runtime';

import { LATE } from './clock.ts';
import type { QueueSession } from './kept/offline.ts';
import { NoAnswer } from './ports.ts';

/** No answer, or an answer that says nothing about the save. */
export const unheard = (caught: unknown): boolean => caught instanceof TypeError || caught instanceof NoAnswer || (typeof caught === 'object' && caught !== null && Number((caught as { status?: unknown }).status) >= 500);

/**
 * The host's session, with one thing a rota needs: a press says when it is
 * sent whether it comes late, which only the phone knows. Every table a phone
 * writes keeps the key it was sent with, so the same words sent twice are
 * said once.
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
    create: (table, values, key) => {
      const said = table === 'taps' ? { ...values, late: host.now().getTime() - Date.parse(String(values['said_at'])) > LATE } : values;
      return host.create(table, said, key);
    },
  };
}
