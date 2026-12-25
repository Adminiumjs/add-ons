/** The open shifts somebody could take: at their places, for their jobs, not begun, and not at a time they already work. */
import { useMemo } from 'react';

import type { DataError } from '../shared/host.ts';
import { membershipIds, placeIds, shiftsIn, type Shift } from './model.ts';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { refusedIn, type MeRead } from './use-me.ts';
import type { MyShifts } from './use-shifts.ts';

/** The jobs somebody is trained for at a place; nobody wrote any down: every one. */
export function canDo(trained: ReadonlyMap<string, ReadonlySet<string>>, memberId: string, jobId: string | null): boolean {
  const jobs = trained.get(memberId);
  return jobs === undefined || jobs.size === 0 || jobId === null || jobs.has(jobId);
}
export const trainedIn = (rows: readonly Readonly<Record<string, unknown>>[]): ReadonlyMap<string, ReadonlySet<string>> => {
  const out = new Map<string, Set<string>>();
  for (const row of rows) out.set(String(row['member_id']), (out.get(String(row['member_id'])) ?? new Set()).add(String(row['job_id'])));
  return out;
};

export interface OpenOnes {
  shifts: readonly Shift[];
  loading: boolean;
  error: DataError | null;
  refetch: () => void;
}
export function useOpenShifts({ me, today, now }: MeRead, own: MyShifts): OpenOnes {
  const on = me !== null && me.mine.length > 0;
  const rows = useRows('open', on ? ask.open(placeIds(me), today) : null);
  const jobs = useRows('trained', on ? ask.trained(membershipIds(me)) : null);
  const trained = useMemo(() => trainedIn(jobs.rows), [jobs.rows]);
  const shifts = useMemo(
    () =>
      me === null
        ? []
        : shiftsIn(me, rows.rows).filter((shift) => {
            const member = me.mine.find((one) => one.placeId === shift.placeId);
            return shift.state === 'open' && shift.memberId === null && shift.startsAt > now && member !== undefined && canDo(trained, member.id, shift.jobId) && !own.shifts.some((one) => one.startsAt < shift.endsAt && shift.startsAt < one.endsAt);
          }),
    [me, rows.rows, trained, own.shifts, now],
  );
  return { shifts, loading: rows.loading || jobs.loading, error: refusedIn(rows), refetch: rows.refetch };
}
