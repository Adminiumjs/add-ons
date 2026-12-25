/** The ports over the dashboard's own data kit. */
import dataKit from '@adminium/add-on-contracts/runtime/data';
import type { AddOnDataHooks } from '@adminium/add-on-contracts/runtime';
import { useMemo, useRef } from 'react';

import { api, asDataError, listAll, useRead, useTreeWrite, useWrite, type DataFilter, type DataRow } from '../shared/host.ts';
import { Refusal, type FilePorts, type Ports } from './ports.ts';

/** Whatever the kit throws, as a refusal with Adminium's code. Too many requests in a minute are waited out a little. */
export async function said<T>(act: () => Promise<T>, tries = 4): Promise<T> {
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

/**
 * Every row there is, or none: a list that stopped at its most would leave
 * somebody's hours out of a sum, and nobody would see it.
 */
const MOST = 100_000;
async function whole(read: ReturnType<typeof useRead>, table: string, filter: readonly DataFilter[]): Promise<readonly DataRow[]> {
  const rows = await said(() => listAll(read, table, { filter, sort: byId }, MOST));
  if (rows.length >= MOST) throw new Refusal({ code: 'CLIENT_ERROR', message: '' });
  return rows;
}

const byId = [{ column: 'id', direction: 'asc' as const }];

/** The same ports on every draw: a screen that keyed its reading on the kit's own objects would read without end. */
export function usePorts(): Ports {
  const read = useRead();
  const at = { corrections: useWrite('corrections'), weeks: useWrite('weeks'), week_private: useWrite('week_private'), sheets: useWrite('sheets') };
  const latest = useRef(at);
  latest.current = at;
  return useMemo<Ports>(
    () => ({
      list: (table, filter = []) => whole(read, table, filter),
      get: (table, key) => said(() => read.get(table, key)),
      create: async (table, values) => (await said(() => latest.current[table].create(values))).row,
      update: async (table, key, values) => (await said(() => latest.current[table].update(key, values))).row,
      changeEach: async (table, keys, values, from) =>
        (await said(() => latest.current[table].updateEach(keys, values, { from }))).map((one) => (one.ok ? { key: String(one.key), ok: true } : { key: String(one.key), ok: false, ...('error' in one ? { error: one.error } : {}) })),
    }),
    [read],
  );
}

const useUpload = (dataKit as unknown as Partial<AddOnDataHooks>).useUpload;
const post = (api as { post: (path: string, payload: unknown) => Promise<unknown> }).post;

export function useFilePorts(): FilePorts {
  const read = useRead();
  // Absent outside Adminium: a page's own tests stand in for it.
  const now = { tree: useTreeWrite('exports'), lines: useWrite('export_lines'), file: useUpload?.('exports', 'file') };
  const latest = useRef(now);
  latest.current = now;
  return useMemo<FilePorts>(
    () => ({
      list: (table, filter = []) => whole(read, table, filter),
      createFile: async (values, lines) => (await said(() => latest.current.tree.create({ values, children: { export_lines: lines.map((one) => ({ values: one })) } }))).row,
      addLines: async (lines) => {
        const results = await said(() => latest.current.lines.createEach(lines));
        for (const one of results) if ('error' in one) throw new Refusal(one.error);
        return lines.filter((_line, index) => results[index]?.ok !== true);
      },
      keepFile: async (exportId, name, text) => void (await said(() => latest.current.file!.upload(exportId, new Blob([text], { type: 'text/csv' }), { name }))),
      addressOf: async (ref) => {
        const { data } = (await said(() => post('/api/v1/files/resolve', { refs: [ref] }))) as { data?: Record<string, { id?: unknown } | null> };
        const id = data?.[ref]?.id;
        return typeof id === 'string' ? `/api/v1/files/${encodeURIComponent(id)}/content` : null;
      },
    }),
    [read],
  );
}
