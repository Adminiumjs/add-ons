/**
 * WHOSE LAST DAY IS OVER. A day set ahead ends nothing by itself: no clock
 * runs in an add-on. So the first page a planner opens after it takes the
 * places and the account away: "Week" and "People", those they open most.
 */
import { useEffect, useRef } from 'react';

import { useWrite, type DataValue } from './host.ts';

export interface Leaver {
  personId: string;
  /** The memberships still in use. */
  members: readonly string[];
}
type Change = (key: string, values: Readonly<Record<string, DataValue>>) => Promise<unknown>;

/** The places first: cut short in between, the person is still found the next time. */
export async function letGo(change: { members: Change; people: Change }, leaver: Leaver): Promise<void> {
  for (const id of leaver.members) await change.members(id, { active: false });
  await change.people(leaver.personId, { active: false, user_id: null });
}

/** The memberships of those whose last day is over, by person. */
export function leaversIn(members: readonly { id: string; personId: string; active: boolean; leftOn: string | null }[], today: string): readonly Leaver[] {
  const out = new Map<string, string[]>();
  for (const one of members) if (one.active && one.leftOn !== null && one.leftOn < today) out.set(one.personId, [...(out.get(one.personId) ?? []), one.id]);
  return [...out].map(([personId, ids]) => ({ personId, members: ids }));
}

/** Takes away what has ended, once, and says nothing: "People" names them. A failure is tried again the next time. */
export function useLeavers(leavers: readonly Leaver[], after: () => void): void {
  const [members, people] = [useWrite('members'), useWrite('people')];
  const begun = useRef(false);
  const latest = useRef({ members, people, after });
  latest.current = { members, people, after };
  useEffect(() => {
    if (leavers.length === 0 || begun.current) return;
    begun.current = true;
    void (async () => {
      const now = latest.current;
      for (const one of leavers) await letGo({ members: (key, values) => now.members.update(key, values), people: (key, values) => now.people.update(key, values) }, one);
      now.after();
    })().catch(() => undefined);
  }, [leavers]);
}
