/** Who this is, where they work, what time it is, and whether anything gets through. */
import { useEffect, useMemo, useRef, useState } from 'react';

import { useLiveTable, useLocaleTag, type AddOnTranslate, type DataError } from '../shared/host.ts';
import { sayIn, type Say } from '../week/say.ts';
import { meIn, placeIds, todayIn, type Me } from './mine.ts';
import { usePhone, type Phone } from './phone.ts';
import { ask } from './questions.ts';
import { useRows, type Rows } from './rows.ts';

/** The time, looked at often enough that a minute on the screen is the minute on the wall, and at once when the phone is taken out again. */
export function useNow(every = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const look = (): void => setNow(Date.now());
    const timer = setInterval(look, every);
    document.addEventListener('visibilitychange', look);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', look);
    };
  }, [every]);
  return now;
}

/** Whether a read failed because nothing came back, and not because Adminium said no. */
export const lost = (error: DataError | null): boolean => error !== null && ['CLIENT_ERROR', 'INTERNAL', 'UPSTREAM_ERROR', 'BAD_GATEWAY', 'SERVICE_UNAVAILABLE'].includes(error.code);

/** When Adminium was last heard: what the rows on the screen are as of, once it is not heard any more. */
function useHeard(hears: boolean, now: number): number {
  const heard = useRef(now);
  // A phone that slept does not look, so the time stands still at the last look that was answered.
  if (hears) heard.current = now;
  return heard.current;
}

export interface MeRead {
  phone: Phone;
  me: Me | null;
  now: number;
  today: string;
  say: Say;
  placeName: (placeId: string) => string;
  /** The person staff ask at a place, if the planner named one. */
  contactOf: (placeId: string) => string | null;
  /** Set while nothing gets through: since when the screen is as it is. */
  asOf: number | null;
  loading: boolean;
  error: DataError | null;
  retry: () => void;
}

export function useMe(t: AddOnTranslate): MeRead {
  const phone = usePhone();
  const now = useNow();
  const locale = useLocaleTag();
  const say = useMemo(() => sayIn(t, locale), [t, locale]);
  const memberships = useRows('me', ask.memberships(phone.userId));
  const me = useMemo(() => (memberships.loading || (memberships.rows.length === 0 && memberships.error !== null) ? null : meIn(phone.userId, memberships.rows)), [phone.userId, memberships.rows, memberships.loading, memberships.error]);
  const places = useRows('places', me === null || me.mine.length === 0 ? null : ask.places(placeIds(me)));
  for (const table of ['members', 'shifts', 'shift_notes', 'requests', 'stints']) useLiveTable(table, { enabled: me !== null });
  const names = useMemo(() => new Map(places.rows.map((row) => [String(row['id']), String(row['name'])])), [places.rows]);
  const contacts = useMemo(() => new Map(places.rows.flatMap((row) => (row['contact_id'] === null || row['contact_id'] === undefined ? [] : [[String(row['id']), String(row['contact_id'])] as const]))), [places.rows]);
  const silent = phone.offline || lost(memberships.error) || lost(places.error);
  const heard = useHeard(!silent, now);
  return {
    phone,
    me,
    now,
    say,
    today: me === null ? '' : todayIn(me, now),
    placeName: (placeId) => names.get(placeId) ?? '',
    contactOf: (placeId) => contacts.get(placeId) ?? null,
    asOf: !silent && memberships.asOf === null ? null : (memberships.asOf?.getTime() ?? heard),
    loading: memberships.loading,
    error: me === null ? memberships.error : null,
    retry: () => {
      memberships.refetch();
      places.refetch();
    },
  };
}

/** The first refusal among some lists that is not the line's fault. */
export const refusedIn = (...lists: readonly Rows[]): DataError | null => lists.map((list) => list.error).find((error) => error !== null && !lost(error)) ?? null;
