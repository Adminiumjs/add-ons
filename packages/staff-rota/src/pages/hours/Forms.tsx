/** The two forms hours are corrected with: the times of a day, and a break nobody clocked. Both show what the day comes to before it is saved. */
import { useId, useState, type ReactNode } from 'react';

import { breakWanted } from '../../shared/numbers.ts';
import { dayAt, minutesBetween } from '../../shared/time.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { clockAt, hm, lengthOf, timeOf } from '../week/when.ts';
import { reasonEnough, type Answer } from './acts.ts';
import { numbersOf, placeOf, type Member, type Planned, type SetUp, type Stay } from './data.ts';
import { Btn, Change, Num, rich, slot } from './parts.tsx';
import { first, saysIn } from './say.ts';
import { nextAfter, problemIn, readTyped, type Problem } from './typed.ts';
import { dayIf, lengthIf } from './work.ts';

function TimeField({ label, value, onChange, focus, bad }: { label: string; value: string; onChange: (value: string) => void; focus?: boolean; bad?: boolean }): ReactNode {
  return (
    <label className="srw-field time">
      {label}
      <input className="srw-in srw-n" dir="ltr" inputMode="numeric" autoComplete="off" value={value} autoFocus={focus === true} aria-invalid={bad === true} onFocus={(event) => event.currentTarget.select()} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
export function WhyField({ t, label, value, onChange, focus, hint }: { t: AddOnTranslate; label?: string; value: string; onChange: (value: string) => void; focus?: boolean; hint?: string }): ReactNode {
  return (
    <label className="srw-field why">
      {label ?? t('hours.form.what', 'What happened?')}
      <input className="srw-in" dir="auto" autoComplete="off" maxLength={300} value={value} autoFocus={focus === true} placeholder={hint ?? t('hours.form.words', 'At least three words')} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function problemText(t: AddOnTranslate, problem: Problem): string {
  if (problem === 'later') return t('hours.form.later', 'That is later than now.');
  if (problem === 'break') return t('hours.form.break', 'The break is as long as the day, or not a time.');
  return t('hours.form.time', 'Write a time like 14:30.');
}

export interface CorrectProps {
  t: AddOnTranslate;
  locale: string;
  setUp: SetUp;
  member: Member;
  stay: Stay | null;
  /** The day it is about, where nobody clocked anything. */
  day: string;
  shifts: readonly Planned[];
  now: number;
  /** Which times are typed; the others stay as they are. */
  show: readonly ('in' | 'out' | 'break')[];
  start?: { in?: number | null; out?: number | null; pause?: number; why?: string };
  busy: boolean;
  onSave: (answer: Answer) => void;
}

export function CorrectForm({ t, locale, setUp, member, stay, day, shifts, now, show, start, busy, onSave }: CorrectProps): ReactNode {
  const { zone } = placeOf(setUp, member.id);
  const time = (at: number | null | undefined): string => (at === null || at === undefined ? '' : clockAt(zone, at));
  const [inText, setIn] = useState(time(start?.in ?? stay?.inAt));
  const [outText, setOut] = useState(time(start?.out ?? stay?.outAt));
  const [pauseText, setPause] = useState(hm(start?.pause ?? stay?.pause ?? 0));
  const [why, setWhy] = useState(start?.why ?? '');
  const [tried, setTried] = useState(false);
  const say = saysIn(t, locale);
  const hint = useId();

  const read = readTyped({ day, zone, inAt: start?.in ?? stay?.inAt ?? null, outAt: start?.out ?? stay?.outAt ?? null, inText, outText });
  const pause = lengthOf(pauseText);
  const times = typeof read === 'string' ? null : read;
  const problem: Problem | null = typeof read === 'string' ? read : problemIn(read, pause, now);
  const on = times === null ? day : dayIf(setUp, shifts, member.id, times.inAt);
  const length = times === null || pause === null || problem !== null ? null : lengthIf(setUp, member.personId, on, times.inAt, times.outAt, pause);
  // A break that is missing is seen here: once somebody has said what the day was, nobody is asked about it again.
  const askBreak = show.includes('break') || length?.noBreak === true || (pause ?? 0) !== (stay?.pause ?? 0);
  const wanted = length === null ? 0 : breakWanted(length.minutes, numbersOf(setUp)(member.personId, on), numbersOf(setUp)(member.personId, on).askAfter);
  const enough = reasonEnough(why);
  const ready = problem === null && enough && !busy;
  const save = (): void => {
    setTried(true);
    if (!ready || times === null) return;
    onSave({ memberId: member.id, stay, what: 'times', day: on, inAt: times.inAt, outAt: times.outAt, pause: pause ?? 0, reason: why });
  };
  const empty = (problem === 'in' && inText === '') || (problem === 'out' && outText === '');
  const [firstField] = show;
  return (
    <form
      aria-describedby={hint}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <div className="srh-form">
        {show.includes('in') ? <TimeField label={t('hours.in', 'In')} value={inText} onChange={setIn} focus={firstField === 'in'} bad={problem === 'in' && !empty} /> : null}
        {show.includes('out') ? <TimeField label={t('hours.out', 'Out')} value={outText} onChange={setOut} focus={firstField === 'out'} bad={(problem === 'out' || problem === 'later') && !empty} /> : null}
        {askBreak ? <TimeField label={t('hours.break', 'Break')} value={pauseText} onChange={setPause} bad={problem === 'break'} /> : null}
        <WhyField t={t} value={why} onChange={setWhy} focus={show.length === 0} />
        <button type="submit" className="srw-btn main" disabled={!ready}>
          {t('hours.save', 'Save')}
        </button>
      </div>
      <p id={hint} className="srh-mut" aria-live="polite">
        {length !== null && times !== null
          ? rich(t('hours.form.result', '{from} to {to}: {hours}. {who} is told.', { from: slot('from'), to: slot('to'), hours: slot('hours'), who: first(member.name) }), {
              from: <Num>{time(times.inAt)}</Num>,
              to: <Num>{time(times.outAt)}</Num>,
              hours: stay !== null && stay.state === 'done' && stay.minutes !== length.minutes ? <Change t={t} from={hm(stay.minutes)} to={hm(length.minutes)} /> : <b><Num>{hm(length.minutes)}</Num></b>,
            })
          : empty && !tried
            ? null
            : problem !== null
              ? <span className="srw-bad">{problemText(t, problem)}</span>
              : null}
        {length !== null && on !== (dayAt(zone, times!.inAt) ?? on) ? <> {t('hours.form.counts', 'Counts for {day}.', { day: say.day(on) })}</> : null}
        {length?.noBreak === true ? <b> {t('hours.form.noBreak', 'Break {is}, {set} is set.', { is: hm(pause ?? 0), set: hm(wanted) })}</b> : null}
      </p>
    </form>
  );
}

export interface BreakProps {
  t: AddOnTranslate;
  setUp: SetUp;
  member: Member;
  stay: Stay;
  busy: boolean;
  onSave: (answer: Answer) => void;
}

/** A break somebody took and did not clock. Adminium keeps how long it was; from when to when stands in the reason. */
export function BreakForm({ t, setUp, member, stay, busy, onSave }: BreakProps): ReactNode {
  const { zone } = placeOf(setUp, member.id);
  const numbers = numbersOf(setUp)(member.personId, stay.day);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [touched, setTouched] = useState(false);
  const [why, setWhy] = useState('');
  const missing = Math.max(numbers.breakPiece, breakWanted(stay.minutes, numbers, numbers.askAfter) - stay.pause);
  const begins = (text: string): number | null => {
    const time = timeOf(text);
    return time === null || stay.inAt === null ? null : nextAfter(zone, stay.inAt - 1, time);
  };
  const start = begins(from);
  const end = start === null || timeOf(to) === null ? null : nextAfter(zone, start, timeOf(to)!);
  const inside = start !== null && end !== null && stay.outAt !== null && end <= stay.outAt;
  const pause = inside ? stay.pause + minutesBetween(start, end) : null;
  const length = pause === null || stay.inAt === null || stay.outAt === null || pause >= minutesBetween(stay.inAt, stay.outAt) ? null : lengthIf(setUp, member.personId, stay.day, stay.inAt, stay.outAt, pause);
  const ready = length !== null && reasonEnough(why) && !busy;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || start === null || end === null) return;
        onSave({ memberId: member.id, stay, what: 'times', day: stay.day, inAt: stay.inAt!, outAt: stay.outAt!, pause: pause!, reason: t('hours.form.breakWhy', 'Break {from}–{to}. {why}', { from: clockAt(zone, start), to: clockAt(zone, end), why: why.trim() }).slice(0, 300) });
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <div className="srh-form">
        <TimeField
          label={t('hours.form.from', 'From')}
          value={from}
          focus
          onChange={(value) => {
            setFrom(value);
            // The end that was set for a break is offered; it is typed over like any other.
            const at = begins(value);
            if (!touched) setTo(at === null ? '' : clockAt(zone, at + missing * 60_000));
          }}
        />
        <TimeField label={t('hours.form.to', 'To')} value={to} onChange={(value) => (setTouched(true), setTo(value))} />
        <WhyField t={t} value={why} onChange={setWhy} />
        <button type="submit" className="srw-btn main" disabled={!ready}>
          {t('hours.save', 'Save')}
        </button>
      </div>
      <p className="srh-mut" aria-live="polite">
        {length !== null ? (
          <>
            {t('hours.form.day', 'The day:')} <Change t={t} from={hm(stay.minutes)} to={hm(length.minutes)} />
          </>
        ) : timeOf(from) !== null && timeOf(to) !== null ? (
          <span className="srw-bad">{t('hours.form.outside', 'That is not between In and Out.')}</span>
        ) : null}
      </p>
    </form>
  );
}

export function NoForm({ t, member, busy, onSave }: { t: AddOnTranslate; member: Member; busy: boolean; onSave: (why: string) => void }): ReactNode {
  const [why, setWhy] = useState('');
  const ready = reasonEnough(why) && !busy;
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (ready) onSave(why);
      }}
      style={{ display: 'grid', gap: 10 }}
    >
      <div className="srh-form">
        <WhyField t={t} label={t('hours.no.why', 'Why not?')} value={why} onChange={setWhy} focus />
        <Btn main disabled={!ready} onClick={() => onSave(why)}>
          {t('hours.no.say', 'Say no')}
        </Btn>
      </div>
      <p className="srh-mut">{t('hours.no.reads', '{who} reads this.', { who: first(member.name) })}</p>
    </form>
  );
}
