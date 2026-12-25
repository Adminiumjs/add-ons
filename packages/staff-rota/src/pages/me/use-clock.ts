/** The clock on this phone: what it shows, and one press at a time. */
import { useEffect, useMemo, useRef, useState } from 'react';

import { BACK, clockNow, pressesIn, TAP, tapOf, type Clock, type Kind, type Pressed } from './clock.ts';
import { everyId, staysIn, takenBack, type Mine, type Stay } from './mine.ts';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { stillAt } from './still.ts';
import type { MeRead } from './use-me.ts';

/** How long "Noted" stays with its *Undo*. */
export const UNDO_FOR = 10_000;

export interface TheClock {
  clock: Clock;
  stays: readonly Stay[];
  loading: boolean;
  /** The press of a moment ago, while it can still be taken back. */
  noted: Pressed | null;
  /** What waits on this phone, and what Adminium did not take. */
  waiting: readonly Pressed[];
  refused: readonly Pressed[];
  press: (where: Mine, kind: Kind, breakSaid?: boolean) => void;
  undo: (press: Pressed) => void;
  /** Said once, after a press was taken back. */
  back: boolean;
}

export function useClock(read: MeRead): TheClock {
  const { me, phone, now, today } = read;
  const rows = useRows('lately', me === null || me.all.length === 0 ? null : ask.lately(everyId(me), today));
  const stays = useMemo(() => (me === null ? [] : staysIn(me, rows.rows)), [me, rows.rows]);
  const presses = useMemo(() => pressesIn(phone.lines), [phone.lines]);
  const [, look] = useState(0);
  const [back, setBack] = useState(false);
  const last = useRef(0);

  const undone = new Set(presses.flatMap((one) => one.undoes ?? []));
  const at = Math.max(now, Date.now());
  const newest = presses.at(-1);
  const noted = newest !== undefined && newest.state !== 'refused' && newest.undoes === null && !undone.has(newest.lineId) && at - newest.at < UNDO_FOR ? newest : null;
  // The words go when their time is over, not at the next look at the clock.
  useEffect(() => {
    if (noted === null) return;
    const timer = setTimeout(() => look((turn) => turn + 1), Math.max(0, noted.at + UNDO_FOR - Date.now()) + 30);
    return () => clearTimeout(timer);
  }, [noted?.lineId]);
  useEffect(() => {
    if (!back) return;
    const timer = setTimeout(() => setBack(false), 6000);
    return () => clearTimeout(timer);
  }, [back]);

  const send = (where: Mine, kind: Kind, breakSaid: boolean, undoes?: string): void => {
    const moment = Date.now();
    // Two presses of one thumb are one press.
    if (moment - last.current < 600) return;
    last.current = moment;
    void phone.keep(TAP, 'taps', tapOf(where, kind, moment, breakSaid), undefined, { zone: where.zone, ...(undoes === undefined ? {} : { undoes }) }).catch(() => void phone.queue.send());
  };
  const clock = me === null ? { state: 'out' as const, since: null, inSince: null, memberId: null, outAt: null } : clockNow(me, stays, presses, at, stillAt(at));
  const lastStay = stays.filter((stay) => stay.inAt !== null).sort((a, b) => b.inAt! - a.inAt!)[0];
  // In by mistake and taken back: they were never here, so nothing says "Out".
  const never = clock.state === 'out' && ((newest?.kind === 'out' && newest.undoes !== null) || (lastStay !== undefined && takenBack(lastStay) && presses.every((one) => one.at <= (lastStay.outAt ?? 0) + 60_000)));
  return {
    clock: never ? { ...clock, outAt: null } : clock,
    stays,
    loading: rows.loading,
    noted,
    waiting: presses.filter((one) => one.state === 'waiting'),
    refused: presses.filter((one) => one.state === 'refused'),
    press: (where, kind, breakSaid = false) => (setBack(false), send(where, kind, breakSaid)),
    undo: (press) => {
      void (async () => {
        // Not sent yet: it is simply gone.
        const gone = press.state === 'waiting' && (await phone.queue.remove(press.lineId));
        const where = me?.all.find((one) => one.id === press.memberId);
        if (!gone && where !== undefined) {
          last.current = 0;
          send(where, BACK[press.kind], false, press.lineId);
        }
        setBack(true);
      })();
    },
    back,
  };
}
