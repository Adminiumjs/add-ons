/** Today: the shift, one large button, a note from the lead; and at work: since when, the break, clocking out. */
import { useState, type ReactNode } from 'react';

import { addDays, dayAt, HOUR, MINUTE } from '../../shared/time.ts';
import { GuideLink } from '../shared/guide.tsx';
import { useAccess, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { listed, stop } from '../shared/marks.ts';
import { ME, under, WEEK } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { span } from '../week/say.ts';
import { clockAt } from '../week/when.ts';
import { haveSeen } from './acts.ts';
import { placeFor, type Kind, type Pressed } from './clock.ts';
import { Asked, End, Icon, Notice, Press, Screen } from './frame.tsx';
import { awayUntil, type Change, everyId, type Mine, noteFor, phoneZone, placeIds, type Shift, type Stay, waiting, weekIn, zoneIn } from './mine.ts';
import { ChangeLine, jobAndPlace, newText, ShiftBig, withText } from './parts.tsx';
import { useMailLanguage } from './Mails.tsx';
import { ask } from './questions.ts';
import { RequestRows, useRequests } from './RequestList.tsx';
import { useRows } from './rows.ts';
import { TheirWeek } from './TheirWeek.tsx';
import { useClock } from './use-clock.ts';
import { useMe } from './use-me.ts';
import { useOpenShifts } from './use-open.ts';
import { useBeside, useShifts } from './use-shifts.ts';

/** Asked about the break only once it is five minutes over: nobody is asked on the minute. */
const PATIENCE = 5 * MINUTE;

export const kindWord = (t: AddOnTranslate, kind: Kind): string => ({ in: t('me.kind.in', 'In'), break: t('me.kind.break', 'Break'), back: t('me.kind.back', 'Back'), out: t('me.kind.out', 'Out') })[kind];

export function Today({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useMe(t);
  const { me, now, today, say, placeName, phone, asOf } = read;
  const go = useNavigate();
  const planner = useAccess().canCreate('places');
  const [said, tell] = useSaid();
  const own = useShifts(read);
  const the = useClock(read);
  const requests = useRequests(read);
  const open = useOpenShifts(read, own);
  const [choosing, setChoosing] = useState(false);
  const [seeing, setSeeing] = useState<ReadonlySet<string>>(new Set());
  const [trouble, setTrouble] = useState<string | null>(null);
  const questions = the.stays.filter((stay) => stay.state === 'asks');
  const answered = useRows('answered', me === null || questions.length === 0 ? null : ask.corrections(everyId(me), addDays(today, -35), addDays(today, 1)));

  const mails = useRows('mails', me === null || me.mine.length === 0 ? null : ask.mails(me.mine[0]!.personId));
  useMailLanguage(mails.asOf === null ? mails.rows[0] : undefined);

  const { clock } = the;
  const atWork = clock.state !== 'out';
  const running = the.stays.find((stay) => stay.state === 'running');
  const current = own.shifts.filter((shift) => shift.startsAt <= now && now < shift.endsAt);
  const todays = own.shifts.filter((shift) => shift.day === today || current.includes(shift));
  const ahead = todays.filter((shift) => shift.endsAt > now);
  // Whoever stays past the end of a shift is still at that shift.
  const mine = atWork ? ([own.shifts.find((shift) => shift.id === running?.shiftId) ?? current[0] ?? ahead[0]].filter((shift) => shift !== undefined)) : ahead;
  const next = own.shifts.find((shift) => shift.startsAt > now && !todays.includes(shift));
  const beside = useBeside(read, addDays(today, -1), today, todays.length > 0);
  const zone = me === null ? phoneZone() : zoneIn(me);
  const guide = <GuideLink t={t} guide="work" held={asOf !== null || phone.offline || phone.lines.some((line) => line.state === 'waiting' || line.state === 'sending')} />;
  const time = (at: number): ReactNode => <span className="srm-n">{clockAt(zone, at)}</span>;
  const until = awayUntil(own.away, today);
  // Out the day before yesterday is no news; out a little before midnight still is.
  const outToday = clock.outAt !== null && (dayAt(zone, clock.outAt) === today || now - clock.outAt < HOUR);
  const first = me === null ? today : weekIn(me, today);
  const severalPlaces = me !== null && placeIds(me).length > 1;

  const changes = own.changes.filter((change) => !seeing.has(change.shiftId));
  const changeOf = (shift: Shift): Change | undefined => changes.find((change) => change.shiftId === shift.id && change.now !== null);
  const seen = (change: Change): void => {
    setSeeing((had) => new Set([...had, change.shiftId]));
    setTrouble(null);
    haveSeen(phone.ports, change).then(
      () => tell(t('me.seen.done', 'Your lead sees that you know.')),
      () => {
        setSeeing((had) => new Set([...had].filter((one) => one !== change.shiftId)));
        setTrouble(t('me.seen.not', 'That did not go through. The change stays here until it does.'));
      },
    );
  };

  const press = (kind: Kind, where: Mine | null, breakSaid = false): void => {
    if (where === null) return setChoosing(true);
    setChoosing(false);
    the.press(where, kind, breakSaid);
    tell(t('me.noted.say', '{what} noted, {time}', { what: kindWord(t, kind), time: clockAt(where.zone, Date.now()) }));
  };
  const here = me === null ? null : (me.mine.find((one) => one.id === clock.memberId) ?? placeFor(me, own.shifts, now) ?? me.mine[0] ?? null);
  const clockIn = (): void => press('in', me === null ? null : placeFor(me, own.shifts, now));

  const card = (shift: Shift, size: 'srm-big' | 'srm-mid'): ReactNode => {
    const change = changeOf(shift);
    return (
      <div key={shift.id}>
        <ShiftBig t={t} say={say} shift={shift} placeName={placeName} names={beside.names(shift)} size={size} />
        {change === undefined ? null : (
          <div className="srm-tight" style={{ marginTop: 12 }}>
            <Notice icon="calendar-clock" title={newText(t, say, change)} />
            <button type="button" className="srm-btn wide" style={{ minHeight: 52 }} aria-disabled={asOf !== null || undefined} onClick={() => (asOf === null ? seen(change) : undefined)}>
              <Icon name="check" size={20} /> {t('me.seen', 'I have seen it')}
            </button>
          </div>
        )}
      </div>
    );
  };
  const dayLabel = (shift: Shift): string => (shift.day === today ? t('me.today.day', 'Today, {day}', { day: say.long(shift.day) }) : t('me.today.since', 'Since {day}', { day: say.long(shift.day) }));

  if (me !== null && me.mine.length === 0) {
    return (
      <Screen t={t} title={t('me.today.title', 'My shifts')} read={read} back={false} said={said}>
        {me.all.length === 0 ? (
          <End icon="calendar-days" title={t('me.none.title', 'You are not on the rota yet.')}>
            {planner ? t('me.none.planner', 'You make the rota. If you work here too, add yourself under People.') : t('me.none.body', 'Ask your lead to add you. Your shifts then stand here.')}
          </End>
        ) : (
          <End icon="calendar-days" title={t('me.left.gone', 'You do not work here any more.')}>
            {t('me.left.goneBody', 'What you worked stays here for you to read.')}
          </End>
        )}
        {me.all.length === 0 && planner ? <Press icon="calendar-days" onClick={() => void go({ to: WEEK })}>{t('me.none.week', 'Open the week')}</Press> : null}
        <Unsent t={t} the={the} zone={zone} memory={phone.queue.kept() === 'memory'} onSend={() => void phone.queue.send()} onDrop={(one) => void phone.queue.remove(one.lineId)} />
        {me.all.length === 0 ? null : <Press icon="clock" onClick={() => void go({ to: under(ME, 'hours') })}>{t('me.hours.title', 'My hours')}</Press>}
        {guide}
      </Screen>
    );
  }

  const shown = mine.length > 0 ? mine : next === undefined ? [] : [next];
  const elsewhere = changes.filter((change) => !shown.some((shift) => shift.id === change.shiftId));
  const breakOver = clock.state === 'in' && me !== null && (me.mine[0]?.clock.breakDueAt ?? null) !== null && now >= me.mine[0]!.clock.breakDueAt! + PATIENCE;
  const settled = (stay: Stay): boolean => answered.rows.some((row) => String(row['stint_id']) === stay.id && row['state'] === 'asked') || phone.lines.some((line) => line.kind === 'left' && line.meta['stint'] === stay.id && line.state !== 'refused' && line.state !== 'sent');

  const foot = ((): ReactNode => {
    if (me === null || the.loading) return null;
    if (the.noted !== null) return <Noted t={t} press={the.noted} clock={the.clock} offline={phone.offline} time={time} onUndo={() => the.undo(the.noted!)} />;
    if (clock.state === 'break')
      return (
        <div className="srm-stack">
          <Press huge look="main" icon="corner-down-left" onClick={() => press('back', here)}>{t('me.do.back', 'Back')}</Press>
          <Press icon="log-out" onClick={() => press('out', here)}>{t('me.do.out', 'Clock out')}</Press>
        </div>
      );
    if (breakOver)
      return (
        <div className="srm-stack">
          <p>
            <b>{t('me.noBreak.title', 'No break is noted today.')}</b> {t('me.noBreak.ask', 'Did you have one?')}
          </p>
          <Press huge icon="log-out" onClick={() => press('out', here, true)}>
            {t('me.do.out', 'Clock out')}
            <small>{t('me.noBreak.had', 'I had my break')}</small>
          </Press>
          <Press huge icon="log-out" onClick={() => press('out', here)}>
            {t('me.do.out', 'Clock out')}
            <small>{t('me.noBreak.none', 'no break')}</small>
          </Press>
          <Press icon="coffee" onClick={() => press('break', here)}>{t('me.do.break', 'Break')}</Press>
        </div>
      );
    if (clock.state === 'in')
      return (
        <div className="srm-stack">
          <Press huge icon="coffee" onClick={() => press('break', here)}>{t('me.do.break', 'Break')}</Press>
          <Press huge icon="log-out" onClick={() => press('out', here)}>{t('me.do.out', 'Clock out')}</Press>
        </div>
      );
    const wrong = clock.outAt !== null && now - clock.outAt < 2 * MINUTE;
    return ahead.length > 0 || wrong ? (
      <Press huge look="main" icon="log-in" onClick={clockIn}>{t('me.do.in', 'Clock in')}</Press>
    ) : (
      <Press icon="log-in" onClick={clockIn}>{t('me.do.inAll', 'Clock in all the same')}</Press>
    );
  })();

  return (
    <Screen
      t={t}
      title={t('me.today.title', 'My shifts')}
      read={read}
      back={false}
      loading={own.loading}
      error={own.error}
      onRetry={own.refetch}
      said={said}
      foot={foot}
      over={
        choosing && me !== null ? (
          <Asked title={t('me.where.title', 'Where are you working?')} onClose={() => setChoosing(false)}>
            {me.mine.map((one) => (
              <Press key={one.id} icon="store" onClick={() => press('in', one)}>
                <bdi>{placeName(one.placeId)}</bdi>
              </Press>
            ))}
            <Press look="quiet" onClick={() => setChoosing(false)}>{t('me.where.not', 'Not now')}</Press>
          </Asked>
        ) : null
      }
    >
      <Unsent t={t} the={the} zone={zone} memory={phone.queue.kept() === 'memory'} onSend={() => void phone.queue.send()} onDrop={(one) => void phone.queue.remove(one.lineId)} />
      {the.back ? <Notice icon="undo-2" title={t('me.undone', 'Undone.')}>{t('me.undone.body', 'It counts as if you had not pressed.')}</Notice> : null}
      {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
      {questions.map((stay) => (
        <Question key={stay.id} t={t} stay={stay} settled={settled(stay)} today={today} say={say} time={time} shift={own.shifts.find((shift) => shift.id === stay.shiftId)} onAnswer={() => void go({ to: under(ME, 'left', stay.id) })} />
      ))}

      {atWork || outToday ? (
        <section className="srm-card">
          <p className="srm-b">{t('me.today.day', 'Today, {day}', { day: say.long(today) })}</p>
          <div className="srm-big" style={{ marginTop: 4 }}>
            {clock.state === 'break'
              ? <Timed t={t('me.breakSince', 'Break since {time}')} time={time(clock.since ?? now)} />
              : clock.state === 'in'
                ? <Timed t={t('me.since', 'Since {time}')} time={time(clock.inSince ?? clock.since ?? now)} />
                : <Timed t={t('me.outAt', 'Out {time}')} time={time(clock.outAt!)} />}
          </div>
          {clock.state === 'break' && clock.inSince !== null ? <p className="srm-mut" style={{ marginTop: 4 }}><Timed t={t('me.inSince', 'In since {time}')} time={time(clock.inSince)} /></p> : null}
          {!atWork && now - clock.outAt! < 2 * MINUTE && the.noted === null ? (
            <p style={{ marginTop: 4 }}>
              <b>{t('me.mistake', 'By mistake?')}</b> {t('me.mistake.body', 'Clock in again. Within two minutes it is as if nothing happened.')}
            </p>
          ) : null}
        </section>
      ) : null}

      {until !== null && mine.length === 0 && !atWork ? (
        <section className="srm-card">
          <div className="srm-mid">{t('me.awayUntil', 'You are away until {day}.', { day: say.day(until) })}</div>
        </section>
      ) : null}
      {atWork && mine.length === 1 && changeOf(mine[0]!) === undefined ? (
        <section className="srm-card">
          <p><Timed t={t('me.yourShift.line', 'Your shift {time}, {where}', { time: '{time}', where: jobAndPlace(t, mine[0]!, placeName) })} time={<span className="srm-n">{span(mine[0]!)}</span>} /></p>
          <p className="srm-mut">{withText(t, say, beside.names(mine[0]!))}</p>
        </section>
      ) : mine.length > 0 ? (
        <section className="srm-card">
          <p className="srm-b" style={{ marginBottom: 6 }}>{atWork ? t('me.yourShift', 'Your shift') : dayLabel(mine[0]!)}</p>
          {mine.map((shift, i) => (
            <div key={shift.id} style={i === 0 ? {} : { borderTop: '1px solid var(--border-strong)', marginTop: 14, paddingTop: 14 }}>
              {card(shift, atWork || mine.length > 1 ? 'srm-mid' : 'srm-big')}
            </div>
          ))}
        </section>
      ) : atWork ? null : (
        <section className="srm-card">
          <p className="srm-b" style={{ marginBottom: 6 }}>
            {next === undefined
              ? t('me.next.none', 'No shift of yours is out yet.')
              : until !== null
                ? t('me.next', 'Your next shift:')
                : todays.length > 0
                  ? t('me.next.more', 'Nothing more today. Your next shift:')
                  : t('me.next.today', 'Nothing today. Your next shift:')}
          </p>
          {next === undefined ? (
            <p className="srm-mut">{t('me.next.noneBody', 'When a week with shifts for you comes out, they stand here.')}</p>
          ) : (
            <>
              <p className="srm-next">{next.day === addDays(today, 1) ? t('me.next.tomorrow', 'Tomorrow, {day}', { day: say.long(next.day) }) : say.long(next.day)}</p>
              {card(next, 'srm-mid')}
            </>
          )}
        </section>
      )}

      {elsewhere.length === 0 || me === null ? null : (
        <section className="srm-tight">
          <h2>{t('me.changes', 'What changed')}</h2>
          <ul className="srm-card list srm-lines">
            {elsewhere.map((change) => (
              <ChangeLine key={`${change.shiftId} ${change.memberId}`} t={t} say={say} me={me} change={change} off={asOf !== null} onSeen={seen} />
            ))}
          </ul>
        </section>
      )}
      {me === null ? null : <RequestRows t={t} read={read} requests={requests} which={(one) => waiting(one, now) || (one.answeredAt ?? one.askedAt) > now - 3 * 24 * 60 * MINUTE} />}
      {me === null || mine[0] === undefined ? null : <LeadNote t={t} text={noteFor(me, own.notes, mine[0].id)} />}

      <section>
        <button type="button" className="srm-bare" onClick={() => void go({ to: under(ME, 'week') })}>
          <h2 className="srm-grow">{t('me.yourWeek', 'Your week')}</h2>
          <Icon name="chevron-right" size={22} />
        </button>
        <TheirWeek t={t} say={say} first={first} today={today} shifts={own.shifts} away={own.away} places={severalPlaces ? placeName : null} />
      </section>
      <nav aria-label={t('me.more', 'More')} className="srm-card list">
        <ul className="srm-lines">
          {([
            ['open', 'megaphone', t('me.open.title', 'Open shifts'), open.shifts.length],
            ['cannot', 'calendar-x', t('me.cannot.title', 'When I can’t'), 0],
            ['hours', 'clock', t('me.hours.title', 'My hours'), 0],
          ] as const).map(([to, icon, label, count]) => (
            <li key={to}>
              <button type="button" className="srm-bare srm-link" onClick={() => void go({ to: under(ME, to) })}>
                <span className="srm-mut" style={{ display: 'inline-flex' }}><Icon name={icon} size={21} /></span>
                <b className="srm-grow">{label}</b>
                {count === 0 ? null : <span className="srm-n">{count}</span>}
                <Icon name="chevron-right" size={21} />
              </button>
            </li>
          ))}
        </ul>
      </nav>
      {guide}
    </Screen>
  );
}

/** A sentence with a time in it, the time in the letters of a clock. */
export function Timed({ t: sentence, time }: { t: string; time: ReactNode }): ReactNode {
  const [before = '', after = ''] = sentence.split('{time}');
  return <>{before}{time}{after}</>;
}

function LeadNote({ t, text }: { t: AddOnTranslate; text: string | null }): ReactNode {
  return text === null ? null : (
    <section className="srm-card quiet">
      <div className="srm-row top">
        <span className="srm-mut" style={{ marginTop: 2 }}><Icon name="message-square" size={21} /></span>
        <p className="srm-grow">
          <b>{t('me.lead', 'Your lead')}</b>
          <br />
          <bdi>{text}</bdi>
        </p>
      </div>
    </section>
  );
}

function Noted({ t, press, clock, offline, time, onUndo }: { t: AddOnTranslate; press: Pressed; clock: { state: string; inSince: number | null }; offline: boolean; time: (at: number) => ReactNode; onUndo: () => void }): ReactNode {
  const kept = press.state === 'waiting';
  return (
    <div role="status" className="srm-row" style={{ gap: 12, minHeight: 72 }}>
      <span className={kept ? 'srm-warn' : 'srm-pos'} style={{ display: 'inline-flex' }}>
        <Icon name={kept ? 'cloud-upload' : 'circle-check'} size={32} />
      </span>
      <div className="srm-grow">
        <div style={{ fontSize: '1.3125rem', fontWeight: 800, lineHeight: 1.25 }}>
          <Timed t={t('me.noted', 'Noted {time}')} time={time(press.at)} />
        </div>
        <p className={kept ? '' : 'srm-mut'}>
          {kept ? (offline ? t('me.willBeSent', 'will be sent') : t('me.sending', 'is being sent')) : clock.state === 'break' ? t('me.onBreak', 'On a break') : clock.state === 'in' && clock.inSince !== null ? <Timed t={t('me.inSince', 'In since {time}')} time={time(clock.inSince)} /> : t('me.clockedOut', 'You are out')}
        </p>
      </div>
      <button type="button" className="srm-btn" onClick={onUndo}>
        <Icon name="undo-2" size={21} /> {t('me.undo', 'Undo')}
      </button>
    </div>
  );
}

/** What has not arrived. It stands on the first screen until it has, or until somebody was told. */
function Unsent({ t, the, zone, memory, onSend, onDrop }: { t: AddOnTranslate; the: { waiting: readonly Pressed[]; refused: readonly Pressed[]; noted: Pressed | null }; zone: string; memory: boolean; onSend: () => void; onDrop: (press: Pressed) => void }): ReactNode {
  const late = the.waiting.filter((press) => press.lineId !== the.noted?.lineId);
  const line = (press: Pressed): string => `${kindWord(t, press.kind)} ${clockAt(press.zone ?? zone, press.at)}`;
  return (
    <>
      {late.length === 0 ? null : (
        <section className="srm-card" style={{ borderColor: 'var(--warn)' }}>
          <div className="srm-tight">
            <Notice tone="warn" icon="cloud-upload" title={t('me.unsent', '{count, plural, one {One tap is not sent yet.} other {# taps are not sent yet.}}', { count: late.length })}>
              {listed(t, late.map(line))}{stop(t)} {memory ? t('me.unsent.memory', 'It is kept only while this page is open: do not close it.') : t('me.unsent.body', 'It is kept on this phone with its time, and goes when the line is back.')}
            </Notice>
            <Press icon="send" onClick={onSend}>{t('me.sendNow', 'Send it now')}</Press>
          </div>
        </section>
      )}
      {the.refused.map((press) => (
        <section key={press.lineId} className="srm-card" style={{ borderColor: 'var(--danger)' }}>
          <div className="srm-tight">
            <Notice tone="danger" icon="circle-x" title={t('me.refused', '{tap} was not taken.', { tap: line(press) })}>
              {press.why?.code === 'POSTING_REFUSED' ? t('me.left.refused', 'It was after your last day at work.') : refusal(t, { code: press.why?.code ?? '', message: press.why?.message ?? '' }).message} {t('me.refused.body', 'Tell your lead this time. They can enter it for you.')}
            </Notice>
            <Press onClick={() => onDrop(press)}>{t('me.refused.told', 'I have told them')}</Press>
          </div>
        </section>
      ))}
    </>
  );
}

function Question({ t, stay, settled, today, say, time, shift, onAnswer }: { t: AddOnTranslate; stay: Stay; settled: boolean; today: string; say: { day: (day: string) => string }; time: (at: number) => ReactNode; shift: Shift | undefined; onAnswer: () => void }): ReactNode {
  if (settled)
    return (
      <Notice icon="hourglass" title={say.day(stay.day)}>
        {t('me.question.settled', 'You have answered. Your lead looks at it.')}
      </Notice>
    );
  const title =
    stay.question === 'no-in'
      ? t('me.question.in', 'When did you come on {day}?', { day: say.day(stay.day) })
      : stay.question === 'time'
        ? t('me.question.time', 'Something is wrong with {day}.', { day: say.day(stay.day) })
        : stay.day === today
          ? t('me.question.today', 'When did you leave?')
          : stay.day === addDays(today, -1)
            ? t('me.question.yesterday', 'When did you leave yesterday?')
            : t('me.question.day', 'When did you leave on {day}?', { day: say.day(stay.day) });
  return (
    <section className="srm-card ask">
      <h2 style={{ fontSize: '1.3125rem' }}>{title}</h2>
      <p style={{ marginTop: 6 }}>
        {stay.inAt !== null ? <Timed t={t('me.question.noOut', 'In {time}, no Out.')} time={time(stay.inAt)} /> : stay.outAt !== null ? <Timed t={t('me.question.noIn', 'Out {time}, no In.')} time={time(stay.outAt)} /> : null}{' '}
        {shift === undefined ? null : <Timed t={t('me.question.shift', 'Shift ended {time}.')} time={time(shift.endsAt)} />}
      </p>
      <div style={{ marginTop: 14 }}>
        <Press onClick={onAnswer}>{t('me.question.answer', 'Answer')}</Press>
      </div>
    </section>
  );
}
