/** Which day: the next few the shop delivers on as buttons, any other in the calendar. */
import { useState, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { Btn } from './parts.tsx';
import type { Say } from './say.ts';
import { nextDays, shutOn, type Law } from '../../../shared/days.ts';
import { shutWords } from './Heeds.tsx';
import { isDay } from './time.ts';

export function DayBox({ t, say, law, today, first, value, onDay }: { t: AddOnTranslate; say: Say; law: Law; today: string; first?: string; value: string; onDay: (day: string) => void }): ReactNode {
  const [typed, setTyped] = useState('');
  const from = first ?? today;
  const days = nextDays(law, from, 4);
  const shut = value === '' ? null : shutOn(law, value);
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
      {shut === null || shut.why === 'area' ? null : <span className="dvo-in-warn" style={{ width: '100%' }}>{shutWords(t, say, value, shut)}</span>}
    </div>
  );
}
