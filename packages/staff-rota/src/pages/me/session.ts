/** How a save of the phone reaches Adminium: once, whatever becomes of its answer. */
import type { QueueSaved, QueueSessionResult } from '@adminium/add-on-contracts/runtime';

import type { DataError, DataRow } from '../shared/host.ts';
import { LATE } from './clock.ts';
import type { QueueSession } from './kept/offline.ts';
import { NoAnswer, type Values } from './ports.ts';

export type Plain = (table: string, values: Values) => Promise<DataRow>;

/** No answer, or an answer that says nothing about the save. */
export const unheard = (caught: unknown): boolean => caught instanceof TypeError || caught instanceof NoAnswer || (typeof caught === 'object' && caught !== null && Number((caught as { status?: unknown }).status) >= 500);
const same = (a: unknown, b: unknown): boolean => {
  if (a === b || ((a === null || a === undefined || a === '') && (b === null || b === undefined || b === ''))) return true;
  const [x, y] = [a, b].map((one) => (typeof one === 'string' && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:/.test(one) ? Date.parse(one.includes('Z') || /[+-]\d{2}:?\d{2}$/.test(one) ? one : `${one.replace(' ', 'T')}Z`) : one));
  return String(x) === String(y);
};

/** Adminium could not work the hours out just then, too busy or being updated: nothing was saved, and nothing is wrong with the press. */
const LATER = new Set(['planner-failed', 'add-on-unavailable']);
const later = (saved: QueueSaved): QueueSaved => (saved.state === 'refused' && LATER.has(String((saved.error.details as Readonly<Record<string, unknown>> | undefined)?.['reason'])) ? { state: 'unknown' } : saved);

/**
 * The host's session, with two things a rota needs. A press says when it is
 * sent whether it comes late: only the phone knows. And a table that keeps no
 * key of what was sent is looked through first, so the same words sent twice
 * are still said once.
 */
export function sessionFor(host: QueueSessionResult, plain: () => Plain, errorOf: (caught: unknown) => DataError): QueueSession {
  return {
    connectionId: host.connectionId,
    now: host.now,
    update: host.update,
    act: host.act,
    get: host.get,
    list: host.list,
    call: host.call,
    create: async (table, values, key): Promise<QueueSaved> => {
      if (table === 'taps') return later(await host.create(table, { ...values, late: host.now().getTime() - Date.parse(String(values['said_at'])) > LATE }, key));
      if (table === 'requests') return host.create(table, values, key);
      const by = table === 'corrections' ? 'day' : 'member_id';
      let rows: readonly DataRow[] = [];
      try {
        rows = (await host.list(table, { where: { column: by, op: 'eq', value: values[by] }, limit: 200 })).rows as readonly DataRow[];
      } catch {
        // Whether it is there already cannot be known now, so it is not sent now.
        return { state: 'unknown' };
      }
      const had = rows.find((row) => (row['state'] === undefined || row['state'] === 'asked') && Object.entries(values).every(([column, value]) => same(row[column], value)));
      if (had !== undefined) return { state: 'saved', row: had };
      try {
        return { state: 'saved', row: await plain()(table, values as Values) };
      } catch (caught) {
        if (unheard(caught)) return { state: 'unknown' };
        const status = Number((caught as { status?: unknown } | null)?.status);
        return { state: 'refused', error: { status: Number.isFinite(status) ? status : 400, ...errorOf(caught) } };
      }
    },
  };
}
