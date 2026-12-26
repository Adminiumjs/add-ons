/** Who of a place is already busy at a time, asked while somebody is chosen for it. */
import { useEffect, useState } from 'react';

import type { PlaceWeek, SetUp } from './data.ts';
import { busyThen } from './elsewhere.ts';
import type { Ports } from './ports.ts';

const NOBODY: ReadonlySet<string> = new Set();

export function useBusyThen(ports: Ports, setUp: SetUp, at: PlaceWeek | undefined, time: { day: string; startsAt: number; endsAt: number } | null): ReadonlySet<string> {
  const [found, setFound] = useState<{ key: string; members: ReadonlySet<string> } | null>(null);
  // A planner reads every place, and has the shift itself on the screen.
  const key = setUp.reader.planner || at === undefined || time === null || time.endsAt <= time.startsAt ? null : [at.place.id, time.day, time.startsAt, time.endsAt].join('|');
  useEffect(() => {
    if (key === null || at === undefined || time === null) return;
    let here = true;
    const members = setUp.members.filter((member) => member.placeId === at.place.id && member.active).map((member) => member.id);
    // Times are typed figure by figure: what is asked about is the one that stays.
    const timer = setTimeout(() => {
      void busyThen(ports, at.place.id, members.map((memberId) => ({ memberId, day: time.day, startsAt: time.startsAt, endsAt: time.endsAt }))).then((busy) => here && setFound({ key, members: new Set(members.filter((_, i) => busy[i] === true)) }));
    }, 200);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [ports, key, setUp]);
  return found !== null && found.key === key ? found.members : NOBODY;
}
