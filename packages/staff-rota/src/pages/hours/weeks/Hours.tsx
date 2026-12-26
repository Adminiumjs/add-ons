/**
 * THE HOURS OF A WEEK: worked beside planned, person by person. A week over
 * the end of a month is two pieces, because pay goes by the month. All that
 * nobody has a question about is approved with one press; nobody approves
 * their own; hours that change afterwards say so, with what they were.
 */
import { Fragment, useCallback, useState, type ReactNode } from 'react';

import { addDays, dayAt, weekOf } from '../../../shared/time.ts';
import { Link, useLocaleTag, useNavigate, useSearch, type AddOnTranslate } from '../../shared/host.ts';
import { colon, comma } from '../../shared/marks.ts';
import { NoPlace } from '../../shared/NoPlace.tsx';
import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { CLEAR_UP, HOURS, under } from '../../shared/paths.ts';
import { refusal } from '../../shared/refusal.ts';
import { Look } from '../../week/look.tsx';
import { Banner, Icon, useWidth } from '../../week/parts.tsx';
import { clockAt, hm } from '../../week/when.ts';
import { approve, know } from '../acts.ts';
import { EVERY, pickPlaces, PlacePicker } from '../clear-up/ClearUp.tsx';
import { lastWeek, loadHours, NOTHING, placeOf, sheetIn, type HoursData, type SetUp } from '../data.ts';
import { HoursLook } from '../look.tsx';
import { Btn, Change, FaceOf, Num, Nums } from '../parts.tsx';
import { listOf, refusalOf } from '../ports.ts';
import { difference, fieldWord, ruleText, ruleWhen, saysIn, spanIn, whoApproves, whoIs } from '../say.ts';
import { useHours } from '../use-hours.ts';
import { usePorts } from '../use-ports.ts';
import { fieldsBetween, knownKey, sum } from '../work.ts';
import { isIdle, type Line, type Piece, piecesIn, wantsLook, weekAfter, withoutQuestions } from './rows.ts';

interface Read {
  data: HoursData;
  /** Weeks before this one that nobody has approved yet: how many, and the oldest of them. */
  older: { count: number; week: string; placeId: string } | null;
}
const isDay = (value: unknown): value is string => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
/** So many names stand on the page before somebody asks for more. */
const AT_ONCE = 16;
const MANY = 20;

