/**
 * A LIST ON THE PHONE. Adminium keeps the lists this page names for the time
 * without a signal (`offline` in `src/manifest/pages.ts`): the page opens
 * again on the way to work, and says as of when its rows are.
 */
import dataKit from '@adminium/add-on-contracts/runtime/data';

import type { DataError, DataRow } from '../shared/host.ts';
import type { Question } from './ports.ts';

export interface Rows {
  rows: readonly DataRow[];
  loading: boolean;
  error: DataError | null;
  /** When these rows were read, where they are kept ones. */
  asOf: Date | null;
  refetch: () => void;
}
type UseKept = (name: string, options: { table: string; filter: Question['filter']; sort?: Question['sort']; enabled: boolean }) => Rows & { live: boolean };
const { useKept } = dataKit as unknown as { useKept: UseKept };

const NONE: Question = { table: 'members', filter: [] };
const nothing: readonly DataRow[] = [];

/** `name` tells one question of the page from another. Null asks nothing yet. */
export function useRows(name: string, question: Question | null, enabled = true): Rows {
  const { table, filter, sort } = question ?? NONE;
  const on = question !== null && enabled;
  const read = useKept(name, { table, filter, ...(sort === undefined ? {} : { sort }), enabled: on });
  return { rows: on ? read.rows : nothing, loading: on && read.loading, error: on ? read.error : null, asOf: read.live ? null : read.asOf, refetch: read.refetch };
}
