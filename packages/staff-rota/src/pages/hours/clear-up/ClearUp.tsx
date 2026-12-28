/**
 * TO CLEAR UP. What does not fit, the oldest first, each with the one or two
 * answers that fit it. What is fine is not here. An answer that is likely is
 * offered and never taken by itself; one that somebody else gave first is
 * said in the row it was for.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { dayAt } from '../../../shared/time.ts';
import { useLocaleTag, useNavigate, useSearch, type AddOnTranslate } from '../../shared/host.ts';
import { comma } from '../../shared/marks.ts';
import { NoPlace } from '../../shared/NoPlace.tsx';
import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { CLEAR_UP, HOURS, TABLETS } from '../../shared/paths.ts';
import { refusal } from '../../shared/refusal.ts';
import { Icon, useWidth } from '../../week/parts.tsx';
import { Look } from '../../week/look.tsx';
import { clockAt, hm } from '../../week/when.ts';
import { correct, know, Meanwhile, nothingToAsk, sayNo, sayYes } from '../acts.ts';
import { isOwn, loadHistory, loadOpen, placeOf, todayAt, type Correction, type HoursData, type Place, type SetUp, type Stay, type Version } from '../data.ts';
import type { Tablet } from '../../shared/pin-door.ts';
import { answeredFor } from '../doubt.ts';
import { useDoors, type Noted } from '../doors.ts';
import { HoursLook } from '../look.tsx';
import { Btn, FaceOf, Num, QuestionRow, rich, slot } from '../parts.tsx';
import { refusalOf } from '../ports.ts';
import { byPerson, MANY, oneByOne, questionsIn, type Question } from '../questions.ts';
import { actWord, first, saysIn, whoIs } from '../say.ts';
import { useHours } from '../use-hours.ts';
import { usePorts } from '../use-ports.ts';
import { QuestionView, type Act } from './Question.tsx';

interface Read {
  data: HoursData;
  noted: readonly Noted[];
  tablets: readonly Tablet[];
  versions: readonly Version[];
  corrections: readonly Correction[];
}
/** So many presses of one tablet on one day are answered together. */
const TOGETHER = 10;

export const EVERY = 'all';
export function PlacePicker({ t, setUp, value, onChange }: { t: AddOnTranslate; setUp: SetUp; value: string; onChange: (id: string) => void }): ReactNode {
  if (setUp.places.length === 1)
    return (
      <span className="srw-place">
        <Icon name="store" /> <bdi>{setUp.places[0]!.name}</bdi>
      </span>
    );
  return (
    <label className="srw-place">
      <Icon name="store" />
      <span className="sr-only">{t('hours.place', 'Place')}</span>
      <select className="srw-in" style={{ minHeight: 36, width: 'auto' }} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value={EVERY}>{t('hours.places.all', 'All places')}</option>
        {setUp.places.map((place) => (
          <option key={place.id} value={place.id}>
            {place.name}
          </option>
        ))}
      </select>
    </label>
  );
}
export const pickPlaces = (setUp: SetUp, value: string): readonly Place[] => {
  const one = setUp.places.filter((place) => place.id === value);
  return one.length === 0 ? setUp.places : one;
};

