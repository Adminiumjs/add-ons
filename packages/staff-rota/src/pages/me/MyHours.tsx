/** The hours that were noted, week by week, what became of each question about them, and "Something is wrong". */
import { useMemo, useState, type ReactNode } from 'react';

import { addDays, dayAt } from '../../shared/time.ts';
import { Skeleton, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { comma, quoted } from '../shared/marks.ts';
import { ME, under } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { useWhere } from '../shared/where.ts';
import { clockAt, hm, lengthOf, timeOf } from '../week/when.ts';
import { Choice, End, Icon, Notice, Pick, Press, Screen, Typed } from './frame.tsx';
import { beforeOf, correctionValues, differenceText, firstAfter, momentFor, piecesOf, versionsIn, type SheetState } from './hours.ts';
import { type Correction, correctionsIn, everyId, type Me, type Mine, phoneZone, type Stay, staysIn, weekIn, zoneOf } from './mine.ts';
import { WeekBar } from './MyWeek.tsx';
import type { Phone } from './phone.ts';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { Timed } from './Today.tsx';
import { refusedIn, useMe, type MeRead } from './use-me.ts';

/** The saves this screen and "When did you leave?" keep on the phone. */
export const CORRECT = ['correct', 'left'];
/** What this phone still holds about a stay. */
export const keptFor = (phone: Phone, stayId: string) => phone.lines.filter((line) => CORRECT.includes(line.kind) && line.meta['stint'] === stayId && line.state !== 'sent').at(-1);
export const zoneFor = (me: Me, memberId: string): string => me.all.find((one) => one.id === memberId)?.zone ?? zoneOf(me, '');

export function MyHours({ t }: { t: AddOnTranslate }): ReactNode {
  const [, first = ''] = useWhere();
  const [picked, setPicked] = useState<string | null>(null);
  if (first === '') return <Hours t={t} picked={picked} onPick={setPicked} />;
  return <Wrong key={first} t={t} stayId={first === 'missing' ? null : first} />;
}

const SIGN: Readonly<Record<SheetState, string>> = { open: 'clock', approved: 'circle-check', changed: 'history' };
const CHIP: Readonly<Record<SheetState, string>> = { open: '', approved: 'pos', changed: 'warn' };

function Hours({ t, picked, onPick }: { t: AddOnTranslate; picked: string | null; onPick: (first: string) => void }): ReactNode {
  const read = useMe(t);
  const { me, today, say } = read;
  const go = useNavigate();
  const thisWeek = me === null ? today : weekIn(me, today);
  const first = picked ?? thisWeek;
  return (
    <Screen t={t} title={t('me.hours.title', 'My hours')} read={read} foot={<Press onClick={() => void go({ to: under(ME, 'hours', 'which') })}>{t('me.wrong.title', 'Something is wrong')}</Press>}>
      <WeekBar t={t} say={say} first={first} after={first < thisWeek} onGo={onPick} />
      {me === null ? null : <WeekOfHours key={first} t={t} read={read} me={me} first={first} now={first === thisWeek} />}
    </Screen>
  );
}

/** One week. Another week is another one of these, so nothing is ever said about it from the rows of the one before. */
function WeekOfHours({ t, read, me, first, now }: { t: AddOnTranslate; read: MeRead; me: Me; first: string; now: boolean }): ReactNode {
  const { say, placeName, phone } = read;
  const go = useNavigate();
  const ids = everyId(me);
  const on = ids.length > 0;
  const rows = useRows('stays', on ? ask.stays(ids, first) : null);
  const sheets = useRows('sheets', on ? ask.sheets(ids, first) : null);
  const asked = useRows('corrections', on ? ask.corrections(ids, first, addDays(first, 6)) : null);
  const stays = useMemo(() => staysIn(me, rows.rows), [me, rows.rows]);
  const corrections = useMemo(() => correctionsIn(me, asked.rows), [me, asked.rows]);
  const settled = corrections.filter((one) => one.state === 'applied' && one.stintId !== null).map((one) => one.stintId!);
  const versions = useRows('versions', settled.length === 0 ? null : ask.versions(ids, [...new Set(settled)].sort()));
  const known = useMemo(() => versionsIn(versions.rows), [versions.rows]);
  const pieces = piecesOf(first, sheets.rows, stays, corrections);
  const empty = pieces.every((piece) => piece.stays.length + piece.missing.length === 0);
  const placeOf = (memberId: string): string => placeName(me.all.find((one) => one.id === memberId)?.placeId ?? '');
  const stateWord = (state: SheetState): string => ({ open: t('me.hours.open', 'Open'), approved: t('me.hours.approved', 'Approved'), changed: t('me.hours.changed', 'Changed since') })[state];

  const about = (stay: Stay | null, one: Correction, zone: string): ReactNode => {
    const before = one.state === 'applied' ? beforeOf(known, one) : stay;
    const what = differenceText(t, zone, before, one);
    if (one.state === 'asked')
      return (
        <div className="srm-row top" style={{ gap: 9 }}>
          <span style={{ marginTop: 3, display: 'inline-flex' }}><Icon name="hourglass" size={19} /></span>
          <span>{one.own ? <Timed t={t('me.hours.asked', 'You asked: {what}. Your lead looks at it.', { what: '{time}' })} time={<b>{what}</b>} /> : <Timed t={t('me.hours.askedFor', 'Asked for you: {what}.', { what: '{time}' })} time={<b>{what}</b>} />}</span>
        </div>
      );
    if (one.state === 'refused')
      return (
        <Notice icon="circle-x" title={t('me.stand.leadNo', 'Your lead said no.')}>
          {t('me.hours.stays', 'It stays as it was. You asked: {what}.', { what })}
          {one.why === '' ? null : <><br />{quoted(t, one.why)}</>}
        </Notice>
      );
    if (one.state === 'applied')
      return one.own ? (
        <Notice tone="pos" icon="check" title={t('me.stand.leadYes', 'Your lead said yes.')}>{what}</Notice>
      ) : (
        <Notice icon="pencil" title={t('me.hours.leadChanged', 'Your lead changed this.')}>
          {what}
          <br />{quoted(t, one.reason)}
          {stay === null ? null : <div style={{ marginTop: 10 }}><Press onClick={() => void go({ to: under(ME, 'hours', stay.id) })}>{t('me.wrong.title', 'Something is wrong')}</Press></div>}
        </Notice>
      );
    return null;
  };

  const row = (stay: Stay): ReactNode => {
    const zone = zoneFor(me, stay.memberId);
    const at = (moment: number | null): ReactNode => <span className="srm-n">{moment === null ? '–' : clockAt(zone, moment)}</span>;
    const own = corrections.filter((one) => one.stintId === stay.id && one.state !== 'withdrawn');
    const last = own.at(-1);
    const kept = keptFor(phone, stay.id);
    const running = stay.state === 'running';
    const pause = running ? null : <span className="srm-mut srm-small" style={{ display: 'block' }}>{stay.breakMinutes > 0 ? t('me.hours.break', 'Break {length}', { length: hm(stay.breakMinutes) }) : t('me.hours.noBreak', 'No break')}{comma(t)}<bdi>{placeOf(stay.memberId)}</bdi></span>;
    return (
      <li key={stay.id} style={{ padding: '12px 14px', display: 'grid', gap: 8 }}>
        <div className="srm-row top">
          <span className="srm-grow">
            <b>{say.day(stay.day)}</b>
            <span style={{ display: 'block' }}>
              {running ? <Timed t={t('me.inSince', 'In since {time}')} time={at(stay.inAt)} /> : stay.state === 'asks' ? (stay.outAt === null ? <Timed t={t('me.question.noOut', 'In {time}, no Out.')} time={at(stay.inAt)} /> : stay.inAt === null ? <Timed t={t('me.question.noIn', 'Out {time}, no In.')} time={at(stay.outAt)} /> : <>{at(stay.inAt)}–{at(stay.outAt)}</>) : <>{at(stay.inAt)}–{at(stay.outAt)}</>}
            </span>
            {pause}
          </span>
          {running ? null : <b className="srm-n" style={{ fontSize: '1.3125rem' }}>{stay.state === 'asks' ? '?' : hm(stay.minutes)}</b>}
        </div>
        {kept !== undefined ? <KeptLine t={t} phone={phone} line={kept} /> : last !== undefined ? about(stay, last, zone) : stay.state === 'asks' ? <Press onClick={() => void go({ to: under(ME, 'left', stay.id) })}>{t('me.question.answer', 'Answer')}</Press> : null}
      </li>
    );
  };

  if (rows.loading || sheets.loading || asked.loading) return <div role="status"><span className="sr-only">{t('me.loading', 'Your hours are being fetched.')}</span><Skeleton /></div>;
  const failed = refusedIn(rows, sheets, asked);
  if (failed !== null || (rows.error !== null && rows.rows.length === 0))
    return (
      <div className="srm-tight">
        <Notice tone="danger" icon="circle-x" title={failed === null ? t('me.hours.notRead', 'Your hours could not be fetched.') : refusal(t, failed).message} />
        <Press onClick={() => (rows.refetch(), sheets.refetch(), asked.refetch())}>{t('me.again', 'Try again')}</Press>
      </div>
    );
  return (
    <>
      {empty ? (
        <End icon="clock" title={t('me.hours.none', 'Nothing noted this week.')} />
      ) : (
        pieces.map((piece) => (
          <section key={piece.from} className="srm-tight">
            <div className="srm-row" style={{ flexWrap: 'wrap' }}>
              <b className="srm-grow">{pieces.length > 1 ? (piece.from === piece.to ? say.day(piece.from) : `${say.day(piece.from < first ? first : piece.from)} – ${say.day(piece.to)}`) : now ? t('me.hours.soFar', 'So far') : t('me.hours.total', 'Together')}</b>
              <span className={`srm-chip ${CHIP[piece.state]}`}><Icon name={SIGN[piece.state]} size={17} />{stateWord(piece.state)}</span>
              <b className="srm-n" style={{ fontSize: '1.5rem' }}>{hm(piece.minutes)}</b>
            </div>
            <ul className="srm-card list srm-lines">
              {piece.stays.map(row)}
              {piece.missing.map((one) => (
                <li key={`m${one.id}`} style={{ padding: '12px 14px', display: 'grid', gap: 8 }}>
                  <b>{say.day(one.day)}</b>
                  {about(null, one, zoneFor(me, one.memberId))}
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
      {phone.lines.filter((line) => line.kind === 'correct' && line.meta['stint'] === null && line.state !== 'sent').map((line) => (
        <KeptLine key={line.id} t={t} phone={phone} line={line} />
      ))}
    </>
  );
}

export function KeptLine({ t, phone, line }: { t: AddOnTranslate; phone: Phone; line: Phone['lines'][number] }): ReactNode {
  return line.state === 'refused' ? (
    <div className="srm-tight">
      <Notice tone="danger" icon="circle-x" title={t('me.hours.notTaken', 'What you wrote was not taken.')}>{refusal(t, { code: line.refusal?.code ?? '', message: line.refusal?.message ?? '' }).message}</Notice>
      <Press onClick={() => void phone.queue.remove(line.id)}>{t('me.ok', 'Good')}</Press>
    </div>
  ) : (
    <div className="srm-row" style={{ gap: 9 }}>
      <span className="srm-warn" style={{ display: 'inline-flex' }}><Icon name="cloud-upload" size={20} /></span>
      <span>{t('me.hours.kept', 'What you wrote will be sent.')}</span>
    </div>
  );
}

function Wrong({ t, stayId }: { t: AddOnTranslate; stayId: string | null }): ReactNode {
  const read = useMe(t);
  const { me, today, say } = read;
  const go = useNavigate();
  const which = stayId === 'which';
  const rows = useRows('wrong', me === null || me.all.length === 0 || stayId === null ? null : which ? ask.lately(everyId(me), today) : ask.stay(everyId(me), stayId));
  const stays = me === null ? [] : staysIn(me, rows.rows).filter((stay) => stay.state === 'done' || stay.state === 'asks').filter((stay) => stay.minutes > 1 || stay.state === 'asks');
  const back = under(ME, 'hours');
  if (which)
    return (
      <Screen t={t} title={t('me.wrong.title', 'Something is wrong')} read={read} back={back} loading={rows.loading}>
        <h2>{t('me.wrong.which', 'Which day?')}</h2>
        <Choice label={t('me.wrong.which', 'Which day?')}>
          {stays.slice(0, 14).map((stay) => {
            const zone = me === null ? phoneZone() : zoneFor(me, stay.memberId);
            return (
              <Pick key={stay.id} on={false} onClick={() => void go({ to: under(ME, 'hours', stay.id) })}>
                <b className="srm-grow">{say.day(stay.day)}</b>
                <span className="srm-n">{stay.inAt === null ? '–' : clockAt(zone, stay.inAt)}–{stay.outAt === null ? '?' : clockAt(zone, stay.outAt)}</span>
              </Pick>
            );
          })}
          <Pick on={false} onClick={() => void go({ to: under(ME, 'hours', 'missing') })}>
            <b className="srm-grow">{t('me.wrong.missing', 'A day is missing')}</b>
          </Pick>
        </Choice>
      </Screen>
    );
  const stay = stays.find((one) => one.id === stayId) ?? null;
  return stayId !== null && (stay === null || me === null) ? (
    <Screen t={t} title={t('me.wrong.title', 'Something is wrong')} read={read} back={back} loading={rows.loading} error={rows.error} onRetry={rows.refetch}>
      <End icon="clock" title={t('me.wrong.gone', 'This is not there any more.')} />
    </Screen>
  ) : (
    <WrongForm key={stay?.id ?? 'missing'} t={t} read={read} stay={stay} back={back} />
  );
}

function WrongForm({ t, read, stay, back }: { t: AddOnTranslate; read: MeRead; stay: Stay | null; back: string }): ReactNode {
  const { me, now, today, say, placeName, phone } = read;
  const go = useNavigate();
  const [where, setWhere] = useState<Mine | null>(null);
  const member = me?.all.find((one) => one.id === stay?.memberId) ?? where ?? (me?.mine.length === 1 ? me.mine[0]! : null);
  const zone = member?.zone ?? phoneZone();
  const at = (moment: number | null): string => (moment === null ? '' : clockAt(zone, moment));
  const [day, setDay] = useState(stay?.day ?? '');
  const [came, setCame] = useState(at(stay?.inAt ?? null));
  const [left, setLeft] = useState(at(stay?.outAt ?? null));
  const [pause, setPause] = useState(hm(stay?.breakMinutes ?? 0));
  const [reason, setReason] = useState('');
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<'sent' | 'kept' | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [said, tell] = useSaid();

  const [start, end, length] = [timeOf(came), timeOf(left), lengthOf(pause)];
  const from = start === null || day === '' ? null : momentFor(zone, stay?.inAt == null ? day : (dayAt(zone, stay.inAt) ?? day), start, stay?.inAt ?? null);
  const to = from === null || end === null ? null : stay?.outAt != null && clockAt(zone, stay.outAt) === end && stay.outAt > from ? stay.outAt : firstAfter(zone, from, end);
  const wrongTime = t('me.time.bad', 'A time like 6:30');
  const bad = {
    where: member === null ? t('me.wrong.where', 'Choose where.') : null,
    day: stay !== null ? null : day === '' ? t('me.cannot.pickDay', 'Choose a day.') : day > today ? t('me.wrong.future', 'This day is still to come.') : null,
    came: start === null ? wrongTime : null,
    left: end === null ? wrongTime : to !== null && to > now ? t('me.wrong.later', 'This is still to come.') : null,
    pause: length === null ? t('me.wrong.break', 'A length like 0:30') : from !== null && to !== null && length * 60_000 >= to - from ? t('me.wrong.breakLong', 'The break is longer than the time at work.') : null,
    reason: reason.trim().length < 3 ? t('me.wrong.reason', 'A few words, so that your lead understands.') : null,
  };
  const shows = (one: string | null): string | null => (checked ? one : null);

  const keep = (what: Correction['what']): void => {
    setChecked(true);
    const needed = what === 'not-work' ? [bad.reason] : Object.values(bad);
    if (busy || member === null || needed.some((one) => one !== null)) return;
    // Nothing but the break, and there was none: said as that, it holds whatever is set for breaks.
    const only = what === 'times' && stay !== null && length === 0 && stay.breakMinutes > 0 && from === stay.inAt && to === stay.outAt;
    const times = what === 'not-work' ? null : { inAt: from!, outAt: to!, breakMinutes: length! };
    setBusy(true);
    setTrouble(null);
    phone.keep('correct', 'corrections', correctionValues({ id: stay?.id ?? null, memberId: member.id, day }, only ? 'no-break' : what, times, reason), undefined, { stint: stay?.id ?? null }).then(
      (line) => {
        setBusy(false);
        if (line.state === 'refused') {
          void phone.queue.remove(line.id);
          setTrouble(refusal(t, { code: line.refusal?.code ?? '', message: line.refusal?.message ?? '' }).message);
          return;
        }
        setDone(line.state === 'sent' ? 'sent' : 'kept');
        tell(t('me.wrong.sent', 'Sent.'));
      },
      () => {
        setBusy(false);
        setTrouble(t('refusal.other', 'This could not be saved. Try again.'));
      },
    );
  };

  if (done !== null)
    return (
      <Screen t={t} title={t('me.wrong.title', 'Something is wrong')} read={read} back={back} said={said} foot={<Press onClick={() => void go({ to: back })}>{t('me.wrong.back', 'To my hours')}</Press>}>
        <End icon={done === 'sent' ? 'circle-check' : 'cloud-upload'} tone={done === 'sent' ? 'pos' : 'warn'} title={t('me.wrong.thanks', 'Thank you.')}>
          {done === 'sent' ? t('me.wrong.looks', 'Your lead looks at it. The answer stands in your hours.') : t('me.keptBody', 'It is sent when the line is back.')}
        </End>
      </Screen>
    );
  return (
    <Screen
      t={t}
      title={t('me.wrong.title', 'Something is wrong')}
      read={read}
      back={back}
      said={said}
      foot={
        <div className="srm-tight">
          {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
          <Press look="main" icon="send" off={busy} onClick={() => keep('times')}>{t('me.send', 'Send')}</Press>
        </div>
      }
    >
      {stay === null ? (
        <>
          <Typed label={t('me.cannot.day', 'Day')} type="date" max={today} value={day} onChange={setDay} bad={shows(bad.day)} />
          {me === null || me.mine.length < 2 ? null : (
            <section className="srm-tight">
              <h2>{t('me.where.title', 'Where are you working?')}</h2>
              <Choice label={t('me.where.title', 'Where are you working?')}>
                {me.mine.map((one) => (
                  <Pick key={one.id} on={one.id === where?.id} onClick={() => setWhere(one)}><b className="srm-grow"><bdi>{placeName(one.placeId)}</bdi></b></Pick>
                ))}
              </Choice>
              {shows(bad.where) === null ? null : <b role="alert" style={{ color: 'var(--danger)' }}>{bad.where}</b>}
            </section>
          )}
        </>
      ) : (
        <section className="srm-card">
          <b>{say.day(stay.day)}</b>
          <p><span className="srm-n">{at(stay.inAt) || '–'}–{at(stay.outAt) || '?'}</span>{comma(t)}{stay.breakMinutes > 0 ? t('me.hours.break', 'Break {length}', { length: hm(stay.breakMinutes) }) : t('me.hours.noBreak', 'No break')}</p>
        </section>
      )}
      <h2>{t('me.wrong.what', 'What should stand there?')}</h2>
      <div className="srm-two">
        <Typed label={t('me.kind.in', 'In')} inputMode="numeric" autoComplete="off" value={came} onChange={setCame} bad={shows(bad.came)} />
        <Typed label={t('me.kind.out', 'Out')} inputMode="numeric" autoComplete="off" value={left} onChange={setLeft} bad={shows(bad.left)} />
      </div>
      <Typed label={t('me.kind.break', 'Break')} inputMode="numeric" autoComplete="off" value={pause} onChange={setPause} bad={shows(bad.pause)} />
      <Typed label={t('me.why', 'What happened?')} value={reason} maxLength={300} onChange={setReason} bad={shows(bad.reason)} />
      <p className="srm-mut">{t('me.wrong.looks', 'Your lead looks at it. The answer stands in your hours.')}</p>
      {stay === null ? null : <Press look="quiet" off={busy} onClick={() => keep('not-work')}>{t('me.wrong.notWork', 'I was not at work at all')}</Press>}
    </Screen>
  );
}
