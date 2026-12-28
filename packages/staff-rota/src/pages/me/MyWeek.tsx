/** Seven days, who is there on each, and what is new until it was opened. */
import { useState, type ReactNode } from 'react';

import { addDays } from '../../shared/time.ts';
import { useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { comma } from '../shared/marks.ts';
import { ME, under } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { daysOf } from '../week/data.ts';
import { span, type Say } from '../week/say.ts';
import { haveSeen } from './acts.ts';
import { End, Icon, Notice, Press, Screen } from './frame.tsx';
import { awayOn, isMine, placeIds, waiting, weekIn, zoneIn, type Change, type Shift } from './mine.ts';
import { MyPaper } from './MyPaper.tsx';
import { ChangeLine, newText, withText } from './parts.tsx';
import { ask } from './questions.ts';
import { standText, useRequests } from './RequestList.tsx';
import { useRows } from './rows.ts';
import { useMe } from './use-me.ts';
import { AHEAD, useBeside, useShifts } from './use-shifts.ts';

export function WeekBar({ t, say, first, onGo, before = true, after = true }: { t: AddOnTranslate; say: Say; first: string; onGo: (first: string) => void; before?: boolean; after?: boolean }): ReactNode {
  return (
    <div className="srm-row" style={{ gap: 4 }}>
      <button type="button" className="srm-icon" aria-label={t('me.weekBefore', 'Week before')} disabled={!before} style={before ? {} : { opacity: 0.3 }} onClick={() => onGo(addDays(first, -7))}>
        <Icon name="chevron-left" size={24} />
      </button>
      <b className="srm-grow" aria-live="polite" style={{ textAlign: 'center', fontSize: '1.1875rem' }}>
        {say.week(first)}
      </b>
      <button type="button" className="srm-icon" aria-label={t('me.weekAfter', 'Week after')} disabled={!after} style={after ? {} : { opacity: 0.3 }} onClick={() => onGo(addDays(first, 7))}>
        <Icon name="chevron-right" size={24} />
      </button>
    </div>
  );
}

export function MyWeek({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useMe(t);
  const { me, now, today, say, placeName, phone, asOf } = read;
  const go = useNavigate();
  const own = useShifts(read);
  const requests = useRequests(read);
  const [picked, setPicked] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const [said, tell] = useSaid();
  const thisWeek = me === null ? today : weekIn(me, today);
  const first = picked ?? thisWeek;
  const beside = useBeside(read, first, addDays(first, 6), me !== null && me.mine.length > 0);
  const weeks = useRows('weeks', me === null || me.mine.length === 0 ? null : ask.weeks(placeIds(me), addDays(thisWeek, -13)));
  const mine = (memberId: string | null): boolean => me !== null && isMine(me, memberId);

  // A week is out when one of the places has published it: the others say nothing yet, and are named.
  const out = weeks.rows.filter((row) => String(row['week_of']).slice(0, 10) >= addDays(first, -6) && String(row['week_of']).slice(0, 10) <= addDays(first, 6)).filter((row) => me?.mine.some((one) => one.placeId === String(row['place_id']) && weekOfIs(String(row['week_of']).slice(0, 10), first)) === true);
  const missing = me === null ? [] : me.mine.filter((one) => !out.some((row) => String(row['place_id']) === one.placeId));
  const shown = own.shifts.filter((shift) => shift.day >= first && shift.day <= addDays(first, 6));
  const off = own.cancelled.filter((shift) => shift.day >= first && shift.day <= addDays(first, 6));
  const nothingOut = !weeks.loading && weeks.error === null && out.length === 0 && shown.length === 0;
  const last = addDays(thisWeek, Math.floor(AHEAD / 7) * 7 - 7);
  const several = me !== null && placeIds(me).length > 1;
  const lostOnes = own.changes.filter((change) => change.now === null);

  const seen = (change: Change): void => {
    setTrouble(false);
    haveSeen(phone.ports, change).then(
      () => (tell(t('me.seen.done', 'Your lead sees that you know.')), own.refetch()),
      () => setTrouble(true),
    );
  };

  const line = (shift: Shift, day: string): ReactNode => {
    const past = shift.endsAt <= now;
    const change = own.changes.find((one) => one.shiftId === shift.id);
    const asked = requests.all.find((one) => waiting(one.request, now) && ((one.side === 'from' && one.request.shiftId === shift.id) || (one.side === 'to' && one.request.otherId === shift.id)));
    const names = past ? null : withText(t, say, beside.names(shift));
    const inner = (
      <>
        {dayCell(day)}
        <span className="srm-grow" style={{ lineHeight: 1.35 }}>
          <b style={{ fontSize: past ? undefined : 'min(1.3125rem,6.9vw)' }}><span className="srm-n">{span(shift)}</span></b>{' '}
          {change === undefined ? null : (
            <span className="srm-chip info"><Icon name="calendar-clock" size={16} /> {t('me.new', 'New')}</span>
          )}
          <span style={{ display: 'block' }}>
            <bdi>{shift.jobName}</bdi>
            {several ? <>{shift.jobName === null ? '' : comma(t)}<b><bdi>{placeName(shift.placeId)}</bdi></b></> : null}
          </span>
          {names === null ? null : <span className="srm-mut srm-small" style={{ display: 'block' }}><bdi>{names}</bdi></span>}
          {change === undefined ? null : <span className="srm-small" style={{ display: 'block' }}>{newText(t, say, change)}</span>}
          {asked === undefined ? null : (
            <span className="srm-small" style={{ display: 'flex', gap: 6, marginTop: 3 }}>
              <Icon name={asked.request.kind === 'swap' ? 'arrow-right-left' : 'megaphone'} size={17} />
              <span>
                {asked.request.kind === 'swap' ? t('me.week.swapAsked', 'Swap asked.') : t('me.week.dropAsked', 'You asked to give it away.')} {standText(t, asked, now, mine, nameIn(asked.side === 'from' ? asked.other : asked.shift))} {asked.side === 'from' ? t('me.week.stillYours', 'Until then it is yours.') : null}
              </span>
            </span>
          )}
        </span>
        {past ? null : <Icon name="chevron-right" size={21} />}
      </>
    );
    return past ? <div className="srm-line">{inner}</div> : <button type="button" className="srm-bare srm-line" style={{ minHeight: 72, alignItems: 'flex-start' }} onClick={() => void go({ to: under(ME, 'swap', shift.id) })}>{inner}</button>;
  };
  const nameIn = (shift: Shift | null): string | null => (shift?.personId == null ? null : beside.nameOf(shift.personId));
  const dayCell = (day: string): ReactNode => (
    <span className="day">
      {say.head(day)}
      {day === today ? <span style={{ display: 'block', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>{t('me.today', 'Today')}</span> : null}
    </span>
  );

  return (
    <Screen t={t} title={t('me.week.title', 'My week')} read={read} loading={own.loading} error={own.error} onRetry={own.refetch} said={said}>
      <WeekBar t={t} say={say} first={first} before={first > addDays(thisWeek, -7)} after={first < last} onGo={setPicked} />
      {trouble ? <Notice tone="danger" icon="circle-x" title={t('me.seen.not', 'That did not go through. The change stays here until it does.')} /> : null}
      {me === null || lostOnes.length === 0 ? null : (
        <ul className="srm-card list srm-lines">
          {lostOnes.map((change) => (
            <ChangeLine key={`${change.shiftId} ${change.memberId}`} t={t} say={say} me={me} change={change} off={asOf !== null} onSeen={seen} />
          ))}
        </ul>
      )}
      {nothingOut ? (
        <End icon="calendar-clock" title={t('me.week.notOut', 'Not out yet.')}>
          {t('me.week.notOutBody', 'It stands here as soon as it is published.')}
        </End>
      ) : (
        <>
          <ul className="srm-card list srm-lines">
            {daysOf(first).map((day) => {
              const mineThen = shown.filter((shift) => shift.day === day);
              const calledOff = off.filter((shift) => shift.day === day);
              const times = awayOn(own.away, day);
              return (
                <li key={day} {...(day === today ? { 'aria-current': 'date' as const } : {})}>
                  {mineThen.map((shift) => (
                    <div key={shift.id}>{line(shift, day)}</div>
                  ))}
                  {calledOff.map((shift) => (
                    <div key={shift.id} className="srm-line">
                      {dayCell(day)}
                      <span className="srm-grow srm-mut">
                        <span className="srm-struck srm-n">{span(shift)}</span> <span className="srm-struck"><bdi>{shift.jobName}</bdi></span>
                        <span style={{ display: 'block' }}>{t('me.week.cancelled', 'Cancelled')}</span>
                      </span>
                    </div>
                  ))}
                  {mineThen.length + calledOff.length > 0 ? null : (
                    <div className="srm-line" style={{ alignItems: 'center' }}>
                      {dayCell(day)}
                      <span className="srm-mut">{times === null ? t('me.week.none', 'no shift') : <>{t('me.away', 'Away')}<span className="srm-n">{times === '' ? '' : ` ${times}`}</span></>}</span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          {several && missing.length > 0 && !weeks.loading ? <Notice icon="calendar-clock" title={t('me.week.placeNotOut', 'Not out yet: {places}', { places: say.list(missing.map((one) => placeName(one.placeId))) })} /> : null}
          {shown.length === 0 || asOf !== null ? null : <Press look="quiet" icon="printer" onClick={() => setPrinting(true)}>{t('me.week.print', 'Print my week')}</Press>}
        </>
      )}
      {printing && me !== null ? <MyPaper t={t} say={say} name={me.name} first={first} shifts={shown} away={own.away} placeName={placeName} asOf={say.moment(zoneIn(me), now, today)} onDone={() => setPrinting(false)} /> : null}
    </Screen>
  );
}

/** Two places may begin their weeks on different days: the one that overlaps by more is the same week. */
const weekOfIs = (weekOf: string, first: string): boolean => weekOf >= addDays(first, -3) && weekOf <= addDays(first, 3);