export function ClearUp({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = usePorts();
  const doors = useDoors();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const locale = useLocaleTag();
  const say = saysIn(t, locale);
  const [said, speak] = useSaid();
  const [measure, width] = useWidth();
  const where = search['place'] === undefined ? EVERY : String(search['place']);
  const [busy, setBusy] = useState<string | null>(null);
  const [refused, setRefused] = useState<{ question: Question; why: string } | null>(null);
  const [folded, setFolded] = useState<Readonly<Record<string, boolean>>>({});
  const [apart, setApart] = useState<ReadonlySet<string>>(new Set());
  const list = useRef<HTMLDivElement>(null);
  const mine = useRef(new Set<string>());
  const before = useRef<readonly Question[]>([]);
  const [settled, setSettled] = useState<readonly { question: Question; stay: Stay }[]>([]);

  const load = useCallback(
    async (setUp: SetUp, now: number): Promise<Read> => {
      const [data, noted, tablets] = await Promise.all([loadOpen(ports, setUp, pickPlaces(setUp, where), now), doors.noted(setUp), doors.tablets(setUp)]);
      const two = data.stays.filter((stay) => stay.tapSince).map((stay) => stay.id);
      const history = two.length === 0 ? { versions: [], corrections: [] } : await loadHistory(ports, two);
      return { data, noted: noted.presses, tablets, ...history };
    },
    [ports, where],
  );
  const { setUp, data: read, now, error, reload, retry, hold } = useHours(ports, load, where);

  const places = setUp === null ? [] : pickPlaces(setUp, where);
  const found = setUp === null || read === null ? null : questionsIn(setUp, places, read.data, now, read.noted);
  const questions = (found?.questions ?? []).flatMap((one) => (apart.has(one.key) ? oneByOne(one) : [one])).sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at);

  // What needs no answer here is not named in the list at eight either: said to Adminium in passing, and again the next time where that fails.
  const quiet = useRef(new Set<string>());
  useEffect(() => {
    if (setUp === null || read === null) return;
    const ids = answeredFor(setUp, places, read.data, now).map((shift) => shift.id).filter((id) => !quiet.current.has(id)).slice(0, 50);
    if (ids.length === 0) return;
    for (const id of ids) quiet.current.add(id);
    void nothingToAsk(ports, ids);
  }, [read]);

  // What somebody's own tap answered while the page was open: said once, so that a row does not just go.
  useEffect(() => {
    if (read === null) return;
    const gone = before.current.filter((one) => one.kind === 'forgot' && !mine.current.has(one.key) && !questions.some((now) => now.key === one.key || ('stay' in now && now.stay?.id === one.stay.id)));
    const closed = gone.flatMap((question) => {
      const stay = question.kind === 'forgot' ? read.data.stays.find((one) => one.id === question.stay.id) : undefined;
      return stay !== undefined && stay.state === 'done' && !stay.corrected ? [{ question, stay }] : [];
    });
    if (closed.length > 0) setSettled((all) => [...all.filter((one) => !closed.some((now) => now.question.key === one.question.key)), ...closed]);
    before.current = questions;
  }, [read]);

  const meanwhile = (setUp: SetUp, question: Question, caught: Meanwhile): string => {
    const by = caught.by;
    if (by === null) return t('hours.meanwhile.changed', 'These hours have changed. Look at them once more.');
    const zone = placeOf(setUp, question.member.id).zone;
    if (by.state === 'asked') return t('hours.meanwhile.asked', '{who} has written what happened. Look at it first.', { who: question.member.name });
    const who = whoIs(t, setUp, by.decidedBy);
    const own = by.decidedBy !== null && by.decidedBy === setUp.reader.userId;
    if (by.state === 'refused') return own ? t('hours.meanwhile.noYou', 'You have answered this already: no.') : t('hours.meanwhile.no', '{who} has answered this already: no.', { who });
    if (by.state === 'withdrawn') return t('hours.meanwhile.withdrawn', '{who} does not ask for this any more.', { who: question.member.name });
    if (by.what === 'times' && by.inAt !== null && by.outAt !== null) return own ? t('hours.meanwhile.timesYou', 'You have answered this already: {from} to {to}.', { from: clockAt(zone, by.inAt), to: clockAt(zone, by.outAt) }) : t('hours.meanwhile.times', '{who} has answered this already: {from} to {to}.', { who, from: clockAt(zone, by.inAt), to: clockAt(zone, by.outAt) });
    return own ? t('hours.meanwhile.yesYou', 'You have answered this already.') : t('hours.meanwhile.yes', '{who} has answered this already.', { who });
  };

  /** After an answer the next question is where the keyboard is. */
  const goOn = (after: string): void => {
    requestAnimationFrame(() => {
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('[data-part="question"]') ?? [])];
      const here = questions.findIndex((one) => one.key === after);
      const next = rows.find((row) => questions.slice(here + 1).some((one) => one.key === row.dataset['id'])) ?? rows[0];
      (next?.querySelector<HTMLElement>('.srh-acts button') ?? document.querySelector<HTMLElement>('[data-part="to-hours"]'))?.focus();
    });
  };

  const run = async (setUp: SetUp, question: Question, act: Act): Promise<void> => {
    if (busy !== null) return;
    if (act.do === 'apart') return setApart((now) => new Set([...now, question.key]));
    setBusy(question.key);
    setRefused(null);
    hold(true);
    mine.current.add(question.key);
    try {
      if (act.do === 'correct') await correct(ports, act.answer);
      else if (act.do === 'each') for (const answer of act.answers) await correct(ports, answer);
      else if (question.kind === 'asked') await (act.do === 'no' ? sayNo(ports, question.correction, act.why) : sayYes(ports, question.correction, question.stay));
      else if (act.do === 'know' && 'weekOf' in question) await know(ports, question.place.id, question.weekOf, act.keys, setUp.reader.userId, Date.now());
      else if (act.do === 'settle' && question.kind === 'noted') {
        await doors.settle(question.noted.id, act.count, act.act);
        // It is one press, however often the PIN was typed: the others count for nothing.
        for (const one of question.tries) await doors.settle(one.id, false).catch((caught: unknown) => (refusalOf(caught).code === 'CONFLICT' ? undefined : Promise.reject(caught as Error)));
      }
      else if (act.do === 'work-out' && question.kind === 'raw') {
        // The first of them that makes hours makes those of all: what comes after it says that there is nothing left.
        const answers: string[] = [];
        for (const tap of question.taps) answers.push(await doors.workOut(tap.id));
        if (!answers.includes('made')) {
          await reload();
          return setRefused({ question, why: answers.every((one) => one === 'not-due') ? t('hours.meanwhile.changed', 'These hours have changed. Look at them once more.') : t('hours.raw.nothing', 'No hours came of these taps. Write them down yourself.') });
        }
      }
      await reload();
      speak(t('hours.saved', '{name}: saved.', { name: question.member.name }));
      goOn(question.key);
    } catch (caught) {
      const why = caught instanceof Meanwhile ? meanwhile(setUp, question, caught) : refusal(t, refusalOf(caught)).message;
      await reload();
      setRefused({ question, why });
    } finally {
      hold(false);
      setBusy(null);
    }
  };
  const seen = async (key: string, presses: readonly Noted[]): Promise<void> => {
    if (busy !== null) return;
    setBusy(key);
    hold(true);
    try {
      for (const one of presses) await doors.settle(one.id, false);
      await reload();
    } catch (caught) {
      speak(refusal(t, refusalOf(caught)).message);
    } finally {
      hold(false);
      setBusy(null);
    }
  };
  const closeAll = async (key: string, presses: readonly Noted[]): Promise<void> => {
    if (busy !== null) return;
    setBusy(key);
    hold(true);
    try {
      const at = presses.map((one) => one.receivedAt);
      await doors.closeAll(presses[0]!.tablet.id, Math.min(...at), Math.max(...at));
      await reload();
      speak(t('hours.many.closed', 'None of them counts.'));
    } catch (caught) {
      speak(refusal(t, refusalOf(caught)).message);
    } finally {
      hold(false);
      setBusy(null);
    }
  };

  const toHours = (main: boolean): ReactNode => (
    <button type="button" data-part="to-hours" className={main ? 'srw-btn main' : 'srw-btn'} onClick={() => void navigate({ to: HOURS, search: where === EVERY ? {} : { place: where } })}>
      <Icon name="clock" /> {t('hours.toHours', 'Hours of the week')}
    </button>
  );

  /** Hours of days that are over, and not only the reader's own. */
  const ready = setUp !== null && (read?.data.sheets ?? []).some((sheet) => sheet.state !== 'approved' && sheet.minutes > 0 && !isOwn(setUp, sheet.memberId) && sheet.to <= todayAt(placeOf(setUp, sheet.memberId), now));
  // Many presses of one tablet on one day are one question, but for those that fit a shift.
  const bundles = new Map<string, { tablet: Noted['tablet']; place: Place; day: string; questions: Question[]; presses: Noted[] }>();
  for (const one of questions) {
    if (one.kind !== 'noted' || one.own || [one.noted, ...one.tries].some((press) => press.fits === true)) continue;
    const key = `${one.noted.tablet.id} ${one.day}`;
    const bundle = bundles.get(key) ?? { tablet: one.noted.tablet, place: one.place, day: one.day, questions: [], presses: [] };
    bundle.questions.push(one);
    bundle.presses.push(one.noted, ...one.tries);
    bundles.set(key, bundle);
  }
  const together = [...bundles].filter(([key, bundle]) => bundle.questions.length > TOGETHER && !apart.has(key));
  const inBundle = new Set(together.flatMap(([, bundle]) => bundle.questions.map((one) => one.key)));

  // Presses Adminium has no name for, or none that is still on the list: they count for nobody, and somebody should know of them.
  const nameless = new Map<string, Noted[]>();
  for (const one of read?.noted ?? []) if ((one.memberId === null || !setUp?.members.some((member) => member.id === one.memberId)) && places.some((place) => place.id === one.placeId)) nameless.set(one.tablet.id, [...(nameless.get(one.tablet.id) ?? []), one]);

  const kept = refused !== null && !questions.some((one) => one.key === refused.question.key) ? [refused.question] : [];
  const open = [...questions.filter((one) => !one.own && !inBundle.has(one.key)), ...kept].sort((a, b) => a.day.localeCompare(b.day) || a.at - b.at);
  const own = questions.filter((one) => one.own);
  const count = questions.filter((one) => !one.own).length;
  const watched = (read?.tablets ?? []).filter((one) => one.state === 'alike' && places.some((place) => place.id === one.placeId));

  const view = (setUp: SetUp, read: Read, question: Question, inner?: boolean): ReactNode =>
    kept.includes(question) ? (
      // It was answered meanwhile, and is no question any more: the row says so until somebody has read it.
      <QuestionRow
        key={question.key}
        id={question.key}
        kind="answered"
        face={<FaceOf setUp={setUp} member={question.member} />}
        head={
          <>
            <b><bdi>{question.member.name}</bdi></b> · {say.day(question.day)}
          </>
        }
        text={
          <span role="alert">
            <b>{t('hours.notSaved', 'Not saved.')}</b> <bdi>{refused?.why}</bdi>
          </span>
        }
        acts={
          <div className="srh-acts">
            <Btn tall onClick={() => setRefused(null)}>
              {t('hours.close', 'Close')}
            </Btn>
          </div>
        }
      />
    ) : (
      <QuestionView
        key={question.key}
        t={t}
        locale={locale}
        setUp={setUp}
        question={question}
        taps={read.data.taps}
        shifts={read.data.shifts}
        versions={read.versions}
        corrections={read.corrections}
        now={now}
        busy={busy !== null}
        refused={refused?.question.key === question.key ? refused.why : undefined}
        {...(inner === true ? { inner } : {})}
        onAct={(act) => void run(setUp, question, act)}
      />
    );

  const content = (setUp: SetUp, read: Read): ReactNode => {
    const rows = open.length + together.length + watched.length + nameless.size;
    const groups = open.length > MANY ? byPerson(open) : null;
    return (
      <div className={`srh${width < 620 ? ' small' : ''}`} ref={measure}>
        <Look />
        <HoursLook />
        <div className="srh-head">
          <h2>{count === 0 ? t('hours.clearUp.title', 'To clear up') : t('hours.count', '{count, plural, one {# question} other {# questions}}', { count })}</h2>
          <PlacePicker t={t} setUp={setUp} value={where} onChange={(id) => void navigate({ to: CLEAR_UP, search: id === EVERY ? {} : { place: id }, replace: true })} />
          <span className="srh-grow" />
          {rows === 0 ? null : toHours(false)}
        </div>
        <div ref={list} className="srh">
          {settled.length === 0 ? null : (
            <ul className="srh-card">
              {settled.map(({ question, stay }) => (
                <QuestionRow
                  key={question.key}
                  id={question.key}
                  kind="settled"
                  face={
                    <span className="srh-tile">
                      <Icon name="check" />
                    </span>
                  }
                  head={
                    <>
                      <b><bdi>{question.member.name}</bdi></b> · {say.day(question.day)}
                    </>
                  }
                  text={rich(t('hours.settled.text', '{who} tapped Out at {time}. That is {hours}.', { who: first(question.member.name), time: slot('time'), hours: slot('hours') }), { time: <Num>{stay.outAt === null ? '' : clockAt(question.place.zone, stay.outAt)}</Num>, hours: <Num>{hm(stay.minutes)}</Num> })}
                  acts={
                    <span className="srw-chip pos">
                      <Icon name="check" size={13} /> {t('hours.settled.chip', 'Settled by itself')}
                    </span>
                  }
                />
              ))}
            </ul>
          )}
          {rows === 0 ? (
            <section className="srh-card pad" style={{ textAlign: 'center', padding: '44px 20px' }}>
              <span className="srh-tile" style={{ marginBottom: 10 }}>
                <Icon name="circle-check" size={18} />
              </span>
              <h3 style={{ fontSize: 16, fontWeight: 700 }}>{t('hours.clear.title', 'Everything is clear.')}</h3>
              <p className="srh-mut" style={{ margin: '6px 0 16px' }}>
                {ready ? t('hours.clear.body', 'You can approve the week.') : t('hours.clear.nothing', 'No hours wait to be approved.')}
              </p>
              {toHours(true)}
            </section>
          ) : (
            <ul className="srh-card" aria-label={t('hours.clearUp.title', 'To clear up')}>
              {watched.map((tablet) => (
                <QuestionRow
                  key={`tablet ${tablet.id}`}
                  kind="tablet"
                  face={
                    <span className="srh-tile">
                      <Icon name="tablet" />
                    </span>
                  }
                  head={
                    <>
                      <b><bdi>{tablet.label}</bdi></b>
                      {tablet.since === null ? null : <> · {t('hours.since', 'since {when}', { when: say.moment(setUp.places.find((one) => one.id === tablet.placeId)!.zone, tablet.since, dayOfTablet(setUp, tablet)) })}</>}
                    </>
                  }
                  text={t('hours.tablet.alike', 'Many wrong PINs. Every tap there waits until a lead says it is fine again.')}
                  acts={
                    <div className="srh-acts">
                      <Btn tall onClick={() => void navigate({ to: TABLETS })}>
                        {t('hours.tablet.look', 'Look at the tablet')}
                      </Btn>
                    </div>
                  }
                />
              ))}
              {[...nameless].map(([key, presses]) => (
                <QuestionRow
                  key={`nameless ${key}`}
                  id={`nameless ${key}`}
                  kind="nameless"
                  face={
                    <span className="srh-tile">
                      <Icon name="tablet" />
                    </span>
                  }
                  head={
                    <b><bdi>{presses[0]!.tablet.label}</bdi></b>
                  }
                  text={
                    <>
                      {t('hours.nameless.text', '{count, plural, one {A tap without a name: the number is not known, or the person is not here any more. It does not count.} other {# taps without a name: the numbers are not known, or the people are not here any more. They do not count.}}', { count: presses.length })}{' '}
                      <span className="srh-mut">
                        {presses.slice(0, 6).map((one, index) => {
                          const zone = places.find((place) => place.id === one.placeId)!.zone;
                          return (
                            <span key={one.id}>
                              {index === 0 ? null : comma(t)}
                              {one.act === null ? t('hours.noted.tap', 'A tap') : actWord(t, one.act)} {say.moment(zone, one.saidAt, dayAt(zone, one.saidAt) ?? '')}
                            </span>
                          );
                        })}
                      </span>
                    </>
                  }
                  acts={
                    <div className="srh-acts">
                      <Btn tall disabled={busy !== null} onClick={() => void seen(`nameless ${key}`, presses)}>
                        {t('hours.nameless.seen', 'I have seen it')}
                      </Btn>
                    </div>
                  }
                />
              ))}
              {together.map(([key, bundle]) => (
                <QuestionRow
                  key={key}
                  kind="many"
                  face={
                    <span className="srh-tile">
                      <Icon name="tablet" />
                    </span>
                  }
                  head={
                    <>
                      <b><bdi>{bundle.tablet.label}</bdi></b> · {say.day(bundle.day)}
                    </>
                  }
                  text={
                    <>
                      {t('hours.many.text', '{count, plural, one {# tap, the PIN did not fit.} other {# taps, the PIN did not fit.}}', { count: bundle.presses.length })} <span className="srh-mut">{t('hours.noted.not', 'Not counted until you say.')}</span>
                    </>
                  }
                  acts={
                    <div className="srh-acts">
                      <Btn tall disabled={busy !== null} onClick={() => void closeAll(key, bundle.presses)}>
                        {t('hours.many.none', 'None of them counts')}
                      </Btn>
                      <Btn tall onClick={() => setApart((now) => new Set([...now, key]))}>
                        {t('hours.many.single', 'One by one …')}
                      </Btn>
                    </div>
                  }
                />
              ))}
              {groups === null
                ? open.map((question) => view(setUp, read, question))
                : groups.map(({ member, questions }, index) => {
                    const isOpen = folded[member.id] ?? index === 0;
                    return (
                      <li key={member.id} className="srh-group">
                        <button type="button" className="srh-fold" aria-expanded={isOpen} onClick={() => setFolded((now) => ({ ...now, [member.id]: !isOpen }))}>
                          <FaceOf setUp={setUp} member={member} />
                          <b className="srh-grow"><bdi>{member.name}</bdi></b>
                          <span>{t('hours.count', '{count, plural, one {# question} other {# questions}}', { count: questions.length })}</span>
                          <Icon name={isOpen ? 'chevron-up' : 'chevron-down'} size={17} />
                        </button>
                        {isOpen ? <ul className="srh-card srh-in" style={{ borderRadius: 0, borderWidth: '1px 0 0', boxShadow: 'none' }}>{questions.map((question) => view(setUp, read, question, true))}</ul> : null}
                      </li>
                    );
                  })}
            </ul>
          )}
          {(found?.still ?? []).length === 0 ? null : (
            <>
              <h2 className="srh-h2">{t('hours.still.title', 'Perhaps still at work')}</h2>
              <ul className="srh-card">
                {found!.still.map(({ key, member, place, stay, shift }) => (
                  <QuestionRow
                    key={key}
                    kind="still"
                    quiet
                    face={<FaceOf setUp={setUp} member={member} />}
                    head={
                      <>
                        <b><bdi>{member.name}</bdi></b> · {say.day(stay.day)}
                      </>
                    }
                    text={rich(t('hours.still.text', 'In {in}, no Out. Shift ended {end}. {who} may still be working.', { in: slot('in'), end: slot('end'), who: first(member.name) }), { in: <Num>{stay.inAt === null ? '' : clockAt(place.zone, stay.inAt)}</Num>, end: <Num>{clockAt(place.zone, shift.endsAt)}</Num> })}
                    acts={stay.askAt === null ? null : <span className="srh-mut">{t('hours.still.none', 'No question before {time}.', { time: clockAt(place.zone, stay.askAt) })}</span>}
                  />
                ))}
              </ul>
            </>
          )}
          {own.length === 0 ? null : (
            <>
              <h2 className="srh-h2">{t('hours.own.title', 'Waits for somebody else')}</h2>
              <ul className="srh-card">{own.map((question) => view(setUp, read, question))}</ul>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <PageFrame t={t} title={t('hours.clearUp.title', 'To clear up')} width="wide" loading={setUp === null || (setUp.places.length > 0 && read === null)} refused={setUp !== null && setUp.places.length === 0 && !setUp.reader.planner} error={read === null ? error : null} onRetry={retry} status={said} testId="staff-rota-clear-up">
      {setUp !== null && setUp.places.length === 0 ? <NoPlace t={t} /> : setUp === null || read === null ? null : content(setUp, read)}
    </PageFrame>
  );
}

const dayOfTablet = (setUp: SetUp, tablet: Tablet): string => dayAt(setUp.places.find((one) => one.id === tablet.placeId)?.zone ?? 'UTC', tablet.since ?? 0) ?? '';
