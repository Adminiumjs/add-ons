/**
 * A LIST ON THE PHONE. On an Adminium that keeps a page for the time without
 * a signal the list is one of those kept; before that it is a plain one, and
 * what is on the screen stays there while the line is gone.
 */
import dataKit from '@adminium/add-on-contracts/runtime/data';

import { useRecords, type DataError, type DataRow } from '../shared/host.ts';
import type { Question } from './ports.ts';

export interface Rows {
  rows: readonly DataRow[];
  loading: boolean;
  error: DataError | null;
  /** When these rows were read, where they are kept ones. */
  asOf: Date | null;
  refetch: () => void;
}
interface KeptRows extends Rows {
  live: boolean;
}
type UseKept = (name: string, options: { table: string; filter: Question['filter']; sort?: Question['sort']; enabled: boolean; limit?: number }) => KeptRows;

/** The most rows a list of the host answers at once. */
const PAGE = 199;
const NONE: Question = { table: 'members', filter: [] };
const nothing: readonly DataRow[] = [];

function usePlain(_name: string, question: Question | null, enabled: boolean): Rows {
  const { table, filter, sort } = question ?? NONE;
  const on = question !== null && enabled;
  const options = { filter, ...(sort === undefined ? {} : { sort }), pageSize: PAGE };
  const first = useRecords(table, { ...options, enabled: on });
  // A large place has more shifts in a week than one page holds.
  const second = useRecords(table, { ...options, page: 2, enabled: on && first.hasMore });
  if (!on) return { rows: nothing, loading: false, error: null, asOf: null, refetch: () => undefined };
  return {
    rows: first.hasMore && second.rows.length > 0 ? [...first.rows, ...second.rows] : first.rows,
    loading: first.loading,
    error: first.error,
    asOf: null,
    refetch: () => {
      first.refetch();
      if (first.hasMore) second.refetch();
    },
  };
}

const useKept = (dataKit as unknown as { useKept?: UseKept }).useKept;
function useKeptRows(name: string, question: Question | null, enabled: boolean): Rows {
  const { table, filter, sort } = question ?? NONE;
  const on = question !== null && enabled;
  const read = useKept!(name, { table, filter, ...(sort === undefined ? {} : { sort }), enabled: on });
  return { rows: on ? read.rows : nothing, loading: on && read.loading, error: on ? read.error : null, asOf: read.live ? null : read.asOf, refetch: read.refetch };
}

/** `name` tells one question of the page from another. Null asks nothing yet. */
export const useRows: (name: string, question: Question | null, enabled?: boolean) => Rows = (name, question, enabled = true) => (useKept === undefined ? usePlain : useKeptRows)(name, question, enabled);
