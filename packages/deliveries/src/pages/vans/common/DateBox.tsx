/** A small calendar at the date it changes: a day, and Save. */
import { useState, type KeyboardEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { addDays, isDay } from '../../../import/time.ts';
import { Btn, IconBtn, Pop } from './parts.tsx';
import { weekStart, type Say } from './say.ts';

const firstOf = (day: string): string => `${day.slice(0, 7)}-01`;
const shift = (month: string, by: number): string => {
  const at = new Date(`${month}T00:00:00Z`);
  at.setUTCMonth(at.getUTCMonth() + by);
  return at.toISOString().slice(0, 10);
};
const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay() || 7;

export function DateBox({ t, say, title, value, today, busy, onSave, onClose }: { t: AddOnTranslate; say: Say; title: string; value: string | null; today: string; busy: boolean; onSave: (day: string | null) => void; onClose: () => void }): ReactNode {
  const [day, setDay] = useState(value !== null && isDay(value) ? value : null);
  const [month, setMonth] = useState(firstOf(day !== null && day >= today ? day : today));
  const starts = weekStart(say.locale);
  const gap = (weekdayOf(month) - starts + 7) % 7;
  const count = Number(addDays(shift(month, 1), -1).slice(8));
  const days = Array.from({ length: count }, (_, at) => addDays(month, at));
  const names = Array.from({ length: 7 }, (_, at) => addDays('2027-03-01', at + starts - 1));
  /** The arrows go from day to day, over the end of the month as well. */
  const along = (event: KeyboardEvent<HTMLDivElement>): void => {
    const at = (event.target as HTMLElement).dataset['day'];
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1;
    const by = { ArrowLeft: -rtl, ArrowRight: rtl, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (at === undefined || by === undefined) return;
    event.preventDefault();
    const next = addDays(at, by);
    const box = event.currentTarget;
    setMonth(firstOf(next));
    requestAnimationFrame(() => box.querySelector<HTMLButtonElement>(`[data-day="${next}"]`)?.focus());
  };
  return (
    <Pop title={title} width={296} talk onClose={onClose}>
      <div className="dvv-col">
        <b>{title}</b>
        <div className="dvv-row">
          <IconBtn icon="chevron-left" look="g" label={t('shared.setup.monthBefore', 'Month before')} onClick={() => setMonth(shift(month, -1))} />
          <b className="dvv-grow" style={{ textAlign: 'center' }} aria-live="polite">
            {say.month(month)}
          </b>
          <IconBtn icon="chevron-right" look="g" label={t('shared.setup.monthAfter', 'Next month')} onClick={() => setMonth(shift(month, 1))} />
        </div>
        <div className="dvv-days" onKeyDown={along}>
          {names.map((one) => (
            <span key={one} aria-hidden="true">
              {say.weekday(one, 'short')}
            </span>
          ))}
          {Array.from({ length: gap }, (_, at) => (
            <i key={at} />
          ))}
          {days.map((one) => (
            <button key={one} type="button" data-day={one} className={one === today ? 'now' : undefined} aria-pressed={one === day} aria-label={say.day(one)} onClick={() => setDay(one)}>
              {say.number(Number(one.slice(8)))}
            </button>
          ))}
        </div>
        <Btn look="p w" icon="check" disabled={busy || day === null || day === value} onClick={() => onSave(day)}>
          {t('shared.setup.save', 'Save')}
        </Btn>
        {value === null ? null : (
          <Btn look="g w" disabled={busy} onClick={() => onSave(null)}>
            {t('shared.setup.noDate', 'Take the date away')}
          </Btn>
        )}
      </div>
    </Pop>
  );
}
