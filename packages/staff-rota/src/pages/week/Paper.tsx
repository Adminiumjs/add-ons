/**
 * A WEEK ON PAPER. For the wall: short names, times and jobs; no hours, no
 * marks, and nobody "away", because a wall is read by guests and suppliers
 * too. For somebody without an account: their own week, and nobody else's.
 */
import { requireAddOnRuntime } from '@adminium/add-on-contracts/runtime';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { gapsIn } from './check.ts';
import { daysOf, todayAt, type PlaceWeek, type SetUp, type Shift } from './data.ts';
import { jobNameOf } from './rows.ts';
import { span, type Say } from './say.ts';
import { houseName } from './use-week.ts';

/** The dashboard's own copy, asked for the one function: its shim would carry every name there is into this file. */
const { createPortal } = requireAddOnRuntime().reactDom as unknown as { createPortal: (children: ReactNode, into: Element) => ReactNode };

export interface PaperProps {
  t: AddOnTranslate;
  say: Say;
  setUp: SetUp;
  weeks: readonly PlaceWeek[];
  /** The people whose own week is printed, a page each; left out, the wall. */
  people?: readonly string[];
  now: number;
  onDone: () => void;
}

export function Paper({ t, say, setUp, weeks, people, now, onDone }: PaperProps): ReactNode {
  const [house, setHouse] = useState<string | null>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let here = true;
    void houseName().then((name) => here && setHouse(name));
    return () => {
      here = false;
    };
  }, []);
  useEffect(() => {
    if (house === null) return;
    const after = (): void => done.current();
    document.body.classList.add('srw-printing');
    window.addEventListener('afterprint', after);
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', after);
      document.body.classList.remove('srw-printing');
    };
  }, [house]);
  if (house === null) return null;

  const one = (shift: Shift): ReactNode => (
    <div key={shift.id} style={{ marginBottom: 3 }}>
      <span className="srw-n">{span(shift)}</span>
      <bdi>{jobNameOf(setUp, shift)}</bdi>
    </div>
  );
  const page = (at: PlaceWeek, title: string, lines: readonly { key: string; name: string; shifts: readonly Shift[] }[]): ReactNode => (
    <section key={`${at.place.id} ${title}`}>
      <header>
        <h1>{title}</h1>
        <span className="srw-sub">{[house, t('week.paper.asOf', 'as of {moment}', { moment: say.moment(at.place.zone, now, todayAt(at.place, now)) })].filter((part) => part !== '').join(' · ')}</span>
      </header>
      <table>
        <thead>
          <tr>
            <th scope="col">{t('week.name', 'Name')}</th>
            {daysOf(at.weekOf).map((day) => (
              <th key={day} scope="col">
                {say.head(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.key}>
              <th scope="row"><bdi>{line.name}</bdi></th>
              {daysOf(at.weekOf).map((day) => (
                <td key={day}>{line.shifts.filter((shift) => shift.day === day).map(one)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
  const standing = (at: PlaceWeek, memberId: string): Shift[] => at.shifts.filter((shift) => shift.memberId === memberId && shift.state !== 'cancelled');
  const name = (at: PlaceWeek): string => t('week.table', '{place}, {week}', { place: at.place.name, week: say.week(at.weekOf) });
  return createPortal(
    <div className="srw-paper" data-part="paper">
      {weeks.flatMap((at) => {
        const members = setUp.members.filter((member) => member.placeId === at.place.id && (member.active || standing(at, member.id).length > 0));
        if (people !== undefined) return members.filter((member) => people.includes(member.id)).map((member) => page(at, say.join(member.name, name(at)), [{ key: member.id, name: member.name, shifts: standing(at, member.id) }]));
        const gaps = gapsIn(at);
        return [page(at, name(at), [...(gaps.length === 0 ? [] : [{ key: 'open', name: t('week.open', 'Open'), shifts: gaps }]), ...members.map((member) => ({ key: member.id, name: member.name, shifts: standing(at, member.id) }))])];
      })}
    </div>,
    document.body,
  );
}
