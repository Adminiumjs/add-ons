/** "When did you leave?": three choices, none of them made beforehand, and a word about what happened. A lead looks at every answer. */
import { useState, type ReactNode } from 'react';

import { addDays, dayAt, HOUR } from '../../shared/time.ts';
import { useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { quoted } from '../shared/marks.ts';
import { ME, under } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { useWhere } from '../shared/where.ts';
import { clockAt, momentAt, timeOf } from '../week/when.ts';
import { Choice, End, Notice, Pick, Press, Screen, Typed } from './frame.tsx';
import { correctionValues, firstAfter } from './hours.ts';
import { correctionsIn, everyId, phoneZone, type Stay, staysIn } from './mine.ts';
import { keptFor, zoneFor } from './MyHours.tsx';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { sayStill } from './still.ts';
import { Timed } from './Today.tsx';
import { useMe, type MeRead } from './use-me.ts';
import { useShifts } from './use-shifts.ts';

/** Nobody is at work longer than this: "still working" is no answer any more. */
const LONGEST = 16 * HOUR;

export function WhenDidYouLeave({ t }: { t: AddOnTranslate }): ReactNode {
  const [, id = ''] = useWhere();
  const read = useMe(t);
  const { me, say, phone } = read;
  const go = useNavigate();
  const rows = useRows('stay', me === null || me.all.length === 0 || id === '' ? null : ask.stay(everyId(me), id));
  const stay = me === null ? undefined : staysIn(me, rows.rows).find((one) => one.id === id);
  const asked = useRows('stay-corrections', me === null || stay === undefined ? null : ask.corrections(everyId(me), addDays(stay.day, -1), addDays(stay.day, 1)));
  const [answered, setAnswered] = useState<{ at: string; sent: boolean } | null>(null);
  const [said, tell] = useSaid();
  const own = me === null ? [] : correctionsIn(me, asked.rows).filter((one) => one.stintId === id);
  const title = stay?.question === 'no-in' ? t('me.left.in', 'When did you come?') : t('me.left.title', 'When did you leave?');
  const home = <Press onClick={() => void go({ to: ME })}>{t('me.toShifts', 'To my shifts')}</Press>;
  const zone = me === null || stay === undefined ? phoneZone() : zoneFor(me, stay.memberId);
  const waits = keptFor(phone, id);

  if (answered !== null || (waits !== undefined && waits.state !== 'refused') || own.some((one) => one.state === 'asked' && one.own)) {
    const sent = answered?.sent ?? waits === undefined;
    return (
      <Screen t={t} title={title} read={read} said={said} foot={home}>
        <End icon={sent ? 'circle-check' : 'cloud-upload'} tone={sent ? 'pos' : 'warn'} title={answered === null ? t('me.wrong.thanks', 'Thank you.') : t('me.left.thanks', '{time}, thank you.', { time: answered.at })}>
          {sent ? t('me.wrong.looks', 'Your lead looks at it. The answer stands in your hours.') : t('me.keptBody', 'It is sent when the line is back.')}
        </End>
      </Screen>
    );
  }
  if (stay !== undefined && stay.state !== 'asks') {
    const lead = own.filter((one) => one.state === 'applied' && !one.own).at(-1);
    if (lead !== undefined && lead.outAt !== null)
      return (
        <Screen
          t={t}
          title={title}
          read={read}
          foot={
            <div className="srm-stack">
              <Press look="main" icon="check" onClick={() => void go({ to: ME })}>{t('me.left.right', 'Yes, that is right')}</Press>
              <Press onClick={() => void go({ to: under(ME, 'hours', stay.id) })}>{t('me.left.wrong', 'No, something is wrong')}</Press>
            </div>
          }
        >
          <p style={{ fontSize: '1.1875rem', fontWeight: 800 }}>{say.long(stay.day)}</p>
          <section className="srm-card">
            <div className="srm-next">
              <Timed t={t('me.left.leadSays', 'Your lead says {time}.')} time={<span className="srm-n">{clockAt(zone, lead.outAt)}</span>} />
            </div>
            <p style={{ marginTop: 6 }}>{quoted(t, lead.reason)}</p>
            <p className="srm-b" style={{ marginTop: 10 }}>{t('me.left.isRight', 'Is that right?')}</p>
          </section>
        </Screen>
      );
    return (
      <Screen t={t} title={title} read={read} foot={home}>
        <End icon="circle-check" tone="pos" title={t('me.left.settled', 'Settled.')}>
          {stay.outAt === null || stay.state !== 'done' ? t('me.left.goneOnly', 'The question is gone.') : t('me.left.goneAt', 'You clocked out at {time}. The question is gone.', { time: clockAt(zone, stay.outAt) })}
        </End>
      </Screen>
    );
  }
  const unread = rows.loading || asked.loading || rows.error !== null;
  if (stay !== undefined && !unread) return <Answer key={stay.id} t={t} title={title} read={read} stay={stay} zone={zone} onSent={(at, sent) => (setAnswered({ at, sent }), tell(t('me.wrong.sent', 'Sent.')))} />;
  return (
    <Screen t={t} title={title} read={read} said={said} loading={rows.loading || asked.loading} error={rows.error} onRetry={rows.refetch} foot={home}>
      <End icon="clock" title={t('me.wrong.gone', 'This is not there any more.')} />
    </Screen>
  );
}

function Answer({ t, title, read, stay, zone, onSent }: { t: AddOnTranslate; title: string; read: MeRead; stay: Stay; zone: string; onSent: (at: string, sent: boolean) => void }): ReactNode {
  const { now, say, phone, today } = read;
  const go = useNavigate();
  const own = useShifts(read);
  const shift = own.shifts.find((one) => one.id === stay.shiftId);
  const [choice, setChoice] = useState<'shift' | 'other' | 'still' | null>(null);
  const [typed, setTyped] = useState('');
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const came = stay.question === 'no-in';
  // The one end that is known; without either there is nothing to answer here but the whole stay.
  const known = came ? stay.outAt : stay.inAt;
  const planned = shift === undefined ? null : came ? shift.startsAt : shift.endsAt;
  const usable = planned !== null && known !== null && planned <= now && (came ? planned < known : planned > known);
  const time = (at: number): ReactNode => <span className="srm-n">{clockAt(zone, at)}</span>;

  if (known === null || stay.question === 'time')
    return (
      <>
        <p>{t('me.left.times', 'The times of this day do not fit together.')}</p>
        <Press look="main" onClick={() => void go({ to: under(ME, 'hours', stay.id) })}>{t('me.left.put', 'Put them right')}</Press>
      </>
    );

  const said = timeOf(typed);
  const other = said === null ? null : came ? lastBefore(zone, known, said) : firstAfter(zone, known, said);
  const at = choice === 'shift' ? planned : choice === 'other' ? other : null;
  const still = !came && now - known < LONGEST;
  const bad = {
    time: choice === 'other' && (at === null ? t('me.time.bad', 'A time like 6:30') : at > now ? t('me.wrong.later', 'This is still to come.') : null),
    reason: reason.trim().length < 3 ? t('me.wrong.reason', 'A few words, so that your lead understands.') : null,
  };
  const good = choice !== null && at !== null && !bad.time && bad.reason === null;

  const send = (): void => {
    setChecked(true);
    if (!good || busy) return;
    setBusy(true);
    setTrouble(null);
    const [inAt, outAt] = came ? [at, known] : [known, at];
    phone.keep('left', 'corrections', correctionValues(stay, 'times', { inAt, outAt, breakMinutes: Math.min(stay.breakMinutes, Math.floor((outAt - inAt) / 60_000)) }, reason), undefined, { stint: stay.id }).then(
      (line) => {
        setBusy(false);
        if (line.state === 'refused') {
          void phone.queue.remove(line.id);
          return setTrouble(refusal(t, { code: line.refusal?.code ?? '', message: line.refusal?.message ?? '' }).message);
        }
        onSent(clockAt(zone, at), line.state === 'sent');
      },
      () => {
        setBusy(false);
        setTrouble(t('refusal.other', 'This could not be saved. Try again.'));
      },
    );
  };
  const refused = keptFor(phone, stay.id);

  const foot = choice === 'still'
    ? <Press look="main" onClick={() => (sayStill(stay.id, now), void go({ to: ME }))}>{t('me.ok', 'Good')}</Press>
    : <Press look="main" icon="send" off={choice === null || busy} onClick={send}>{t('me.send', 'Send')}</Press>;

  return (
    <Screen t={t} title={title} read={read} foot={foot}>
      <div>
        <p style={{ fontSize: '1.1875rem', fontWeight: 800 }}>{stay.day === today ? t('me.today.day', 'Today, {day}', { day: say.long(stay.day) }) : say.long(stay.day)}</p>
        <p>
          {came ? <Timed t={t('me.left.out', 'You clocked out at {time} and never in.')} time={time(known)} /> : still ? <Timed t={t('me.left.notYet', 'You clocked in at {time} and not out yet.')} time={time(known)} /> : <Timed t={t('me.left.never', 'You clocked in at {time} and never out.')} time={time(known)} />}{' '}
          {planned === null ? null : came ? <Timed t={t('me.left.began', 'Your shift began at {time}.')} time={time(planned)} /> : <Timed t={planned <= now ? t('me.left.ended', 'Your shift ended at {time}.') : t('me.left.ends', 'Your shift ends at {time}.')} time={time(planned)} />}
        </p>
      </div>
      {refused?.state === 'refused' && refused.refusal !== null ? <Notice tone="danger" icon="circle-x" title={t('me.hours.notTaken', 'What you wrote was not taken.')}>{refusal(t, { code: refused.refusal.code, message: refused.refusal.message }).message}</Notice> : null}
      <Choice label={came ? t('me.left.in', 'When did you come?') : t('me.left.title', 'When did you leave?')}>
        {usable ? (
          <Pick on={choice === 'shift'} onClick={() => setChoice('shift')}>
            <b className="srm-grow" style={{ fontSize: '1.1875rem' }}>{time(planned!)}</b>
          </Pick>
        ) : null}
        <Pick on={choice === 'other'} onClick={() => setChoice('other')}>
          <b className="srm-grow" style={{ fontSize: '1.1875rem' }}>{usable ? t('me.left.other', 'Another time') : t('me.left.some', 'At a time I tell')}</b>
        </Pick>
        {still ? (
          <Pick on={choice === 'still'} onClick={() => setChoice('still')}>
            <b className="srm-grow" style={{ fontSize: '1.1875rem' }}>{t('me.left.still', 'I’m still working')}</b>
          </Pick>
        ) : null}
      </Choice>
      {choice === 'still' ? (
        <Notice icon="info" title={t('me.left.stillBody', 'Then clock out when you go. Nobody asks again tonight.')} />
      ) : (
        <>
          {choice === 'other' ? <Typed label={came ? t('me.left.iCame', 'I came at') : t('me.left.iLeft', 'I left at')} inputMode="numeric" autoComplete="off" value={typed} onChange={setTyped} bad={checked && bad.time ? bad.time : null} /> : null}
          <Typed label={t('me.why', 'What happened?')} placeholder={t('me.why.like', 'A few words')} value={reason} maxLength={300} onChange={setReason} bad={checked && choice !== null ? bad.reason : null} />
          <p className="srm-mut">{t('me.left.looks', 'Your lead looks at it.')}</p>
          {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
        </>
      )}
    </Screen>
  );
}

/** The last moment before another at which the clock shows a time. */
export function lastBefore(zone: string, before: number, time: string): number {
  const day = dayAt(zone, before) ?? dayAt('UTC', before)!;
  return [addDays(day, -1), day].map((one) => momentAt(zone, one, time)).filter((at) => at < before).at(-1) ?? momentAt(zone, addDays(day, -1), time);
}
