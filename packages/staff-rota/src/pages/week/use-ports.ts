/** The ports over the dashboard's own data kit. */
import { useMemo, useRef } from 'react';

import { asDataError, listAll, useRead, useTreeWrite, useWrite } from '../shared/host.ts';
import { inUse } from '../shared/in-use.ts';
import { busyIn, Refusal, type Ports } from './ports.ts';

/**
 * Whatever the kit throws, as a refusal with Adminium's code. Too many
 * requests in a minute are waited out a little: nobody who takes sixty shifts
 * back should be left with half of them.
 */
async function said<T>(act: () => Promise<T>, tries = 3): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await act();
    } catch (caught) {
      const error = asDataError(caught);
      if (error.code !== 'RATE_LIMITED' || attempt >= tries) throw new Refusal(error);
      await new Promise((resolve) => setTimeout(resolve, 4000));
    }
  }
}

/** The same ports on every draw: the kit hands new objects while it saves, and a screen that keyed its reading on those would read without end. */
export function usePorts(): Ports {
  const read = useRead();
  const at = { away: useWrite('away'), weeks: useWrite('weeks'), week_private: useWrite('week_private'), shifts: useWrite('shifts'), shift_notes: useWrite('shift_notes'), shift_answers: useWrite('shift_answers'), offers: useWrite('offers') };
  const tree = useTreeWrite('weeks');
  const asks = useTreeWrite('busy_asks');
  const latest = useRef({ at, tree, asks });
  latest.current = { at, tree, asks };
  return useMemo<Ports>(() => {
    const now = () => latest.current;
    return {
      list: async (table, filter = []) => inUse(await said(() => listAll(read, table, { filter, sort: [{ column: 'id', direction: 'asc' }] })), filter),
      get: (table, key) => said(() => read.get(table, key)),
      create: async (table, values) => (await said(() => now().at[table].create(values))).row,
      createWeek: async (values, rows) => (await said(() => now().tree.create({ values, children: { shifts: rows.map((one) => ({ values: one })) } }))).row,
      update: async (table, key, values) => (await said(() => now().at[table].update(key, values))).row,
      changeEach: async (table, keys, values, from) =>
        (await said(() => now().at[table].updateEach(keys, values, { from }))).map((one) => (one.ok ? { key: String(one.key), ok: true } : { key: String(one.key), ok: false, ...('error' in one ? { error: one.error } : {}) })),
      remove: (table, key) => said(() => now().at[table].remove(key), 16),
      busy: async (placeId, lines) => busyIn(await said(() => now().asks.dryRun({ values: { place_id: placeId }, children: { busy_lines: lines.map((one) => ({ values: one })) } }))),
    };
  }, [read]);
}
