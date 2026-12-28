/**
 * ONE PERSON'S WEEK, or their month: planned beside worked, day by day, the
 * taps as a bar, and under a day everything that became of it. A correction
 * is written here with its reason; what stood before stays, struck through.
 */
import { useCallback, useState, type ReactNode } from 'react';

import { addDays, dayAt, monthEnd, monthStart, weekOf } from '../../../shared/time.ts';
import { EmptyState, useLocaleTag, useNavigate, useSearch, type AddOnTranslate } from '../../shared/host.ts';
import { colon, comma, joined, listed, stop } from '../../shared/marks.ts';
import { NoPlace } from '../../shared/NoPlace.tsx';
import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { CLEAR_UP, HOURS, under } from '../../shared/paths.ts';
import { refusal } from '../../shared/refusal.ts';
import { useWhere } from '../../shared/where.ts';
import { Look } from '../../week/look.tsx';
import { Banner, Icon, useWidth } from '../../week/parts.tsx';
import { clockAt, hm } from '../../week/when.ts';
import { correct, Meanwhile, type Answer } from '../acts.ts';
import { NotWork } from '../clear-up/Question.tsx';
import { isOwn, loadHours, memberOf, sheetIn, todayAt, type HoursData, type Member, type SetUp } from '../data.ts';
import { absentKey, knownFor, rightKey } from '../doubt.ts';
import { CorrectForm } from '../Forms.tsx';
import { HoursLook } from '../look.tsx';
import { Btn, FaceOf, Num, Nums, Timeline } from '../parts.tsx';
import { refusalOf } from '../ports.ts';
import { actWord, fieldWord, first, ruleText, ruleWhen, saysIn, spanIn, whoApproves, whoIs } from '../say.ts';
import { useHours } from '../use-hours.ts';
import { usePorts } from '../use-ports.ts';
import { breaksOf, fieldsBetween, plannedFor, sum } from '../work.ts';
import { PersonPaper } from './PersonPaper.tsx';
import { rowsOf, warningsFor, type DayRow, type HistoryLine } from './person.ts';

interface Read {
  member: Member;
  from: string;
  to: string;
  data: HoursData;
  fullName: string;
}

