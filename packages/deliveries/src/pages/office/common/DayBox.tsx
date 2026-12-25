/** Which day: the next few as buttons, any other in the calendar. */
import { useState, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { Btn } from './parts.tsx';
import type { Say } from './say.ts';
import { addDays, isDay } from './time.ts';

export function DayBox({ t, say, today, first, value, onDay }: { t: AddOnTranslate; say: Say; today: string; first?: string; value: string; onDay: (day: string) => void }): ReactNode {
  const [typed, setTyped] = useState('');
  const from = first ?? today;
  const days = [0, 1, 2, 3].map((more) => addDays(from, more));
  return (
    <div className="dvo-row dvo-wrap" style={{ gap: 8 }}>
      {days.map((day) => (
        <Btn key={day} look={day === value ? 'on' : ''} aria-pressed={day === value} onClick={() => onDay(day)}>
          {say.day(day)}
        </Btn>
      ))}
      <input
        type="date"
        className="dvo-in"
        style={{ width: 150 }}
        aria-label={t('shared.office.anotherDay', 'Another day')}
        min={today}
        value={days.includes(value) ? typed : value}
        onChange={(event) => {
          setTyped(event.target.value);
          if (isDay(event.target.value) && event.target.value >= today) onDay(event.target.value);
        }}
      />
    </div>
  );
}
