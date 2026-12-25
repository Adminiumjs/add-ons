/** The person's own shifts, what changed about them, and who works beside them. */
import { useMemo } from 'react';

import { addDays } from '../../shared/time.ts';
import type { DataError, DataRow } from '../shared/host.ts';
import { awayIn, changesIn, isMine, membershipIds, placeIds, shiftsIn, standing, withWhom, type Away, type Change, type Shift } from './model.ts';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { refusedIn, type MeRead } from './use-me.ts';

/** How far ahead the phone reads: six weeks, more than a rota is ever out for. */
export const AHEAD = 41;
/** And back to the beginning of last week. */
export const BEFORE = 13;

export interface MyShifts {
  shifts: readonly Shift[];
  /** Theirs, and called off: shown as such where somebody would look for them. */
  cancelled: readonly Shift[];
  changes: readonly Change[];
  notes: readonly DataRow[];
  away: readonly Away[];
  loading: boolean;
  error: DataError | null;
  refetch: () => void;
}

export function useShifts({ me, today }: MeRead): MyShifts {
  const ids = me === null ? [] : membershipIds(me);
  const on = ids.length > 0;
  const rows = useRows('shifts', on ? ask.shifts(ids, addDays(today, -BEFORE), addDays(today, AHEAD)) : null);
  const notes = useRows('notes', on ? ask.notes(ids) : null);
  const answers = useRows('answers', on ? ask.answers(ids) : null);
  const away = useRows('away', on ? ask.away(ids, addDays(today, -BEFORE)) : null);
  const all = useMemo(() => (me === null ? [] : shiftsIn(me, rows.rows)), [me, rows.rows]);
  const shifts = useMemo(() => (me === null ? [] : standing(me, all)), [me, all]);
  // Until all three are there nothing is called new: a shift that was seen would flash up as changed.
  const known = !rows.loading && !notes.loading && !answers.loading && answers.error === null;
  const changes = useMemo(() => (me === null || !known ? [] : changesIn(me, notes.rows, answers.rows, shifts, today)), [me, known, notes.rows, answers.rows, shifts, today]);
  return {
    shifts,
    cancelled: useMemo(() => (me === null ? [] : all.filter((shift) => shift.state === 'cancelled' && isMine(me, shift.memberId))), [me, all]),
    changes,
    notes: notes.rows,
    away: useMemo(() => (me === null ? [] : awayIn(me, away.rows)), [me, away.rows]),
    loading: rows.loading,
    error: refusedIn(rows),
    refetch: () => {
      rows.refetch();
      notes.refetch();
      answers.refetch();
    },
  };
}

export interface Beside {
  others: readonly Shift[];
  nameOf: (personId: string) => string | null;
  names: (shift: Shift) => readonly string[];
  loading: boolean;
}
/** The colleagues' shifts of some days at the person's places. */
export function useBeside({ me }: MeRead, first: string, last: string, on = true): Beside {
  const ids = me === null ? [] : placeIds(me);
  const rows = useRows('beside', on && ids.length > 0 ? ask.colleagues(ids, first, last) : null);
  const people = useRows('people', on && ids.length > 0 ? ask.people() : null);
  const others = useMemo(() => (me === null ? [] : shiftsIn(me, rows.rows)), [me, rows.rows]);
  const names = useMemo(() => new Map(people.rows.map((row) => [String(row['id']), String(row['short_name'])])), [people.rows]);
  const nameOf = (personId: string): string | null => names.get(personId) ?? null;
  return { others, nameOf, names: (shift) => withWhom(shift, others, nameOf), loading: rows.loading || people.loading };
}

