/** The seven days of a week in one line each, as they stand on the first screen. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { joined } from '../shared/marks.ts';
import { daysOf } from '../week/data.ts';
import { span, type Say } from '../week/say.ts';
import { awayOn, type Away, type Shift } from './mine.ts';

export function TheirWeek({ t, say, first, today, shifts, away, places }: { t: AddOnTranslate; say: Say; first: string; today: string; shifts: readonly Shift[]; away: readonly Away[]; places: ((id: string) => string) | null }): ReactNode {
  return (
    <ul className="srm-week">
      {daysOf(first).map((day) => {
        const own = shifts.filter((shift) => shift.day === day);
        return (
          <li key={day} {...(day === today ? { 'aria-current': 'date' as const } : {})}>
            <span>{say.head(day)}</span>
            <span>
              {own.length === 0
                ? awayOn(away, day) !== null
                  ? `${t('me.away', 'Away')} ${awayOn(away, day)!}`.trim()
                  : <><span aria-hidden="true">–</span><span className="sr-only">{t('me.week.none', 'no shift')}</span></>
                : own.map((shift) => (
                    <span key={shift.id} style={{ display: 'block' }}>
                      <span className="srm-n">{span(shift)}</span> {joined(t, shift.jobName, places === null ? '' : places(shift.placeId))}
                    </span>
                  ))}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
