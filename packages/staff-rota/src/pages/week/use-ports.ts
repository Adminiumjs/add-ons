/** The ports over the dashboard's own data kit. */
import { useMemo } from 'react';

import { asDataError, listAll, useRead, useTreeWrite, useWrite } from '../shared/host.ts';
import { Refusal, type Ports } from './ports.ts';

/** Whatever the kit throws, as a refusal with Adminium's code. */
const said = async <T>(act: Promise<T>): Promise<T> =>
  act.catch((caught: unknown) => {
    throw new Refusal(asDataError(caught));
  });

export function usePorts(): Ports {
  const read = useRead();
  const weeks = useWrite('weeks');
  const shifts = useWrite('shifts');
  const notes = useWrite('shift_notes');
  const tree = useTreeWrite('weeks');
  return useMemo<Ports>(() => {
    const at = { weeks, shifts, shift_notes: notes };
    return {
      list: (table, filter = []) => said(listAll(read, table, { filter, sort: [{ column: 'id', direction: 'asc' }] })),
      get: (table, key) => said(read.get(table, key)),
      create: async (table, values) => (await said(at[table].create(values))).row,
      createWeek: async (values, rows) => (await said(tree.create({ values, children: { shifts: rows.map((one) => ({ values: one })) } }))).row,
      update: async (table, key, values) => (await said(at[table].update(key, values))).row,
      changeEach: async (table, keys, values, from) =>
        (await said(at[table].updateEach(keys, values, { from }))).map((one) => (one.ok ? { key: String(one.key), ok: true } : { key: String(one.key), ok: false, ...('error' in one ? { error: one.error } : {}) })),
      remove: (table, key) => said(at[table].remove(key)),
    };
  }, [read, weeks, shifts, notes, tree]);
}
