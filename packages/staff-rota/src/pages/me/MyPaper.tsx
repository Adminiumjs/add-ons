/** One's own week on a sheet for the fridge: days, times, jobs and places, and nobody else on it. */
import { requireAddOnRuntime } from '@adminium/add-on-contracts/runtime';
import { useEffect, useRef, type ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { daysOf } from '../week/data.ts';
import { span, type Say } from '../week/say.ts';
import { awayOn, type Away, type Shift } from './mine.ts';
import { jobAndPlace } from './parts.tsx';

/** The dashboard's own copy, asked for the one function: its shim would carry every name there is into this file. */
const { createPortal } = requireAddOnRuntime().reactDom as unknown as { createPortal: (children: ReactNode, into: Element) => ReactNode };

export function MyPaper({ t, say, name, first, shifts, away, placeName, asOf, onDone }: { t: AddOnTranslate; say: Say; name: string; first: string; shifts: readonly Shift[]; away: readonly Away[]; placeName: (id: string) => string; asOf: string; onDone: () => void }): ReactNode {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const after = (): void => done.current();
    document.body.classList.add('srm-printing');
    window.addEventListener('afterprint', after);
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', after);
      document.body.classList.remove('srm-printing');
    };
  }, []);
  return createPortal(
    <div className="srm-paper" data-part="paper">
      <h1>
        {t('me.paper.title', '{name}, {week}', { name, week: say.week(first) })}
      </h1>
      <p>{t('me.asOf', 'as of {time}', { time: asOf })}</p>
      <table>
        <tbody>
          {daysOf(first).map((day) => {
            const own = shifts.filter((shift) => shift.day === day);
            return (
              <tr key={day}>
                <th scope="row">{say.day(day)}</th>
                <td>
                  {own.length === 0
                    ? awayOn(away, day) === null
                      ? '–'
                      : `${t('me.away', 'Away')} ${awayOn(away, day)!}`.trim()
                    : own.map((shift) => (
                        <div key={shift.id}>
                          <b>{span(shift)}</b> {jobAndPlace(t, shift, placeName)}
                        </div>
                      ))}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>,
    document.body,
  );
}
