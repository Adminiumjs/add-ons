/** What several screens of the phone say in the same way: a shift, who is there, what changed. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { joined, listed } from '../shared/marks.ts';
import { changeText, span, type Say } from '../week/say.ts';
import { clockAt } from '../week/when.ts';
import { Icon } from './frame.tsx';
import { zoneIn, type Change, type Me, type Shift } from './mine.ts';

export const jobAndPlace = (t: AddOnTranslate, shift: Pick<Shift, 'jobName' | 'placeId'>, placeName: (id: string) => string): string => joined(t, shift.jobName, placeName(shift.placeId));

/** At most six names: more are nobody to look for at the door. */
export function withText(t: AddOnTranslate, say: Say, names: readonly string[]): string | null {
  if (names.length === 0) return null;
  // "Tom R." is never cut in two at the end of a line.
  const whole = names.map((name) => name.replaceAll(' ', '\u00a0'));
  return names.length <= 6 ? t('me.with', 'With {list}', { list: say.list(whole) }) : t('me.withMore', 'With {list} and {count} more', { list: listed(t, whole.slice(0, 5)), count: names.length - 5 });
}

export function ShiftBig({ t, say, shift, placeName, names, size = 'srm-big' }: { t: AddOnTranslate; say: Say; shift: Shift; placeName: (id: string) => string; names?: readonly string[]; size?: 'srm-big' | 'srm-mid' }): ReactNode {
  const beside = withText(t, say, names ?? []);
  return (
    <div>
      <div className={size}>
        <span className="srm-n">{span(shift)}</span>
      </div>
      <p className="srm-what">{jobAndPlace(t, shift, placeName)}</p>
      {beside === null ? null : <p className="srm-mut">{beside}</p>}
    </div>
  );
}

/** What is new about a shift, in as few words as say it: "New: 10:00 instead of 11:00". */
export function newText(t: AddOnTranslate, say: Say, change: Change): string {
  const { now, note } = change;
  if (now === null || note.was === null) return note.change === 'given' ? t('me.new.given', 'New: you have this shift now.') : t('me.new.some', 'This shift has changed.');
  const { was } = note;
  const at = (moment: number): string => clockAt(now.zone, moment);
  if (was.day !== now.day) return t('me.new.day', 'New day. It was {before}', { before: say.join(say.day(was.day), span({ zone: now.zone, ...was })) });
  const [start, end, job] = [was.startsAt !== now.startsAt, was.endsAt !== now.endsAt, was.jobName !== now.jobName];
  if (start && !end && !job) return t('me.new.start', 'New: {a} instead of {b}', { a: at(now.startsAt), b: at(was.startsAt) });
  if (end && !start && !job) return t('me.new.end', 'New: until {a} instead of {b}', { a: at(now.endsAt), b: at(was.endsAt) });
  if (job && !start && !end) return t('me.new.job', 'New: {a} instead of {b}', { a: now.jobName ?? t('me.new.noJob', 'no job'), b: was.jobName ?? t('me.new.noJob', 'no job') });
  if (!start && !end) return t('me.new.break', 'New: the break is another one.');
  return t('me.new.times', 'New times. It was {before}', { before: say.join(span({ zone: now.zone, ...was }), job ? was.jobName : null) });
}

/** A change of a shift that is not on this screen, or not theirs any more. */
export function ChangeLine({ t, say, me, change, off, onSeen }: { t: AddOnTranslate; say: Say; me: Me; change: Change; off: boolean; onSeen: (change: Change) => void }): ReactNode {
  return (
    <li className="srm-tight" style={{ padding: '12px 14px' }}>
      <div className="srm-row top">
        <span style={{ color: 'var(--info)', marginTop: 2 }}>
          <Icon name="calendar-clock" size={21} />
        </span>
        <span className="srm-grow">{changeText(t, say, change.now?.zone ?? zoneIn(me), change.note, change.now)}</span>
      </div>
      <button type="button" className="srm-btn wide" style={{ minHeight: 52 }} aria-disabled={off || undefined} onClick={() => (off ? undefined : onSeen(change))}>
        <Icon name="check" size={20} /> {t('me.seen', 'I have seen it')}
      </button>
    </li>
  );
}
