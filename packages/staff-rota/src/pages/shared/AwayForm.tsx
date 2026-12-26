/** "Away from … to …": the days, and hours only where somebody wants them. No reason, and nobody is asked for one. */
import { useId, useState, type ReactNode } from 'react';

import { timeOf } from '../week/when.ts';
import { awayBad, type AwaySpan } from './away.ts';
import type { AddOnTranslate } from './host.ts';

export function AwayForm({ t, day, busy, onKeep }: { t: AddOnTranslate; day: string; busy: boolean; onKeep: (span: AwaySpan) => void }): ReactNode {
  const [first, setFirst] = useState(day);
  const [last, setLast] = useState(day);
  const [hours, setHours] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [tried, setTried] = useState(false);
  const said = useId();
  const [begins, ends] = [timeOf(from), timeOf(to)];
  const span: AwaySpan = { first, last, from: hours ? begins : null, to: hours ? (ends === '00:00' ? '24:00' : ends) : null };
  const wrong = awayBad(span) ?? (hours && (begins === null || ends === null) ? 'time' : null);
  const time = (label: string, value: string, put: (value: string) => void): ReactNode => (
    <label className="srw-field" style={{ width: 92 }}>
      {label}
      <input className="srw-in srw-n" dir="ltr" inputMode="numeric" autoComplete="off" value={value} aria-invalid={(tried && timeOf(value) === null) || undefined} onChange={(event) => put(event.target.value)} />
    </label>
  );
  return (
    <form
      data-part="away-form"
      style={{ display: 'grid', gap: 12, padding: 8 }}
      aria-describedby={said}
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (wrong === null && !busy) onKeep(span);
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <label className="srw-field" style={{ width: 150 }}>
          {t('away.first', 'From')}
          <input type="date" className="srw-in" value={first} onChange={(event) => (setFirst(event.target.value), event.target.value > last ? setLast(event.target.value) : undefined)} />
        </label>
        <label className="srw-field" style={{ width: 150 }}>
          {t('away.last', 'To')}
          <input type="date" className="srw-in" value={last} min={first} aria-invalid={(tried && wrong === 'days') || undefined} onChange={(event) => setLast(event.target.value)} />
        </label>
      </div>
      <label className="srw-check">
        <input type="checkbox" checked={hours} onChange={() => setHours(!hours)} />
        {t('away.hours', 'Not whole days')}
      </label>
      {hours ? (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {time(first === last ? t('away.fromTime', 'From, time') : t('away.fromTimeFirst', 'From, first day'), from, setFrom)}
          {time(first === last ? t('away.toTime', 'To, time') : t('away.toTimeLast', 'To, last day'), to, setTo)}
        </div>
      ) : null}
      {tried && wrong !== null ? <small role="alert" className="srw-bad">{wrong === 'days' ? t('away.badDays', 'The last day is before the first one.') : wrong === 'hours' ? t('away.badHours', 'The end is before the beginning.') : t('away.badTime', 'Write times like 9:00 or 14:30.')}</small> : null}
      <p id={said} className="srw-sub" style={{ margin: 0 }}>{t('away.who', 'The person and the leads of their places see the days. Colleagues do not, and nobody is asked why.')}</p>
      <div>
        <button type="submit" className="srw-btn main" disabled={busy}>
          {t('away.keep', 'Save')}
        </button>
      </div>
    </form>
  );
}
