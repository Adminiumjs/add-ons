/** The days of a week to tick, in the reader's order. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { addDays } from '../../../import/time.ts';
import { weekStart, type Say } from '../../vans/common/say.ts';
import { daysIn } from '../../../shared/days.ts';

export function Week({ say, value, label, disabled, onDays }: { t: AddOnTranslate; say: Say; value: string; label: string; disabled?: boolean; onDays: (days: string) => void }): ReactNode {
  const first = weekStart(say.locale);
  return (
    <fieldset className="dvv-week" aria-label={label}>
      {Array.from({ length: 7 }, (_, at) => String(((first - 1 + at) % 7) + 1)).map((one) => {
        const day = addDays('2027-03-01', Number(one) - 1);
        const on = value.includes(one);
        return (
          <label key={one} className={on ? 'on' : ''}>
            <input type="checkbox" checked={on} disabled={disabled === true} aria-label={say.weekday(day)} onChange={() => onDays(daysIn(on ? value.replace(one, '') : value + one))} />
            <span aria-hidden="true">{say.weekday(day, 'short')}</span>
          </label>
        );
      })}
    </fieldset>
  );
}