export function PersonWeek({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = usePorts();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const [, what = '', on = ''] = useWhere();
  const locale = useLocaleTag();
  const say = saysIn(t, locale);
  const span = spanIn(locale);
  const [said, speak] = useSaid();
  const [measure, width] = useWidth();
  const whole = search['days'] === 'month';
  const [open, setOpen] = useState<{ key: string; how: 'times' | 'not-work' } | null>(null);
  const [saving, setSaving] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const load = useCallback(
    async (setUp: SetUp): Promise<Read | 'gone'> => {
      let member = what.startsWith('m') ? memberOf(setUp, what.slice(1)) : undefined;
      let day = on;
      if (!what.startsWith('m') && what !== '') {
        const row = await ports.get('sheets', what);
        const sheet = row === null ? null : sheetIn(row);
        member = memberOf(setUp, sheet?.memberId ?? null);
        day = sheet?.from ?? '';
      }
      if (member === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return 'gone';
      const place = setUp.places.find((one) => one.id === member.placeId)!;
      const from = whole ? monthStart(day) : weekOf(day, place.starts);
      const to = whole ? monthEnd(day) : addDays(from, 6);
      const same = setUp.members.filter((one) => one.personId === member.personId);
      const [data, names] = await Promise.all([loadHours(ports, setUp, same, from, to), ports.list('person_private', [{ column: 'person_id', op: 'eq', value: Number(member.personId) }]).catch(() => [])]);
      return { member, from, to, data, fullName: String(names[0]?.['full_name'] ?? '') };
    },
    [ports, what, on, whole],
  );
  const { setUp, data: read, now, error, reload, retry, hold } = useHours(ports, load, `${what} ${on} ${String(whole)}`);

  const save = async (setUp: SetUp, answer: Answer): Promise<void> => {
    if (saving) return;
    setSaving(true);
    setRefused(null);
    hold(true);
    try {
      await correct(ports, answer);
      setOpen(null);
      await reload();
      speak(t('hours.saved', '{name}: saved.', { name: memberOf(setUp, answer.memberId)?.name ?? '' }));
    } catch (caught) {
      setRefused(
        caught instanceof Meanwhile
          ? caught.by?.state === 'asked'
            ? t('hours.meanwhile.asked', '{who} has written what happened. Look at it first.', { who: memberOf(setUp, answer.memberId)?.name ?? '' })
            : t('hours.meanwhile.changed', 'These hours have changed. Look at them once more.')
          : refusalOf(caught).code === 'POSTING_REFUSED'
            ? t('hours.form.cannot', 'These times cannot be. Nothing was saved.')
            : refusal(t, refusalOf(caught)).message,
      );
      await reload();
    } finally {
      hold(false);
      setSaving(false);
    }
  };

  const content = (setUp: SetUp, { member, from, to, data, fullName }: Read): ReactNode => {
    const rows = rowsOf(setUp, member.personId, from, to, data);
    const members = setUp.members.filter((one) => one.personId === member.personId);
    const warnings = warningsFor(setUp, member.personId, from, to, data);
    const worked = sum(rows, (row) => (row.stay?.state === 'done' ? row.stay.minutes : 0));
    const planned = sum(members, (one) => plannedFor(data.shifts, one.id, from, to));
    const places = setUp.places.filter((place) => members.some((one) => one.placeId === place.id) && (place.id === member.placeId || rows.some((row) => row.place.id === place.id && (row.stay !== null || row.shift !== null))));
    const several = places.length > 1;
    const own = isOwn(setUp, member.id);
    const small = width < 700;
    const wide = width >= 1020;
    const agreed = members.filter((one) => places.some((place) => place.id === one.placeId) && one.agreed !== null).reduce<number | null>((all, one) => (all ?? 0) + one.agreed!, null);
    const go = (day: string, month: boolean): void => {
      setOpen(null);
      setRefused(null);
      void navigate({ to: under(HOURS, 'person', `m${member.id}`, day), search: month ? { days: 'month' } : {}, replace: true });
    };
    const step = (by: 1 | -1): void => go(whole ? (by === 1 ? addDays(to, 1) : monthStart(addDays(from, -1))) : addDays(from, by * 7), whole);

    const view = (row: DayRow): ReactNode => {
      const { stay, shift, place } = row;
      const at = (moment: number | null): string => (moment === null ? '–' : clockAt(place.zone, moment));
      const isOpen = open?.key === row.key;
      const past = row.day <= todayAt(place, now);
      const said = warnings.filter((one) => (stay === null ? false : one.warning.shiftIds.at(-1) === stay.id));
      const words = stay === null ? t('hours.person.add', 'Add hours …') : t('hours.person.correct', 'Correct …');
      const act = own || !past || (stay === null && shift === null && !row.first) ? null : (
        wide && stay !== null ? (
          <Btn expanded={isOpen} onClick={() => (setRefused(null), setOpen(isOpen ? null : { key: row.key, how: 'times' }))} label={`${words} ${say.day(row.day)}`}>
            {words}
          </Btn>
        ) : (
          <button type="button" className="srw-icon" aria-expanded={isOpen} aria-label={`${words} ${say.day(row.day)}`} title={words} onClick={() => (setRefused(null), setOpen(isOpen ? null : { key: row.key, how: 'times' }))}>
            <Icon name={stay === null ? 'plus' : 'pencil'} />
          </button>
        )
      );
      const timesText = (version: HistoryLine['version'], fields: readonly string[]): ReactNode =>
        version.state === 'void' ? (
          t('hours.person.noWork', 'No work')
        ) : (
          (fields.length === 0 ? ['in', 'out'] : fields).map((field, index) => (
            <span key={field}>
              {index === 0 ? '' : comma(t)}
              {fieldWord(t, field as 'in')} {field === 'work' ? null : <Num>{field === 'in' ? at(version.inAt) : field === 'out' ? at(version.outAt) : hm(version.pause)}</Num>}
            </span>
          ))
        );
      const week = weekOf(row.day, place.starts);
      const answered = stay === null ? (shift === null ? null : knownFor(data, place.id, week, absentKey(shift.id))) : knownFor(data, place.id, week, rightKey(stay));
      const arrived = (zone: string, moment: number | null, day: string): string => (moment === null ? '–' : dayAt(zone, moment) === day ? clockAt(zone, moment) : say.moment(zone, moment, dayAt(zone, moment) ?? day));
      const notes: ReactNode[] = [
        ...row.newCode.map((tap) => (
          <p key={`code ${tap.id}`} className="srh-mut">
            <Icon name="key-round" size={15} />
            <span>{t('hours.person.code', '{what} {time}: first tap after a new start code', { what: actWord(t, tap.kind), time: at(tap.at) })}</span>
          </p>
        )),
        ...(row.overnight ? [<p key="night" className="srh-mut">{stay!.beganOn === row.day ? t('hours.person.night', 'Counts for {day}, the day it began.', { day: say.long(row.day) }) : t('hours.person.nightShift', 'Counts for {day}, the day the shift began.', { day: say.long(row.day) })}</p>] : []),
        ...(row.moved === 0 || stay === null
          ? []
          : [
              <p key="clock" className="srh-mut">
                <Icon name="clock" size={15} />
                <span>
                  {row.moved < 0
                    ? t('hours.person.back', 'Clocks went back one hour this night. {from} to {to} were {hours}.', { from: at(stay.inAt), to: at(stay.outAt), hours: hm(stay.minutes + stay.pause) })
                    : t('hours.person.forward', 'Clocks went forward one hour this night. {from} to {to} were {hours}.', { from: at(stay.inAt), to: at(stay.outAt), hours: hm(stay.minutes + stay.pause) })}
                </span>
              </p>,
            ]),
        ...(row.late.length === 0
          ? []
          : [
              // A day without a signal is one line, however many presses it had.
              <p key="late" className="srh-mut">
                <Icon name="wifi-off" size={15} />
                <span>{t('hours.person.sentLater', '{taps}: sent later, arrived {time}. The times are when the button was pressed.', { taps: listed(t, row.late.map((tap) => `${actWord(t, tap.kind)} ${at(tap.at)}`)), time: arrived(place.zone, row.late.at(-1)!.receivedAt, row.day) })}</span>
              </p>,
            ]),
        ...(answered === null
          ? []
          : [
              <p key="answered" className="srh-mut">
                <Icon name="check" size={15} />
                <span>{stay === null ? (answered.by === setUp.reader.userId ? t('hours.person.absentYou', 'You said: was not here.') : t('hours.person.absent', '{who} said: was not here.', { who: whoIs(t, setUp, answered.by) })) : answered.by === setUp.reader.userId ? t('hours.person.rightYou', 'You said: these hours are right.') : t('hours.person.right', '{who} said: these hours are right.', { who: whoIs(t, setUp, answered.by) })}</span>
              </p>,
            ]),
        ...(stay === null && shift !== null && shift.endsAt <= now && answered === null && row.waiting.length === 0 ? [<p key="nobody" className="srh-mut">{t('hours.state.nothing', 'Nobody clocked')}{stop(t)}</p>] : []),
        ...(stay?.state === 'asks' || row.waiting.length > 0 || stay?.tapSince === true || (stay?.state === 'done' && !stay.corrected && (stay.noBreakSeen || stay.unsure))
          ? [
              <p key="asks">
                <Icon name="circle-help" size={15} />
                <span>
                  {row.waiting.length > 0 ? t('hours.person.asked', 'Asked for: {reason}.', { reason: row.waiting[0]!.reason.replace(/[.\s]+$/, '') }) : t('hours.person.asks', 'Not cleared up yet.')}{' '}
                  {own ? whoApproves(t, setUp, member) : (
                    <button type="button" className="srw-link" style={{ padding: 0 }} onClick={() => void navigate({ to: CLEAR_UP })}>
                      {t('hours.clear.act', 'Clear up')}
                    </button>
                  )}
                </span>
              </p>,
            ]
          : []),
        ...said.map(({ warning, weekOf, placeId }) => {
          const by = data.passed.filter((one) => one.placeId === placeId && one.weekOf === weekOf).flatMap((one) => one.known).find((one) => one.key === `worked|${warning.key}`);
          return (
            <p key={warning.key}>
              <span className="srh-warn">
                <Icon name="triangle-alert" size={15} />
              </span>
              <span>
                {ruleWhen(t, say, warning, weekOf)}{colon(t)}<Nums>{ruleText(t, warning)}</Nums> {by === undefined ? null : <span className="srh-mut">{by.by === setUp.reader.userId ? t('hours.person.youKnow', 'You have seen this.') : t('hours.person.knows', 'Seen by {who}.', { who: whoIs(t, setUp, by.by) })}</span>}
              </span>
            </p>
          );
        }),
        ...row.refused.map((one) => (
          <p key={`refused ${one.id}`} className="srh-mut">
            <Icon name="x" size={15} />
            <span>{t('hours.person.refused', 'Asked for: {reason}. {who} said no: {why}.', { reason: one.reason.replace(/[.\s]+$/, ''), who: whoIs(t, setUp, one.decidedBy), why: one.refusedWhy.replace(/[.\s]+$/, '') })}</span>
          </p>
        )),
        ...(row.history.length === 0
          ? []
          : [
              <div key="history" className="srh-old" data-part="history">
                {row.history.map((line, index) => {
                  const next = row.history[index + 1];
                  const fields = line.before !== null ? fieldsBetween(line.before, line.version) : next !== undefined ? fieldsBetween(line.version, next.version) : [];
                  const text = (
                    <>
                      {timesText(line.version, fields)}
                      {comma(t)}
                      {line.correction === null ? t('hours.paper.tapped', 'tapped') : <><bdi>{whoIs(t, setUp, line.correction.decidedBy)}</bdi>{comma(t)}{say.moment(place.zone, line.version.madeAt, dayAt(place.zone, line.version.madeAt) ?? row.day)}{colon(t)}<bdi>{line.correction.reason}</bdi></>}
                    </>
                  );
                  return (
                    <p key={line.version.id}>
                      {line.counts ? text : <s>{text}</s>} · {line.counts ? <b><Num>{hm(line.version.minutes)}</Num></b> : <Num>{hm(line.version.minutes)}</Num>}
                    </p>
                  );
                })}
              </div>,
            ]),
      ];
      return (
        <li key={row.key} className="srh-day" data-part="day" data-day={row.day}>
          <div className="srh-days">
            <b>{row.first ? say.day(row.day) : <span className="sr-only">{say.day(row.day)}</span>}</b>
            <span>
              {shift === null ? (
                <span className="srh-mut">{t('hours.person.noShift', 'no shift')}</span>
              ) : (
                <>
                  <Num>
                    {at(shift.startsAt)}–{at(shift.endsAt)}
                  </Num>
                  {shift.jobName === null ? null : (
                    <span className="srh-mut" style={{ display: 'block', fontSize: 12.5 }}>
                      {joined(t, shift.jobName, several ? place.name : '')}
                    </span>
                  )}
                </>
              )}
              {several && stay !== null && (shift === null || shift.jobName === null) ? <span className="srh-mut" style={{ display: 'block', fontSize: 12.5 }}><bdi>{place.name}</bdi></span> : null}
            </span>
            <div className="taps">{stay === null || stay.state === 'void' ? null : <Timeline t={t} zone={place.zone} inAt={stay.inAt} outAt={stay.outAt} breaks={breaksOf(stay, data.taps) ?? []} shift={shift} quiet {...(stay.outAt === null ? { until: Math.min(now, stay.askAt ?? now) } : {})} />}</div>
            <span className="srh-end">
              {small && stay !== null ? <span className="srh-mut">{t('hours.break', 'Break')} </span> : null}
              {stay === null || stay.state === 'void' ? '' : stay.pause === 0 ? '–' : <Num>{hm(stay.pause)}</Num>}
            </span>
            <b className="srh-end">{stay === null ? '' : stay.state === 'done' ? <Num>{hm(stay.minutes)}</Num> : stay.state === 'void' ? <Num>0:00</Num> : '–'}</b>
            <span className="srh-end">{act}</span>
          </div>
          {notes.length === 0 ? null : <div className="srh-notes">{notes}</div>}
          {isOpen ? (
            <div className="srh-notes">
              {refused === null ? null : (
                <Banner tone="danger" icon="triangle-alert" title={t('hours.notSaved', 'Not saved.')} alert>
                  {refused}
                </Banner>
              )}
              {stay !== null && stay.sheetState !== 'open' ? <p className="srh-mut">{t('hours.person.approved', 'This week is approved. Payroll sees the difference, and it is approved once more.')}</p> : null}
              {open.how === 'not-work' && stay !== null ? (
                <NotWork t={t} busy={saving} who={first(row.member.name)} onSave={(reason) => void save(setUp, { memberId: row.member.id, stay, what: 'not-work', day: stay.day, reason })} />
              ) : (
                <CorrectForm key={`${row.key} ${String(stay?.version ?? 0)}`} t={t} locale={locale} setUp={setUp} member={row.member} stay={stay} day={row.day} shifts={data.shifts} now={now} show={['in', 'out', 'break']} busy={saving} onSave={(answer) => void save(setUp, answer)} />
              )}
              {stay === null || stay.state === 'void' || open.how === 'not-work' ? null : (
                <div>
                  <button type="button" className="srw-link" style={{ padding: '4px 0' }} onClick={() => setOpen({ key: row.key, how: 'not-work' })}>
                    {t('hours.notWork', 'This was no work …')}
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </li>
      );
    };

    return (
      <div className={`srh${width < 620 ? ' small' : small ? ' small' : wide ? '' : ' mid'}`} ref={measure}>
        <Look />
        <HoursLook />
        <div className="srh-head">
          <button type="button" className="srw-icon" aria-label={t('hours.person.toHours', 'Back to the hours')} onClick={() => void navigate({ to: HOURS, search: { week: weekOf(from, places[0]?.starts), place: member.placeId } })}>
            <Icon name="arrow-left" size={18} />
          </button>
          <FaceOf setUp={setUp} member={member} />
          <h2><bdi>{member.name}</bdi></h2>
          <span className="srh-row" style={{ gap: 2, flexWrap: 'nowrap' }}>
            <button type="button" className="srw-icon" aria-label={whole ? t('hours.person.monthBefore', 'Month before') : t('hours.before', 'Week before')} onClick={() => step(-1)}>
              <Icon name="chevron-left" size={18} />
            </button>
            <span style={{ fontSize: 15 }}>{span(from, to)}</span>
            <button type="button" className="srw-icon" aria-label={whole ? t('hours.person.monthAfter', 'Month after') : t('hours.after', 'Week after')} onClick={() => step(1)}>
              <Icon name="chevron-right" size={18} />
            </button>
          </span>
          <span className="srw-place">
            <Icon name="store" /> {say.list(places.map((one) => one.name))}
          </span>
          <span className="srh-grow" />
          <div role="group" aria-label={t('hours.person.days', 'Which days')} className="srh-row" style={{ flexWrap: 'nowrap' }}>
            <Btn on={!whole} onClick={() => go(from, false)}>
              {t('hours.person.week', 'Week')}
            </Btn>
            <Btn on={whole} onClick={() => go(from, true)}>
              {t('hours.person.month', 'Month')}
            </Btn>
          </div>
          <Btn icon="printer" onClick={() => setPrinting(true)}>
            {t('hours.print', 'Print')}
          </Btn>
        </div>
        {own ? (
          <Banner icon="hourglass">
            {t('hours.person.own', 'These are your own hours. What is wrong with them you say under “My shifts”.')} {whoApproves(t, setUp, member)}
            {stop(t)}
          </Banner>
        ) : null}
        <section className="srh-card">
          {small ? null : (
            <div className="srh-days srh-dayhead">
              <span>{t('hours.head.day', 'Day')}</span>
              <span>{t('hours.sum.planned', 'Planned')}</span>
              <span>
                {t('hours.head.taps', 'Taps')}
                <span className="mark" />
                <span style={{ fontWeight: 500 }}>{t('hours.head.plannedEnd', 'planned end')}</span>
              </span>
              <span className="srh-end">{t('hours.break', 'Break')}</span>
              <span className="srh-end">{t('hours.head.hours', 'Hours')}</span>
              <span />
            </div>
          )}
          <ul className="srh-list" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {rows.map(view)}
          </ul>
          <footer className="srh-foot">
            <b className="srh-grow">{t('hours.together', 'Together')}</b>
            <span>{t('hours.paper.planned', 'planned {hours}', { hours: hm(planned) })}</span>
            <b>{t('hours.paper.worked', 'worked {hours}', { hours: hm(worked) })}</b>
          </footer>
        </section>
        {printing ? (
          <PersonPaper
            t={t}
            say={say}
            setUp={setUp}
            rows={rows}
            name={fullName === '' ? member.name : fullName}
            staffNumber={members.find((one) => one.staffNumber !== '')?.staffNumber ?? ''}
            places={listed(t, places.map((one) => one.name))}
            span={span(from, to, true)}
            agreed={agreed}
            planned={planned}
            worked={worked}
            by={setUp.members.find((one) => one.userId === setUp.reader.userId)?.name ?? t('hours.paper.somebody', 'the office')}
            now={now}
            onDone={() => setPrinting(false)}
          />
        ) : null}
      </div>
    );
  };

  return (
    <PageFrame t={t} title={t('hours.week.title', 'Hours of the week')} width="wide" loading={setUp === null || (setUp.places.length > 0 && read === null)} refused={setUp !== null && setUp.places.length === 0 && !setUp.reader.planner} error={read === null ? error : null} onRetry={retry} status={said} testId="staff-rota-person-week">
      {setUp !== null && setUp.places.length === 0 ? <NoPlace t={t} /> : setUp === null || read === null ? null : read === 'gone' ? <EmptyState title={t('hours.person.gone', 'These hours are not there, or not yours to look at.')} actions={<Btn onClick={() => void navigate({ to: HOURS })}>{t('hours.toHours', 'Hours of the week')}</Btn>} /> : content(setUp, read)}
    </PageFrame>
  );
}
