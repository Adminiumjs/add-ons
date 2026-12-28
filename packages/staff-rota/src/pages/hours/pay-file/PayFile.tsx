/**
 * THE PAY FILE. Which days, what is in them and what is not, one press, and
 * a file a spreadsheet opens as it is. What was sent before is remembered
 * line by line, so the page and the next file both say what changed since.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { csvOf, inOrder, isReplaced, finished, type FileLine, type MadeFile, type Names } from '../../../export/index.ts';
import { dayAt } from '../../../shared/time.ts';
import { useAccess, useLiveTable, useLocaleTag, useNavigate, type AddOnTranslate, type DataError } from '../../shared/host.ts';
import { colon, comma, joined, stop } from '../../shared/marks.ts';
import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { CLEAR_UP, HOURS } from '../../shared/paths.ts';
import { refusal } from '../../shared/refusal.ts';
import { Look } from '../../week/look.tsx';
import { Banner, useWidth } from '../../week/parts.tsx';
import { useSigned } from '../../week/use-week.ts';
import { clockAt, hm } from '../../week/when.ts';
import { HoursLook } from '../look.tsx';
import { Btn, Change, Num, Nums } from '../parts.tsx';
import { refusalOf } from '../ports.ts';
import { loadPay, makeFile, monthAround, Moved, Unsound, type PayRead, type Range } from '../pay.ts';
import { saysIn, spanIn } from '../say.ts';
import { useFilePorts } from '../use-ports.ts';

const isDay = (value: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(value);
const ROWS = 7;

export function PayFile({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = useFilePorts();
  const access = useAccess();
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const say = saysIn(t, locale);
  const span = spanIn(locale);
  const { signed, error: signedError, again } = useSigned();
  const [said, speak] = useSaid();
  const [measure, width] = useWidth();
  const [today, setToday] = useState(() => dayAt('UTC', Date.now())!);
  const [picked, setPick] = useState<'last' | 'this' | 'other' | null>(null);
  const [other, setOther] = useState(() => monthAround(dayAt('UTC', Date.now())!, -1));
  // Set up this month, and nothing in the one before: then this month is the first there can be a file of.
  const [fresh, setFresh] = useState(false);
  const pick = picked ?? (fresh ? 'this' : 'last');
  const [placeId, setPlace] = useState<string | null>(null);
  const [read, setRead] = useState<{ key: string; data: PayRead } | null>(null);
  const [error, setError] = useState<DataError | null>(null);
  const [turn, setTurn] = useState(0);
  const [making, setMaking] = useState(false);
  const [told, setTold] = useState<{ tone: 'warn' | 'danger'; text: string } | null>(null);
  const [made, setMade] = useState<string | null>(null);
  const [rows, setRows] = useState(ROWS);
  const count = useRef(0);
  const allowed = access.canRead('exports') && access.canCreate('exports');
  const planner = access.canCreate('places');

  const days = pick === 'other' ? other : monthAround(today, pick === 'last' ? -1 : 0);
  const good = isDay(days.from) && isDay(days.to) && days.from <= days.to;
  const range = useMemo<Range>(() => ({ ...days, placeId }), [days.from, days.to, placeId]);
  const key = JSON.stringify(range);
  const load = useCallback(async (): Promise<void> => {
    if (!allowed || !access.ready || !good) return;
    const mine = (count.current += 1);
    try {
      const data = await loadPay(ports, range, Date.now(), planner);
      if (mine !== count.current) return;
      setRead({ key, data });
      setToday(data.today);
      if (picked === null && range.to < data.today && data.began !== null && data.began.slice(0, 7) === data.today.slice(0, 7) && data.pay.lines.length === 0 && data.pay.open.length === 0) setFresh(true);
      setError(null);
    } catch (caught) {
      if (mine === count.current) setError(refusalOf(caught));
    }
  }, [ports, key, allowed, access.ready, good, planner, picked === null]);
  useEffect(() => void load(), [load, turn]);
  // Somebody approves while the page is open, or makes a file.
  for (const table of ['sheets', 'exports']) useLiveTable(table, { enabled: allowed });
  useEffect(() => {
    const back = (): void => {
      if (document.visibilityState === 'visible') setTurn((one) => one + 1);
    };
    document.addEventListener('visibilitychange', back);
    const timer = setInterval(() => document.visibilityState === 'visible' && setTurn((one) => one + 1), 60_000);
    return () => {
      document.removeEventListener('visibilitychange', back);
      clearInterval(timer);
    };
  }, []);

  const change = (act: () => void): void => {
    act();
    setMade(null);
    setTold(null);
    setRows(ROWS);
  };

  const download = async (file: MadeFile): Promise<void> => {
    try {
      const address = await ports.addressOf(file.file);
      if (address === null) return setTold({ tone: 'danger', text: t('pay.noFile', 'This file cannot be fetched.') });
      const link = document.createElement('a');
      link.href = address;
      link.download = `hours-${file.from}-${file.to}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
    } catch (caught) {
      setTold({ tone: 'danger', text: refusal(t, refusalOf(caught)).message });
    }
  };

  const content = ({ people, files, pay, without }: PayRead): ReactNode => {
    const small = width < 640;
    const nameOf = (id: string): string => people.names.get(id)?.name ?? '';
    const placeOf = (id: string): string => people.places.find((one) => one.id === id)?.name ?? '';
    const names: Names = { staffNumber: (id) => people.names.get(id)?.staffNumber ?? '', name: nameOf, place: placeOf, zone: (id) => people.places.find((one) => one.id === id)?.zone ?? 'UTC', clock: clockAt };
    const at = (line: FileLine, moment: number): string => clockAt(names.zone(line.placeId), moment);
    const zone = people.places[0]?.zone ?? 'UTC';
    const dateOf = (file: MadeFile): string => span(dayAt(zone, file.madeAt) ?? '', dayAt(zone, file.madeAt) ?? '');
    // Where a comma stands in numbers, a spreadsheet splits at the semicolon. It goes by the computer, not by the language Adminium is read in.
    const separator = new Intl.NumberFormat(navigator.language === '' ? locale : navigator.language).format(1.5).includes(',') ? ';' : ',';
    const write = (lines: readonly FileLine[]): { name: string; text: string } => ({
      name: `hours-${range.from}-${range.to}.csv`,
      text: csvOf(
        lines,
        {
          number: t('pay.number', 'Payroll number'),
          name: t('hours.head.name', 'Name'),
          place: t('hours.place', 'Place'),
          day: t('hours.head.day', 'Day'),
          start: t('pay.start', 'Start'),
          end: t('pay.end', 'End'),
          pause: t('hours.break', 'Break'),
          hours: t('hours.head.hours', 'Hours'),
          minutes: t('pay.minutes', 'Minutes'),
          change: t('pay.change', 'Since the last file'),
          before: t('pay.before', 'Hours before'),
          kinds: { new: t('pay.new', 'new'), changed: t('pay.changed', 'changed'), removed: t('pay.removed', 'removed') },
        },
        names,
        separator,
      ),
    });
    const make = async (): Promise<void> => {
      if (making) return;
      setMaking(true);
      setTold(null);
      setMade(null);
      try {
        const id = await makeFile(ports, range, read!.data, Date.now(), planner, write);
        await load();
        setMade(id);
        speak(t('pay.made', 'The file is made.'));
      } catch (caught) {
        await load();
        setTold(
          caught instanceof Moved
            ? { tone: 'warn', text: t('pay.moved', 'The hours changed while this page was open. No file was made. Look at the figures and make it once more.') }
            : caught instanceof Unsound
              ? { tone: 'danger', text: t('pay.broken', 'An approved week does not add up to its stays. No file was made.') }
              : { tone: 'danger', text: `${t('pay.failed', 'The file was not made.')} ${refusal(t, refusalOf(caught)).message}` },
        );
      } finally {
        setMaking(false);
      }
    };

    const lines = inOrder(pay.lines, names);
    const nobody = pay.lines.length === 0;
    const numberless = [...new Set(pay.lines.filter((line) => names.staffNumber(line.personId) === '').map((line) => line.personId))];
    const twoNumbers = [...new Set(pay.lines.map((line) => line.personId))].filter((id) => (people.names.get(id)?.numbers.length ?? 0) > 1);
    const changedDays = new Map<string, FileLine[]>();
    for (const line of pay.changes) changedDays.set(`${line.personId} ${line.day}`, [...(changedDays.get(`${line.personId} ${line.day}`) ?? []), line]);
    const list = finished(files);
    const justMade = made === null ? undefined : list.find((one) => one.id === made);
    const chip = (which: typeof pick, label: string): ReactNode => (
      <button type="button" role="radio" aria-checked={pick === which} className={`srw-btn${pick === which ? ' on' : ''}`} onClick={() => change(() => (which === 'other' ? setOther(days) : undefined, setPick(which)))}>
        {label}
      </button>
    );
    const monthName = (by: number): string => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${monthAround(today, by).from}T00:00:00Z`));
    const madeBy = (file: MadeFile): string => (file.by === signed?.userId ? t('hours.who.you', 'You') : (people.accounts.get(file.by ?? '') ?? (planner ? t('pay.office', 'The office') : '')));
    const openWords = pay.open.map((one) => span(one.from, one.to));

    return (
      <div className={`srh${width < 620 ? ' small' : ''}`} ref={measure} style={{ maxWidth: 1040 }}>
        <Look />
        <HoursLook />
        {justMade === undefined ? null : (
          <Banner tone="pos" icon="check" title={t('pay.made', 'The file is made.')} action={<Btn icon="download" onClick={() => void download(justMade)}>{t('pay.download', 'Download')}</Btn>}>
            {t('pay.check', 'Please check the first one with your payroll office.')}
          </Banner>
        )}
        {told === null ? null : (
          <Banner tone={told.tone} icon="triangle-alert" alert>
            {told.text}
          </Banner>
        )}
        <section className="srh-card pad">
          <div style={{ display: 'grid', gap: 16 }}>
            <div className="srh-row" role="radiogroup" aria-label={t('hours.person.days', 'Which days')}>
              {chip('last', monthName(-1))}
              {chip('this', monthName(0))}
              {chip('other', t('pay.other', 'Other days'))}
            </div>
            <div className="srh-form">
              <label className="srw-field" style={{ width: 160 }}>
                {t('pay.from', 'From')}
                <input type="date" className="srw-in" value={days.from} max={days.to} onChange={(event) => change(() => (setPick('other'), setOther({ ...days, from: event.target.value })))} />
              </label>
              <label className="srw-field" style={{ width: 160 }}>
                {t('pay.to', 'To')}
                <input type="date" className="srw-in" value={days.to} min={days.from} onChange={(event) => change(() => (setPick('other'), setOther({ ...days, to: event.target.value })))} />
              </label>
              <label className="srw-field" style={{ minWidth: 170 }}>
                {t('hours.place', 'Place')}
                <select className="srw-in" value={placeId ?? ''} onChange={(event) => change(() => setPlace(event.target.value === '' ? null : event.target.value))}>
                  <option value="">{t('hours.places.all', 'All places')}</option>
                  {people.places.map((place) => (
                    <option key={place.id} value={place.id}>
                      {place.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div data-part="says" style={{ borderTop: '1px solid var(--border-strong)', paddingTop: 14, display: 'grid', gap: 10 }}>
              {!good ? (
                <p className="srw-bad">{t('pay.days', 'The last day is before the first one.')}</p>
              ) : nobody ? (
                <>
                  <p style={{ fontSize: 15 }}>
                    <b>{t('pay.nothing', 'Nothing is approved in these days.')}</b> {openWords.length === 0 ? null : t('pay.stillOpen', '{days}: still open.', { days: say.list(openWords) })}
                  </p>
                  {planner ? (
                    <div>
                      <Btn icon="clock" onClick={() => void navigate({ to: HOURS, ...(pay.open[0] === undefined ? {} : { search: { week: pay.open[0].from } }) })}>
                        {t('hours.toHours', 'Hours of the week')}
                      </Btn>
                    </div>
                  ) : null}
                </>
              ) : (
                <p style={{ fontSize: 15 }}>
                  <b><Nums>{t('pay.sum', '{people, plural, one {# person} other {# people}}, {hours}.', { people: pay.people, hours: hm(pay.minutes) })}</Nums></b>{' '}
                  {pay.open.length > 0
                    ? t('pay.leftOut', 'Left out: {days}, not approved yet ({people, plural, one {# person} other {# people}}).', { days: say.list(openWords), people: pay.openPeople })
                    : null}
                </p>
              )}
              {pay.bare.length === 0 ? null : (
                <p className="srh-mut">
                  {t('pay.bare', 'Days without approved hours: {places}. Ask there whether a week is still open.', { places: say.list(pay.bare.map((one) => t('pay.bareAt', '{place} {days}', { place: placeOf(one.placeId), days: say.list(one.days.map((days) => span(days.from, days.to))) }))) })}
                  {planner ? null : <> {t('pay.bareOther', 'On other days, too, somebody’s week may still be open.')}</>}
                </p>
              )}
              {without.length === 0 ? null : (
                <Banner tone="warn" icon="user-x" title={t('pay.without', 'Planned, and no hours:')} action={<Btn icon="list-checks" onClick={() => void navigate({ to: CLEAR_UP })}>{t('hours.clear.act', 'Clear up')}</Btn>}>
                  {without.map((one) => (
                    <div key={one.personId} data-part="without">
                      <bdi>{nameOf(one.personId)}</bdi>{colon(t)}{say.list(one.days.map((day) => say.day(day)))}
                    </div>
                  ))}
                </Banner>
              )}
              {planner || nobody ? null : <p className="srh-mut">{t('pay.askPlanner', 'Whether somebody’s week is still open, and whether somebody was planned and has no hours, is shown to planners here.')}</p>}
              {pay.waiting.length === 0 ? null : (
                <Banner tone="warn" icon="history" title={t('pay.waiting', 'Changed after it was approved, and not approved again:')}>
                  {pay.waiting.map((one) => (
                    <div key={`${one.memberId} ${one.from}`}>
                      <bdi>{nameOf(one.personId)}</bdi>{comma(t)}{span(one.from, one.to)}{colon(t)}{one.sent === null ? <><Num>{hm(one.now)}</Num>{stop(t)} {t('pay.waitingOut', 'Left out of the file.')}</> : <><Change t={t} from={hm(one.sent)} to={hm(one.now)} />{stop(t)} {t('pay.waitingKept', 'The file keeps what was sent.')}</>}
                    </div>
                  ))}
                </Banner>
              )}
              {changedDays.size === 0 ? null : (
                <Banner tone="warn" icon="history" title={pay.against === null ? t('pay.since', '{count, plural, one {# day has changed since the last files.} other {# days have changed since the last files.}}', { count: changedDays.size }) : t('pay.sinceOne', '{count, plural, one {# day has changed since the file of {date}.} other {# days have changed since the file of {date}.}}', { count: changedDays.size, date: dateOf(pay.against) })}>
                  {[...changedDays.values()].slice(0, 12).map((day) => (
                    <div key={`${day[0]!.personId} ${day[0]!.day}`}>
                      <bdi>{nameOf(day[0]!.personId)}</bdi>{comma(t)}{say.day(day[0]!.day)}{colon(t)}<Change t={t} from={hm(day.reduce((all, line) => all + (line.before ?? 0), 0))} to={hm(day.reduce((all, line) => all + line.minutes, 0))} />
                    </div>
                  ))}
                  {changedDays.size > 12 ? <div>{t('pay.sinceMore', 'and {count} more, each marked in the file', { count: changedDays.size - 12 })}</div> : null}
                </Banner>
              )}
              {numberless.length === 0 ? null : (
                <Banner tone="warn" icon="user-x" title={t('pay.noNumber', 'No payroll number:')}>
                  {t('pay.noNumberBody', '{names} (in the file with the name alone)', { names: say.list(numberless.map(nameOf)) })}
                </Banner>
              )}
              {twoNumbers.length === 0 ? null : (
                <Banner tone="warn" icon="users" title={t('pay.twoNumbers', 'More than one payroll number:')}>
                  {say.list(twoNumbers.map((id) => t('pay.twoNumbersOne', '{name} stands under {number}', { name: nameOf(id), number: names.staffNumber(id) })))}
                </Banner>
              )}
              {pay.broken ? (
                <Banner tone="danger" icon="triangle-alert">
                  {t('pay.broken', 'An approved week does not add up to its stays. No file was made.')}
                </Banner>
              ) : null}
              {justMade !== undefined || nobody ? null : pay.replaces !== null ? (
                <p className="srh-mut">{t('pay.replaces', '{days} is in the file of {date} already. The new one replaces it.', { days: span(pay.replaces.from, pay.replaces.to), date: dateOf(pay.replaces) })}</p>
              ) : pay.overlaps !== null ? (
                <p className="srh-mut">{t('pay.overlaps', 'Some of these days are in the file of {date} already ({days}). That file stays.', { days: span(pay.overlaps.from, pay.overlaps.to), date: dateOf(pay.overlaps) })}</p>
              ) : null}
            </div>
            <div>
              <Btn main tall icon="file-spreadsheet" disabled={nobody || !good || pay.broken || making} onClick={() => void make()}>
                {making ? t('pay.making', 'Making the file …') : t('pay.make', 'Make the file')}
              </Btn>
            </div>
          </div>
        </section>
        {list.length === 0 ? null : (
          <section className="srh-card">
            <h2 className="srh-h2" style={{ padding: '14px 18px' }}>
              {t('pay.files', 'Files made')}
            </h2>
            <div className="srh-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('pay.head.days', 'Days')}</th>
                    <th scope="col" className="srh-end">{t('pay.head.people', 'People')}</th>
                    <th scope="col" className="srh-end">{t('hours.head.hours', 'Hours')}</th>
                    {small ? null : <th scope="col">{t('pay.head.by', 'Made by')}</th>}
                    <th scope="col">
                      <span className="sr-only">{t('pay.download', 'Download')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((file) => {
                    const newer = isReplaced(file, files);
                    const older = files.find((one) => one.file !== '' && isReplaced(one, files)?.id === file.id);
                    const by = joined(t, madeBy(file), say.moment(zone, file.madeAt, dayAt(zone, file.madeAt) ?? ''));
                    return (
                      <tr key={file.id} data-part="file" data-id={file.id}>
                        <th scope="row">
                          <b>{span(file.from, file.to)}</b>
                          {file.placeId === null ? null : <>{comma(t)}<bdi>{placeOf(file.placeId)}</bdi></>}
                          {newer !== null ? <div className="srh-mut">{t('pay.replaced', 'replaced')}</div> : older === undefined ? null : <div className="srh-mut">{t('pay.replacesOne', 'replaces the one of {date}', { date: dateOf(older) })}</div>}
                          {small ? <div className="srh-mut">{by}</div> : null}
                        </th>
                        <td className="srh-end">{file.people}</td>
                        <td className="srh-end">
                          <b>
                            <Num>{hm(file.minutes)}</Num>
                          </b>
                        </td>
                        {small ? null : <td>{by}</td>}
                        <td className="srh-end">
                          <Btn icon="download" label={t('pay.downloadOne', 'Download {days}', { days: span(file.from, file.to) })} onClick={() => void download(file)}>
                            {small ? null : t('pay.download', 'Download')}
                          </Btn>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {nobody ? null : (
          <section className="srh-card" data-part="view">
            <div className="srh-row" style={{ padding: '14px 18px' }}>
              <h2 className="srh-h2">{t('pay.view', 'What stands in the file')}</h2>
              <span className="srh-mut srh-grow">{t('pay.each', 'One line for each stay')}</span>
              <span className="srh-mut">{t('hours.shown', '{from}–{to} of {all}', { from: 1, to: Math.min(rows, lines.length), all: lines.length })}</span>
            </div>
            <div className="srh-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('pay.number', 'Payroll number')}</th>
                    <th scope="col">{t('hours.head.name', 'Name')}</th>
                    <th scope="col">{t('hours.head.day', 'Day')}</th>
                    <th scope="col" className="srh-end">{t('pay.start', 'Start')}</th>
                    <th scope="col" className="srh-end">{t('pay.end', 'End')}</th>
                    <th scope="col" className="srh-end">{t('hours.break', 'Break')}</th>
                    <th scope="col" className="srh-end">{t('hours.head.hours', 'Hours')}</th>
                    {pay.changes.length === 0 ? null : <th scope="col">{t('pay.change', 'Since the last file')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {lines.slice(0, rows).map((line) => (
                    <tr key={line.stayId} data-part="line">
                      <td>{names.staffNumber(line.personId)}</td>
                      <td><bdi>{nameOf(line.personId)}</bdi></td>
                      <td className="srh-nw">{say.day(line.day)}</td>
                      <td className="srh-end"><Num>{at(line, line.inAt)}</Num></td>
                      <td className="srh-end"><Num>{at(line, line.outAt)}</Num></td>
                      <td className="srh-end"><Num>{hm(line.pause)}</Num></td>
                      <td className="srh-end"><Num>{hm(line.minutes)}</Num></td>
                      {pay.changes.length === 0 ? null : <td>{line.change === '' ? '' : line.change === 'new' ? t('pay.new', 'new') : line.change === 'changed' ? <>{t('pay.changed', 'changed')}{comma(t)}{t('pay.was', 'was {hours}', { hours: hm(line.before ?? 0) })}</> : <>{t('pay.removed', 'removed')}{comma(t)}{t('pay.was', 'was {hours}', { hours: hm(line.before ?? 0) })}</>}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows >= lines.length ? null : (
              <div className="srh-row" style={{ padding: '12px 18px', borderTop: '1px solid var(--border-strong)', justifyContent: 'flex-end' }}>
                <Btn icon="chevron-down" onClick={() => setRows((now) => now + 100)}>
                  {t('hours.more', 'Show more')}
                </Btn>
              </div>
            )}
          </section>
        )}
        <p className="srh-mut">{t('pay.foot', 'The file holds start, end, break and hours, no pay. Please check the first one with your payroll office.')}</p>
      </div>
    );
  };

  // The figures of the days chosen before stay until the new ones are there; the button waits for them.
  const shown = read !== null && (read.key === key || !good) ? read.data : null;
  const failed = signedError ?? error;
  return (
    <PageFrame t={t} title={t('pay.title', 'Pay file')} width="wide" loading={!access.ready || (allowed && shown === null)} refused={access.ready && !allowed} error={shown === null ? failed : null} onRetry={() => (again(), setError(null), setTurn((one) => one + 1))} status={said} testId="staff-rota-pay-file">
      {shown === null ? null : content(shown)}
    </PageFrame>
  );
}