export function Hours({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = usePorts();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const locale = useLocaleTag();
  const say = saysIn(t, locale);
  const span = spanIn(locale);
  const [said, speak] = useSaid();
  const [measure, width] = useWidth();
  const asked = isDay(search['week']) ? search['week'] : null;
  const where = search['place'] === undefined ? null : String(search['place']);
  const [saving, setSaving] = useState(false);
  const [told, setTold] = useState<{ tone: 'warn' | 'danger' | 'pos'; text: string } | null>(null);
  const [shown, setShown] = useState<Readonly<Record<string, boolean>>>({});
  const [many, setMany] = useState<Readonly<Record<string, number>>>({});
  const [idleShown, setIdleShown] = useState<Readonly<Record<string, boolean>>>({});
  const [find, setFind] = useState('');

  // A lead has one place, or two; whoever has more opens the first and may ask for all.
  const placeIn = (setUp: SetUp): string => where ?? (setUp.places.length > 2 ? setUp.places[0]!.id : EVERY);
  const dayIn = (setUp: SetUp, now: number): string => {
    const [first] = pickPlaces(setUp, placeIn(setUp));
    return asked === null ? lastWeek(first!, now) : weekOf(asked, first!.starts);
  };
  const load = useCallback(
    async (setUp: SetUp, now: number): Promise<Read> => {
      if (setUp.places.length === 0) return { data: NOTHING, older: null };
      const places = pickPlaces(setUp, placeIn(setUp));
      const day = dayIn(setUp, now);
      const members = setUp.members.filter((one) => places.some((place) => place.id === one.placeId));
      // Places whose weeks begin on another day have some of it before.
      const from = places.map((place) => weekOf(day, place.starts)).sort()[0]!;
      const to = addDays(day, 6);
      const [data, before] = await Promise.all([
        loadHours(ports, setUp, members, from, to),
        listOf(ports, setUp.members.length, 'sheets', members.filter((one) => one.userId !== setUp.reader.userId || one.userId === null).map((one) => one.id), [{ column: 'state', op: 'in', value: ['open', 'changed'] }, { column: 'to_day', op: 'lt', value: from }, { column: 'minutes', op: 'gt', value: 0 }]),
      ]);
      const open = before.map(sheetIn).map((sheet) => ({ week: weekOf(sheet.from, placeOf(setUp, sheet.memberId).starts), placeId: placeOf(setUp, sheet.memberId).id }));
      const oldest = [...open].sort((a, b) => a.week.localeCompare(b.week))[0];
      return { data, older: oldest === undefined ? null : { count: new Set(open.map((one) => one.week)).size, ...oldest } };
    },
    [ports, asked, where],
  );
  const { setUp, data: read, now, error, reload, retry, hold } = useHours(ports, load, `${asked ?? ''} ${where ?? ''}`);

  const go = (to: { week?: string; place?: string }, setUp: SetUp): void => {
    setTold(null);
    void navigate({ to: HOURS, search: { week: to.week ?? dayIn(setUp, now), place: to.place ?? placeIn(setUp) }, replace: true });
  };

  const approveAll = async (setUp: SetUp, lines: readonly Line[], data: HoursData): Promise<void> => {
    if (saving) return;
    setSaving(true);
    setTold(null);
    hold(true);
    try {
      const sheets = lines.flatMap((line) => (line.sheet === null ? [] : [line.sheet]));
      const answer = await approve(ports, sheets, data.stays);
      await reload();
      const names = (ids: readonly string[]): string => say.list([...new Set(ids.map((id) => setUp.members.find((one) => one.id === sheets.find((sheet) => sheet.id === id)?.memberId)?.name ?? ''))]);
      const words = [
        ...(answer.meanwhile.length === 0 ? [] : [t('hours.approve.meanwhile', '{names}: the hours changed while this page was open. Not approved. Look at them once more.', { names: names(answer.meanwhile) })]),
        ...(answer.moved.length === 0 ? [] : [t('hours.approve.moved', '{names}: the hours changed in the moment you approved them. Look at them once more.', { names: names(answer.moved.map((one) => one.id)) })]),
        ...(answer.refused.length === 0 ? [] : [`${names(answer.refused.map((one) => one.id))}${colon(t)}${refusal(t, answer.refused[0]!.error).message}`]),
      ];
      const done = t('hours.approve.done', '{count, plural, =0 {Nothing was approved.} one {# week approved.} other {# weeks approved.}}', { count: answer.done.length });
      setTold(words.length === 0 ? null : { tone: 'warn', text: [done, ...words].join(' ') });
      speak(done);
    } catch (caught) {
      setTold({ tone: 'danger', text: refusal(t, refusalOf(caught)).message });
    } finally {
      hold(false);
      setSaving(false);
    }
  };
  const pass = async (setUp: SetUp, piece: Piece, line: Line): Promise<void> => {
    if (saving) return;
    setSaving(true);
    hold(true);
    try {
      for (const weekOf of new Set(line.warnings.map((one) => one.weekOf))) await know(ports, piece.place.id, weekOf, line.warnings.filter((one) => one.weekOf === weekOf).map((one) => knownKey(one.warning)), setUp.reader.userId, Date.now());
      await reload();
    } catch (caught) {
      setTold({ tone: 'danger', text: refusal(t, refusalOf(caught)).message });
    } finally {
      hold(false);
      setSaving(false);
    }
  };

  const content = (setUp: SetUp, read: Read): ReactNode => {
    const places = pickPlaces(setUp, placeIn(setUp));
    const day = dayIn(setUp, now);
    const pieces = piecesIn(setUp, places, day, read.data, now);
    const all = withoutQuestions(pieces);
    const small = width < 680;
    const narrow = width < 960;
    const tight = width < 780;

    const stateOf = (line: Line): ReactNode => {
      const own = line.standing === 'own' || (line.standing === 'changed' && !line.can);
      if (line.standing === 'question') {
        const count = Math.max(line.questions.length, line.sheet?.questions ?? 0);
        const word = t('hours.count', '{count, plural, one {# question} other {# questions}}', { count });
        // Questions about one's own hours are somebody else's to answer.
        return line.questions.length > 0 && line.questions.every((one) => one.own) ? (
          <span className="srh-wait">
            <Icon name="hourglass" size={15} /> {whoApproves(t, setUp, line.member)}
          </span>
        ) : (
          <button type="button" className="srw-link" style={{ padding: 0 }} onClick={() => void navigate({ to: CLEAR_UP, search: places.length === setUp.places.length ? {} : { place: line.member.placeId } })}>
            {word}
          </button>
        );
      }
      if (own)
        return (
          <span className="srh-wait">
            <Icon name="hourglass" size={15} /> {whoApproves(t, setUp, line.member)}
          </span>
        );
      if (line.standing === 'approved')
        return (
          <span className="srw-chip pos">
            <Icon name="check" size={13} /> {t('hours.state.approved', 'Approved')}
          </span>
        );
      if (line.standing === 'changed')
        return (
          <span className="srw-chip danger">
            <Icon name="history" size={13} /> {t('hours.state.changed', 'Changed since')}
          </span>
        );
      if (line.standing === 'running') return <span className="srh-mut">{t('hours.state.running', 'At work now')}</span>;
      if (line.standing === 'nothing') return <span className="srh-mut">{line.absent ? t('hours.unclocked.absent', 'Was not here') : line.planned > 0 ? t('hours.state.nothing', 'Nobody clocked') : t('hours.state.none', 'No hours')}</span>;
      if (line.standing === 'early') return <span className="srh-mut">{t('hours.state.early', 'Not over yet')}</span>;
      return (
        <span className="srw-chip">
          <Icon name="circle" size={13} /> {t('hours.state.open', 'Open')}
        </span>
      );
    };
    const actOf = (line: Line): ReactNode =>
      line.standing === 'question' && !line.questions.every((one) => one.own) ? (
        <Btn icon="list-checks" onClick={() => void navigate({ to: CLEAR_UP, search: places.length === setUp.places.length ? {} : { place: line.member.placeId } })}>
          {t('hours.clear.act', 'Clear up')}
        </Btn>
      ) : line.can ? (
        <Btn disabled={saving} label={t('hours.approve.label', 'Approve {name}, {hours}', { name: line.member.name, hours: hm(line.worked) })} onClick={() => void approveAll(setUp, [line], read.data)}>
          {line.standing === 'changed' ? t('hours.approve.again', 'Approve again') : t('hours.approve.one', 'Approve')}
        </Btn>
      ) : null;
    const nameOf = (line: Line): ReactNode => (
      <>
        <span className="srh-name">
          <Link to={line.sheet === null ? under(HOURS, 'person', `m${line.member.id}`, line.key.split(' ')[1]!) : under(HOURS, 'person', line.sheet.id)}>
            <FaceOf setUp={setUp} member={line.member} />
            <u><bdi>{line.member.name}</bdi></u>
          </Link>
        </span>
        {line.warnings.length === 0 ? null : (
          <span className="srh-warn" role="img" aria-label={t('hours.warning', 'Warning')} style={{ marginInlineStart: 8 }}>
            <Icon name="triangle-alert" size={15} />
          </span>
        )}
      </>
    );
    const underOf = (piece: Piece, line: Line): ReactNode => {
      const zone = piece.place.zone;
      const at = (moment: number | null): string => (moment === null ? '–' : clockAt(zone, moment));
      if (line.warnings.length === 0 && line.changes.length === 0) return null;
      return (
        <div className={small ? undefined : 'srh-under'}>
          {line.warnings.map(({ warning, weekOf }) => (
            <div key={warning.key}>
              {ruleWhen(t, say, warning, weekOf)}{colon(t)}<Nums>{ruleText(t, warning)}</Nums>
            </div>
          ))}
          {line.warnings.length === 0 || line.member.userId === setUp.reader.userId ? null : (
            <button type="button" className="srw-link" style={{ padding: '4px 0' }} disabled={saving} onClick={() => void pass(setUp, piece, line)}>
              {t('hours.know', 'I know')}
            </button>
          )}
          {line.changes.map(({ before, after }) => {
            const correction = read.data.corrections.find((one) => one.id === after.correctionId);
            const fields = before === null ? [] : fieldsBetween(before, after);
            return (
              <div key={after.id} className="srh-mut">
                {before === null ? (
                  <>
                    {t('hours.changed.new', 'New:')} <Num>{at(after.inAt)}</Num>–<Num>{at(after.outAt)}</Num>
                  </>
                ) : after.state === 'void' ? (
                  t('hours.changed.void', '{day}: no work', { day: say.day(before.day) })
                ) : (
                  fields.map((field, index) => (
                    <span key={field}>
                      {index === 0 ? '' : comma(t)}
                      {fieldWord(t, field)} {field === 'work' ? null : <Change t={t} from={field === 'in' ? at(before!.inAt) : field === 'out' ? at(before!.outAt) : hm(before!.pause)} to={field === 'in' ? at(after.inAt) : field === 'out' ? at(after.outAt) : hm(after.pause)} />}
                    </span>
                  ))
                )}
                {comma(t)}
                {correction === undefined ? t('hours.changed.tapped', 'tapped') : <bdi>{whoIs(t, setUp, correction.decidedBy)}</bdi>}
                {comma(t)}
                {say.moment(zone, after.madeAt, dayAt(zone, after.madeAt) ?? after.day)}
              </div>
            );
          })}
        </div>
      );
    };
    const figures = (line: Line): { planned: ReactNode; worked: ReactNode; difference: ReactNode; pause: ReactNode } => {
      const none = line.worked === 0 && line.standing !== 'changed';
      return {
        planned: <Num>{hm(line.planned)}</Num>,
        worked: line.before !== null && line.before !== line.worked ? <Change t={t} from={hm(line.before)} to={hm(line.worked)} /> : <b>{none ? '–' : <Num>{hm(line.worked)}</Num>}</b>,
        difference: none ? '–' : <Num>{difference(line.worked - line.planned)}</Num>,
        pause: line.pause === 0 ? '–' : <Num>{hm(line.pause)}</Num>,
      };
    };

    const pieceView = (piece: Piece): ReactNode => {
      const key = `${piece.place.id} ${piece.from}`;
      const open = shown[key] ?? !piece.done;
      const planned = sum(piece.lines, (line) => line.planned);
      const worked = sum(piece.lines, (line) => line.worked);
      const approved = piece.lines.filter((line) => line.standing === 'approved').length;
      const mine = piece.lines.find((line) => line.standing === 'own');
      const wanted = find.trim().toLocaleLowerCase(locale);
      const idle = piece.lines.filter(isIdle);
      const all = wanted === '' && !idleShown[key] ? piece.lines.filter((line) => !isIdle(line)) : piece.lines;
      const named = all.filter((line) => wanted === '' || line.member.name.toLocaleLowerCase(locale).includes(wanted));
      const found = named.length > MANY ? [...named.filter(wantsLook), ...named.filter((line) => !wantsLook(line))] : named;
      const nobody = idle.length === piece.lines.length;
      const long = piece.lines.length - (idleShown[key] ? 0 : idle.length) > MANY;
      const rows = long ? found.slice(0, many[key] ?? AT_ONCE) : found;
      const head = (
        <>
          <b>{span(piece.from, piece.to)}</b>
          {places.length > 1 ? <span><bdi>{piece.place.name}</bdi></span> : null}
          {piece.done ? (
            <span className="srw-chip pos">
              <Icon name="check" size={13} /> {t('hours.state.approved', 'Approved')}
            </span>
          ) : nobody ? (
            <span className="srh-mut">{t('hours.nobody', 'No shifts and no hours')}</span>
          ) : (
            <span className="srw-chip">
              <Icon name="circle" size={13} /> {t('hours.state.open', 'Open')}
            </span>
          )}
          {piece.file === null ? null : <span className="srh-mut">{piece.file.missing === 0 ? t('hours.inFile', 'in the file') : t('hours.partInFile', '{count, plural, one {partly in the file: # person is not, or changed since} other {partly in the file: # people are not, or changed since}}', { count: piece.file.missing })}</span>}
          {!piece.done && approved > 0 ? <span className="srh-mut">{mine === undefined ? t('hours.approved.some', '{count} approved', { count: approved }) : t('hours.approved.yours', '{count} approved, yours is somebody else’s to approve', { count: approved })}</span> : null}
        </>
      );
      return (
        <section key={key} className="srh-card" data-part="piece" data-from={piece.from} aria-label={span(piece.from, piece.to)}>
          {piece.done ? (
            <button type="button" className="srh-fold" aria-expanded={open} onClick={() => setShown((now) => ({ ...now, [key]: !open }))}>
              {head}
              <span className="srh-grow" />
              <span>
                {t('hours.sum.planned', 'Planned')} <Num>{hm(planned)}</Num>{comma(t)}{t('hours.sum.worked', 'worked')}{' '}
                <b>
                  <Num>{hm(worked)}</Num>
                </b>
              </span>
              <Icon name={open ? 'chevron-up' : 'chevron-down'} size={17} />
            </button>
          ) : (
            <header className="srh-row" style={{ padding: '12px 18px', gap: 12 }}>
              {head}
              <span className="srh-grow" />
              {long ? <input type="search" className="srw-in srh-search" style={{ minHeight: 36, fontSize: 14 }} placeholder={t('hours.find', 'Find a name')} aria-label={t('hours.find', 'Find a name')} value={find} onChange={(event) => setFind(event.target.value)} /> : null}
            </header>
          )}
          {!open || rows.length === 0 ? null : small ? (
            <div style={{ borderTop: '1px solid var(--border-strong)' }}>
              {rows.map((line) => {
                const { planned, worked, difference, pause } = figures(line);
                return (
                  <div key={line.key} className="srh-person" data-part="line" data-name={line.member.name}>
                    <div className="srh-row">
                      <span className="srh-grow"><bdi>{nameOf(line)}</bdi></span>
                      {stateOf(line)}
                    </div>
                    <dl className="srh-sums" style={{ margin: 0 }}>
                      {(
                        [
                          [t('hours.sum.planned', 'Planned'), planned],
                          [t('hours.head.worked', 'Worked'), worked],
                          [t('hours.head.difference', 'Difference'), difference],
                          [t('hours.break', 'Break'), pause],
                        ] as const
                      ).map(([label, value]) => (
                        <div key={label}>
                          <dt>{label}</dt>
                          <dd>{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {underOf(piece, line)}
                    {actOf(line)}
                  </div>
                );
              })}
              <div className="srh-foot">
                <b className="srh-grow">{t('hours.together', 'Together')}</b>
                <span>
                  {t('hours.sum.planned', 'Planned')} <Num>{hm(planned)}</Num>{comma(t)}{t('hours.sum.worked', 'worked')} <b><Num>{hm(worked)}</Num></b>
                </span>
              </div>
            </div>
          ) : (
            <div className="srh-scroll">
              <table>
                <thead>
                  <tr>
                    <th scope="col">{t('hours.head.name', 'Name')}</th>
                    <th scope="col" className="srh-end" style={{ width: tight ? 66 : narrow ? 84 : 100 }}>{t('hours.sum.planned', 'Planned')}</th>
                    <th scope="col" className="srh-end" style={{ width: tight ? 66 : narrow ? 84 : 100 }}>{t('hours.head.worked', 'Worked')}</th>
                    <th scope="col" className="srh-end" style={{ width: tight ? 78 : narrow ? 92 : 104 }}>{t('hours.head.difference', 'Difference')}</th>
                    <th scope="col" className="srh-end" style={{ width: tight ? 52 : narrow ? 72 : 90 }}>{t('hours.break', 'Break')}</th>
                    <th scope="col" style={{ width: tight ? 120 : narrow ? 170 : 270 }}>{t('hours.head.state', 'State')}</th>
                    <th scope="col" style={{ width: tight ? 136 : narrow ? 124 : 170 }}>
                      <span className="sr-only">{t('hours.head.act', 'To do')}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((line) => {
                    const { planned, worked, difference, pause } = figures(line);
                    const under = underOf(piece, line);
                    // Where there is little room, what changed has a row of its own under the figures.
                    return (
                      <Fragment key={line.key}>
                      <tr data-part="line" data-name={line.member.name}>
                        <th scope="row">
                          <bdi>{nameOf(line)}</bdi>
                          {tight ? null : under}
                        </th>
                        <td className="srh-end">{planned}</td>
                        <td className="srh-end">{worked}</td>
                        <td className="srh-end">{difference}</td>
                        <td className="srh-end">{pause}</td>
                        <td>{stateOf(line)}</td>
                        <td className="srh-end">{actOf(line)}</td>
                      </tr>
                      {!tight || under === null ? null : (
                        <tr className="under">
                          <td colSpan={7}>{under}</td>
                        </tr>
                      )}
                      </Fragment>
                    );
                  })}
                  <tr className="sum">
                    <th scope="row">{t('hours.together', 'Together')}</th>
                    <td className="srh-end"><Num>{hm(planned)}</Num></td>
                    <td className="srh-end"><Num>{hm(worked)}</Num></td>
                    <td className="srh-end"><Num>{difference(worked - planned)}</Num></td>
                    <td className="srh-end"><Num>{hm(sum(piece.lines, (line) => line.pause))}</Num></td>
                    <td />
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          )}
          {open && long && (wanted !== '' || found.length > rows.length || rows.length > MANY) ? (
            <div className="srh-row" style={{ padding: '12px 18px', borderTop: '1px solid var(--border-strong)' }}>
              <span className="srh-mut srh-grow">{found.length === 0 ? t('hours.find.none', 'Nobody has this name here.') : t('hours.shown', '{from}–{to} of {all}', { from: 1, to: rows.length, all: found.length })}</span>
              {rows.length < found.length ? (
                <Btn icon="chevron-down" onClick={() => setMany((now) => ({ ...now, [key]: rows.length + 40 }))}>
                  {t('hours.more', 'Show more')}
                </Btn>
              ) : null}
            </div>
          ) : null}
          {open && idle.length > 0 && wanted === '' ? (
            <div className="srh-row" style={{ padding: '10px 18px', borderTop: '1px solid var(--border-strong)' }}>
              <span className="srh-mut srh-grow">{t('hours.idle', '{count, plural, one {# person had no shift and has no hours} other {# people had no shift and have no hours}}', { count: idle.length })}</span>
              <button type="button" className="srw-link" aria-expanded={idleShown[key] === true} onClick={() => setIdleShown((now) => ({ ...now, [key]: now[key] !== true }))}>
                {idleShown[key] === true ? t('hours.idle.hide', 'Hide') : t('hours.idle.show', 'Show')}
              </button>
            </div>
          ) : null}
        </section>
      );
    };

    return (
      <div className={`srh${width < 620 ? ' small' : ''}`} ref={measure}>
        <Look />
        <HoursLook />
        <div className="srh-head">
          <button type="button" className="srw-icon" aria-label={t('hours.before', 'Week before')} onClick={() => go({ week: weekAfter(day, -1) }, setUp)}>
            <Icon name="chevron-left" size={18} />
          </button>
          <h2>{span(day, addDays(day, 6))}</h2>
          <button type="button" className="srw-icon" aria-label={t('hours.after', 'Week after')} onClick={() => go({ week: weekAfter(day, 1) }, setUp)}>
            <Icon name="chevron-right" size={18} />
          </button>
          <PlacePicker t={t} setUp={setUp} value={placeIn(setUp)} onChange={(place) => go({ place }, setUp)} />
          <span className="srh-grow" />
          {all.length === 0 ? null : (
            <Btn main icon="check" disabled={saving} onClick={() => void approveAll(setUp, all, read.data)}>
              {t('hours.approve.all', 'Approve all without questions ({count})', { count: all.length })}
            </Btn>
          )}
        </div>
        {told === null ? null : (
          <Banner tone={told.tone} icon="triangle-alert" alert>
            {told.text}
          </Banner>
        )}
        {pieces.map(pieceView)}
        {read.older === null ? null : (
          <p data-part="older" className="srh-mut">
            {t('hours.older', '{count, plural, one {# older week is not approved.} other {# older weeks are not approved.}}', { count: read.older.count })}{' '}
            <button type="button" className="srw-link" onClick={() => go({ week: read.older!.week, place: read.older!.placeId }, setUp)}>
              {t('hours.older.look', 'Look at the oldest')}
            </button>
          </p>
        )}
      </div>
    );
  };

  return (
    <PageFrame t={t} title={t('hours.week.title', 'Hours of the week')} width="wide" loading={setUp === null || (setUp.places.length > 0 && read === null)} refused={setUp !== null && setUp.places.length === 0 && !setUp.reader.planner} error={read === null ? error : null} onRetry={retry} status={said} testId="staff-rota-hours">
      {setUp !== null && setUp.places.length === 0 ? <NoPlace t={t} /> : setUp === null || read === null ? null : content(setUp, read)}
    </PageFrame>
  );
}
