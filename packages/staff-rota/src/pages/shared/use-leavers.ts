/** What `leaving.ts` finds, done by the page that is open. */
import { useEffect, useRef } from 'react';

import { useWrite } from './host.ts';
import { letGo, type Leaver } from './leaving.ts';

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
