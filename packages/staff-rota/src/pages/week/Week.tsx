/**
 * THE WEEK. People down, days across, or by job. A cell takes a shift from a
 * template in two taps; a gap takes a person in two; a shift is moved by
 * dragging, by "Move to …", or with the arrow keys. What a rule would say
 * stands beside it, with its numbers, and stops nobody.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Warning } from '../../rules/index.ts';
import { addDays, dayBegins, weekOf } from '../../shared/time.ts';
import { GuideLink } from '../shared/guide.tsx';
import { useAccess, useLocaleTag, useNavigate, useSearch, type AddOnTranslate } from '../shared/host.ts';
import { kept, stop } from '../shared/marks.ts';
import { leaversIn } from '../shared/leaving.ts';
import { keepAway, takeAwayBack, type AwaySpan } from '../shared/away.ts';
import { NoPlace } from '../shared/NoPlace.tsx';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { SETTINGS, SHIFT_TEMPLATES, under, WEEK } from '../shared/paths.ts';
import { useLeavers } from '../shared/use-leavers.ts';
import { addShift, changeShift, copyWeek, dayOfMoment, draftOf, emptyWeek, noteOf, offerShift, passWarnings, saveNote, takeAway, type Draft, type Edit } from './acts.ts';
import { useBusy } from './busy.ts';
import { candidatesFor, differencesIn, gapsIn, isKnown, memberOf, warningsIn } from './check.ts';
import { todayAt, type Place, type PlaceWeek, type SetUp, type Shift, type WeekData } from './data.ts';
import { DayList, DayStrip } from './DayList.tsx';
import { Look } from './look.tsx';
import { Paper } from './Paper.tsx';
import { Pops, type Popped } from './Pops.tsx';
import { Banner, countGaps, Gaps, gapsWord, Icon, openWarnings, Over, StateChip, useWidth, Warnings, warningsWord, type Judgement } from './parts.tsx';
import { jobNameOf, type Target } from './rows.ts';
import { sayIn, span, warningText } from './say.ts';
import { ShiftPanel } from './Shift.tsx';
import { usePorts } from './use-ports.ts';
import { beside, useSigned, useWeek } from './use-week.ts';
import { onDay } from './when.ts';
import { WeekTable } from './WeekTable.tsx';

const EVERY = 'all';

interface Told {
  tone: 'info' | 'warn' | 'pos';
  icon: string;
  title: string;
  body: string;
  undo?: () => void;
}

const text = (value: unknown): string | undefined => (typeof value === 'string' && value !== '' ? value : typeof value === 'number' ? String(value) : undefined);
const isDay = (value: string | undefined): value is string => value !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(value);
/** Today on this device's calendar: only for which week to open. */
const today = (): string => {
  const now = new Date();
  return `${String(now.getFullYear())}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

const cellOf = (id: string): HTMLElement | null => [...document.querySelectorAll<HTMLElement>('[data-shift]')].find((one) => one.dataset['shift'] === id) ?? null;

export function Week({ t, shiftId }: { t: AddOnTranslate; shiftId?: string }): ReactNode {
  const ports = usePorts();
  const access = useAccess();
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const say = sayIn(t, useLocaleTag());
  const { signed, error: signedError, again } = useSigned();
  const [said, speak] = useSaid();
  const [measure, width] = useWidth();
  const [found, setFound] = useState<{ day: string; place: string } | 'gone' | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [popped, setPopped] = useState<Popped | null>(null);
  const [panel, setPanel] = useState<{ placeId: string; shiftId: string | null; start: Draft | null; ask?: boolean } | null>(null);
  const [moving, setMoving] = useState<Shift | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  const [lineOpen, setLineOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [paper, setPaper] = useState<{ people?: readonly string[] } | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [goOn, setGoOn] = useState<string | null>(null);
  const side = useRef<HTMLDivElement>(null);
  const closer = useRef<() => boolean>(() => true);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  // Opened from a message: the week of that shift, with the shift beside it.
  useEffect(() => {
    if (shiftId === undefined) return;
    let here = true;
    ports.get('shifts', shiftId).then(
      (row) => {
        if (!here) return;
        if (row === null) return setFound('gone');
        setFound({ day: String(row['day']).slice(0, 10), place: String(row['place_id']) });
        setPanel({ placeId: String(row['place_id']), shiftId, start: null });
      },
      () => here && setFound('gone'),
    );
    return () => {
      here = false;
    };
  }, [ports, shiftId]);

  const asked = text(search['week']);
  const waiting = shiftId !== undefined && found === null;
  const day = waiting ? null : isDay(asked) ? asked : found !== null && found !== 'gone' ? found.day : today();
  const placeAsked = text(search['place']) ?? (found !== null && found !== 'gone' ? found.place : undefined);
  const by = search['by'] === 'job' ? 'job' : 'person';
  const pick = useCallback(
    (setUp: SetUp): readonly Place[] => {
      if (placeAsked === EVERY && setUp.places.length > 1) return setUp.places;
      const one = setUp.places.find((place) => place.id === placeAsked) ?? setUp.places[0];
      return one === undefined ? [] : [one];
    },
    [placeAsked],
  );
  const read = useWeek(ports, signed?.userId ?? null, pick, day, placeAsked ?? '');
  const { setUp, data, error, retry } = read;
  const { busy, trouble, clear, run } = useBusy(t, read);
  // What was pressed is gone with its list: the keyboard goes on at the shift it was about.
  useEffect(() => {
    const there = goOn === null ? null : cellOf(goOn);
    if (there === null) return;
    setGoOn(null);
    const at = document.activeElement;
    if (at === null || at === document.body || !at.isConnected) there.focus({ preventScroll: true });
  }, [goOn, data]);

  const judged = useMemo((): readonly Judgement[] => (setUp === null || data === null ? [] : data.weeks.map((at) => ({ at, warnings: warningsIn({ setUp, data, at, now }) }))), [setUp, data, now]);
  // Whose last day is over has no place and no account here any more.
  const leavers = useMemo(() => (setUp === null || !setUp.reader.planner || setUp.places.length === 0 ? [] : leaversIn(setUp.members, todayAt(setUp.places[0]!, now))), [setUp, now]);
  useLeavers(leavers, retry);
  // "Copy last week" is no help in the very first one.
  const bare = judged.filter(({ at }) => at.shifts.length === 0).map(({ at }) => at.place.id).join(' ');
  const [first, setFirst] = useState<readonly string[]>([]);
  useEffect(() => {
    if (bare === '') return;
    let here = true;
    void Promise.all(bare.split(' ').map(async (id) => ((await ports.list('weeks', [{ column: 'place_id', op: 'eq', value: id }])).length === 0 ? [id] : []))).then(
      (found) => here && setFirst(found.flat()),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, [ports, bare]);
  const jobName = (id: string): string => setUp?.jobs.find((job) => job.id === id)?.name ?? '';
  const title = t('week.title', 'Week');
  const frame = { t, title, width: 'wide' as const, status: said, testId: 'staff-rota-week' };

  if (signedError !== null) return <PageFrame {...frame} error={signedError} onRetry={again} />;
  if (error !== null) return <PageFrame {...frame} error={error} onRetry={retry} />;
  if (setUp !== null && setUp.places.length === 0 && setUp.reader.planner)
    return (
      <PageFrame {...frame}>
        <NoPlace t={t} />
      </PageFrame>
    );
  if (setUp !== null && setUp.places.length === 0) return <PageFrame {...frame} refused />;
  if (setUp === null || day === null) return <PageFrame {...frame} loading />;

  const places = pick(setUp);
  const several = places.length > 1;
  // Stopped on the way: the empty week alone would not say that the people are still missing.
  const unfinished = setUp.reader.planner && setUp.settings['set_up'] !== 'done' && ((setUp.settings['set_up'] ?? '') !== '' || setUp.members.length === 0);
  const from = weekOf(day, places[0]!.starts);
  const phone = width < 620;
  const wide = width >= 1000;
  const over = (at: PlaceWeek): boolean => at.week?.state === 'past' || (at.week === null && dayBegins(at.place.zone, addDays(at.weekOf, 7)) <= now);
  const judgementOf = (placeId: string): Judgement | undefined => judged.find((one) => one.at.place.id === placeId);
  const unseen = new Set(judged.flatMap(({ at }) => (data === null ? [] : differencesIn(setUp, data, at).filter((one) => one.seen === false && one.after !== null).map((one) => one.shiftId))));
  const show = (search_: { week?: string; place?: string; by?: string }): void => {
    setPopped(null);
    setPanel(null);
    setMoving(null);
    setTold(null);
    clear();
    const place = search_.place ?? placeAsked;
    void navigate({ to: WEEK, search: { week: search_.week ?? from, ...(place === undefined ? {} : { place }), ...((search_.by ?? by) === 'job' ? { by: 'job' } : {}) } });
  };
  const closePop = (): void => {
    const anchor = popped?.anchor;
    setPopped(null);
    if (anchor?.isConnected === true) anchor.focus({ preventScroll: true });
  };
  const closePanel = (): void => {
    const id = panel?.shiftId;
    setPanel(null);
    clear();
    if (id !== null && id !== undefined) cellOf(id)?.focus({ preventScroll: true });
  };
  const openShift = (at: PlaceWeek, id: string, ask = false): void => {
    setPopped(null);
    // Another shift is open with a change nobody saved: it asks first.
    if (panel !== null && panel.shiftId !== id && !closer.current()) return;
    setTold(null);
    setPanel({ placeId: at.place.id, shiftId: id, start: null, ask });
  };
  const notTold = (): void => setTold({ tone: 'warn', icon: 'triangle-alert', title: t('week.untold.title', 'Saved, but the message could not be written.'), body: t('week.untold.body', 'Tell the person yourself.') });
  /** The first thing a change brings, said beside it. */
  const brings = (at: PlaceWeek, shift: Shift, memberId: string | null): string => {
    const one = data === null || memberId === null ? undefined : candidatesFor({ setUp, data, at, now }, shift).find((candidate) => candidate.member.id === memberId);
    const [warning] = one?.warnings ?? [];
    if (warning === undefined) return '';
    const away = data?.away.find((absence) => absence.memberId === memberId && absence.last >= shift.day);
    return warning.rule === 'away' && away !== undefined ? t('week.awayUntil', 'Away until {day}.', { day: say.day(away.last) }) : `${warningText(t, warning, jobName)}${stop(t)}`;
  };

  /* ── what is done ── */
  const add = async (at: PlaceWeek, draft: Draft, days: readonly string[]): Promise<boolean> => {
    let week = at.week;
    let last: string | null = null;
    const done = await run(async () => {
      let toldAll = true;
      for (const on of days) {
        const moved = on === draft.day ? draft : { ...draft, day: on, ...onDay({ zone: at.place.zone, ...draft }, on) };
        const saved = await addShift(ports, at.place, at.weekOf, week, moved);
        week ??= { id: saved.shift.weekId, placeId: at.place.id, weekOf: at.weekOf, state: 'draft', publishedAt: null, publishedBy: null, known: [], sent: null };
        toldAll &&= saved.told;
        last = saved.shift.id;
      }
      if (!toldAll) notTold();
    });
    if (done) speak(t('week.said.added', '{count, plural, one {Shift added} other {# shifts added}}', { count: days.length }));
    if (done && panel === null && last !== null) setGoOn(last);
    if (done && panel !== null && last !== null) setPanel({ placeId: at.place.id, shiftId: last, start: null });
    return done;
  };
  const change = (at: PlaceWeek, shift: Shift, edit: Edit): Promise<boolean> =>
    run(async () => {
      if (at.week === null) return;
      const { told: written } = await changeShift(ports, at.week, shift, edit, data?.notes ?? []);
      if (!written) notTold();
      speak(t('week.said.saved', 'Saved'));
    }).then((done) => (setGoOn(shift.id), done));
  const move = (at: PlaceWeek, shift: Shift, target: Target, on: string): void => {
    setMoving(null);
    setTold(null);
    const edit: Edit = { ...(target.memberId === undefined || target.memberId === shift.memberId ? {} : { memberId: target.memberId }), ...(target.jobId === undefined || target.jobId === shift.jobId ? {} : { jobId: target.jobId }), ...(on === shift.day ? {} : { day: on, ...onDay(shift, on) }) };
    if (Object.keys(edit).length === 0) return;
    const after: Shift = { ...shift, ...edit };
    const said_ = brings(at, after, after.memberId);
    const name = memberOf(setUp, after.memberId)?.name;
    const place = name === undefined ? t('week.moved.open', 'Open on {day}.', { day: say.day(on) }) : t('week.moved.to', 'Moved to {name}, {day}.', { name, day: say.day(on) });
    void change(at, shift, edit).then((done) => {
      if (!done) return;
      const back = Object.fromEntries((Object.keys(edit) as (keyof Edit)[]).map((name_) => [name_, draftOf(shift)[name_]])) as Edit;
      const state = at.week?.state === 'draft' ? 'draft' : after.memberId === null ? 'open' : 'assigned';
      setTold({ tone: said_ === '' ? 'info' : 'warn', icon: said_ === '' ? 'arrow-left-right' : 'triangle-alert', title: place, body: said_, undo: () => (setTold(null), void change(at, { ...after, state }, back)) });
      speak(`${place} ${said_}`);
    });
  };
  const remove = (at: PlaceWeek, shift: Shift): void => {
    setPopped(null);
    void run(async () => {
      if (at.week === null) return;
      const { told: written } = await takeAway(ports, at.week, shift);
      setPanel(null);
      const name = memberOf(setUp, shift.memberId)?.name;
      const what = name === undefined ? t('week.gone.open', 'Taken away: {day}, {span}.', { day: say.day(shift.day), span: span(shift) }) : t('week.gone.name', 'Taken away: {name}, {day}, {span}.', { name, day: say.day(shift.day), span: span(shift) });
      if (!written) notTold();
      else setTold({ tone: 'info', icon: 'trash-2', title: what, body: '', ...(shift.state === 'draft' ? { undo: () => (setTold(null), void add(at, draftOf(shift), [shift.day])) } : {}) });
      speak(what);
    });
  };
  const know = (at: PlaceWeek, warning: Warning): void =>
    void run(async () => {
      if (at.week === null) return;
      await passWarnings(ports, at.week, [warning.key], setUp.reader.userId, Date.now());
      speak(t('week.said.known', 'Noted'));
    });
  const everywhere = (memberId: string): readonly string[] => {
    const personId = memberOf(setUp, memberId)?.personId;
    return setUp.members.filter((one) => one.personId === personId && one.active).map((one) => one.id);
  };
  const keepAwayOf = (memberId: string, span_: AwaySpan): void => {
    closePop();
    void run(async () => {
      await keepAway(ports, everywhere(memberId), span_);
      speak(t('week.said.saved', 'Saved'));
    });
  };
  const awayBack = (memberId: string, absence: WeekData['away'][number]): void => {
    closePop();
    const same = (one: WeekData['away'][number]): boolean => one.byHand && one.personId === absence.personId && one.first === absence.first && one.last === absence.last && one.from === absence.from && one.to === absence.to;
    void run(async () => {
      await takeAwayBack(ports, (data?.away ?? []).filter((one) => one.id === absence.id || same(one)).map((one) => one.id));
      speak(t('week.said.awayBack', '{name} is not away.', { name: memberOf(setUp, memberId)?.name ?? '' }));
    });
  };
  const copy = (at: PlaceWeek, source: string): void => {
    setPopped(null);
    setTold(null);
    setProgress(t('week.copying', 'Copying …'));
    void run(async () => {
      const copied = await copyWeek(ports, setUp, at.place, source, at.weekOf, at.week);
      if (copied === null) return setTold({ tone: 'info', icon: 'calendar', title: t('week.copied.none', 'There are no shifts in {week}.', { week: say.week(source) }), body: '' });
      const what = t('week.copied', '{count, plural, one {# shift copied from {week}.} other {# shifts copied from {week}.}}', { count: copied.shifts.length, week: say.week(source) });
      setTold({
        tone: copied.left.length > 0 ? 'warn' : 'pos',
        icon: copied.left.length > 0 ? 'triangle-alert' : 'copy',
        title: what,
        body: copied.left.length === 0 ? '' : t('week.copied.left', 'Open now, because they do not work here any more: {names}', { names: say.list(copied.left) }),
        undo: () => {
          setTold(null);
          setProgress(t('week.emptying', 'Taking it back …'));
          void run(() => emptyWeek(ports, at.place, copied, (done) => setProgress(t('week.emptying.at', 'Taking it back: {done} of {of}', { done, of: copied.shifts.length })))).finally(() => setProgress(null));
        },
      });
      speak(what);
    }).finally(() => setProgress(null));
  };

  /* ── what is shown ── */
  const warningCount = openWarnings(judged);
  const gapCount = countGaps(judged);
  const anyWarnings = judged.some(({ warnings }) => warnings.length > 0);
  const drafts = judged.filter(({ at }) => at.week?.state === 'draft' && at.shifts.length > 0);
  const changed = judged.flatMap(({ at }) => (data === null ? [] : differencesIn(setUp, data, at).map((one) => ({ at, one }))));
  const summary = say.join(warningCount > 0 ? warningsWord(t, warningCount) : '', gapCount > 0 ? gapsWord(t, gapCount) : '');
  const states = [...new Set(judged.map(({ at }) => (over(at) ? 'past' : (at.week?.state ?? 'draft'))))];
  const everyWord = setUp.places.length === 2 ? t('week.both', 'Both places') : t('week.every', 'All places');
  const theDay = picked !== null && picked >= from && picked <= addDays(from, 6) ? picked : todayAt(places[0]!, now) >= from && todayAt(places[0]!, now) <= addDays(from, 6) ? todayAt(places[0]!, now) : from;

  const goTo = (at: PlaceWeek, id: string | undefined): void => {
    const shift = at.shifts.find((one) => one.id === id);
    if (shift === undefined) return;
    setPicked(shift.day);
    if (moving === null) openShift(at, shift.id);
  };
  const list = (
    <Warnings t={t} say={say} setUp={setUp} judged={judged} onKnow={know} onGo={(warning) => judged.forEach(({ at, warnings }) => (warnings.includes(warning) ? goTo(at, warning.shiftIds.filter((id) => at.shifts.some((shift) => shift.id === id)).at(-1)) : undefined))} />
  );
  const gapList = <Gaps t={t} say={say} setUp={setUp} judged={judged} onGo={(shift) => judged.forEach(({ at }) => goTo(at, at.shifts.find((one) => one.id === shift.id)?.id))} />;

  const opened = panel === null ? undefined : judgementOf(panel.placeId);
  const openedShift = opened?.at.shifts.find((one) => one.id === panel?.shiftId) ?? null;
  const panelShown = panel !== null && opened !== undefined && !over(opened.at) && (openedShift !== null ? openedShift.state !== 'cancelled' : panel.start !== null);
  const panelNode = panelShown && data !== null && (
    <ShiftPanel
      key={`${panel.shiftId ?? 'new'} ${String(panel.ask ?? false)}`}
      ports={ports}
      t={t}
      say={say}
      setUp={setUp}
      data={data}
      at={opened.at}
      now={now}
      shift={openedShift}
      start={openedShift === null ? panel.start! : draftOf(openedShift)}
      warnings={opened.warnings}
      unseen={openedShift !== null && unseen.has(openedShift.id)}
      busy={busy}
      onAdd={(draft) => add(opened.at, draft, [draft.day])}
      onChange={(shift, edit) => change(opened.at, shift, edit)}
      onOffer={(shift) => {
        if (shift === null) return;
        if (opened.at.week?.state === 'draft') {
          closePanel();
          setTold({ tone: 'info', icon: 'megaphone', title: t('week.offer.later', 'It stays open, and is offered when you publish.'), body: '' });
        } else
          void run(async () => {
            if (shift.memberId !== null) await changeShift(ports, opened.at.week!, shift, { memberId: null });
            else await offerShift(ports, opened.at.week!, shift);
            setPanel(null);
            setTold({ tone: 'pos', icon: 'megaphone', title: t('week.offer.now', 'It is offered to everybody who can take it.'), body: '' });
          });
      }}
      onTakeAway={(shift) => remove(opened.at, shift)}
      onNote={(shift, forWhom, words) =>
        run(async () => {
          await saveNote(ports, shift, forWhom, words, noteOf(data.notes, shift, forWhom));
          speak(t('week.said.saved', 'Saved'));
        })
      }
      onKnow={(warning) => know(opened.at, warning)}
      onPrint={(memberId) => setPaper({ people: [memberId] })}
      onClose={closePanel}
      closer={closer}
      ask={panel.ask ?? false}
    />
  );
  const trouble_ = trouble === null ? null : (
    <Banner
      tone="danger"
      icon="circle-x"
      alert
      title={trouble.title}
      action={
        <button type="button" className="srw-do" onClick={clear}>
          {t('week.ok', 'All right')}
        </button>
      }
    >
      {trouble.body}
    </Banner>
  );

  const popNode = popped !== null && data !== null && (
    <Pops
      key={`${popped.kind} ${'shiftId' in popped ? popped.shiftId : popped.kind === 'add' ? popped.day + JSON.stringify(popped.target) : popped.kind === 'away' ? popped.day + popped.memberId : ''}`}
      t={t}
      say={say}
      ports={ports}
      setUp={setUp}
      data={data}
      judged={judged}
      one={popped}
      from={from}
      now={now}
      phone={phone}
      busy={busy}
      templatesTo={access.canCreate('shift_templates') ? () => void navigate({ to: SHIFT_TEMPLATES }) : null}
      over={over}
      onClose={closePop}
      onNext={setPopped}
      onPublish={(at) => void navigate({ to: under(WEEK, 'publish', at.week!.id) })}
      onCopy={copy}
      onAdd={(at, draft, days) => void add(at, draft, days)}
      onOther={(at, start) => {
        setPopped(null);
        if (panel !== null && !closer.current()) return;
        setTold(null);
        setPanel({ placeId: at.place.id, shiftId: null, start });
      }}
      onOpen={openShift}
      onMove={move}
      onRemove={remove}
      onAway={setUp.reader.planner ? keepAwayOf : null}
      onAwayBack={awayBack}
      onLift={(shift) => {
        closePop();
        setTold(null);
        setPanel(null);
        setMoving(shift);
        speak(t('week.moving.said', 'Moving. Choose a cell with the arrow keys and press Enter. Esc leaves it where it is.'));
      }}
    />
  );

  const empty = (at: PlaceWeek): ReactNode =>
    at.shifts.length > 0 || over(at) ? null : (
      <div className="srw-card srw-empty" data-part="empty-week">
        <span className="tile">
          <Icon name="calendar-days" size={18} />
        </span>
        <div className="grow">
          <b>{t('week.empty.title', 'Nothing planned yet.')}</b>
          <p>{first.includes(at.place.id) ? (phone ? t('week.first.phone', 'Start with the first shift: choose a day and a person.') : t('week.first.body', 'Start with the first shift: click a cell.')) : phone ? t('week.empty.phone', 'Copy last week, or start with the first shift: choose a day and a person.') : t('week.empty.body', 'Copy last week, or start with the first shift: click a cell.')}</p>
        </div>
        {first.includes(at.place.id) ? null : (
          <>
            <button type="button" className="srw-link" disabled={busy} onClick={(event) => setPopped({ kind: 'copy', placeId: at.place.id, anchor: event.currentTarget })}>
              {t('week.copy.other', 'Copy another week …')}
            </button>
            <button type="button" className="srw-btn main" disabled={busy} onClick={() => copy(at, addDays(at.weekOf, -7))}>
              <Icon name="copy" /> {progress ?? t('week.copy', 'Copy last week')}
            </button>
          </>
        )}
      </div>
    );

  const tableProps = (one: Judgement) => ({ t, say, setUp, data: data!, at: one.at, warnings: one.warnings, unseen, named: several, locked: over(one.at), now, opened: panel?.shiftId ?? ('shiftId' in (popped ?? {}) ? (popped as { shiftId: string }).shiftId : null), moving, onShift: (at: PlaceWeek, shift: Shift, anchor: HTMLElement) => setPopped({ kind: shift.memberId === null && shift.state !== 'cancelled' ? 'gap' : 'shift', placeId: at.place.id, shiftId: shift.id, anchor }), onAdd: (at: PlaceWeek, target: Target, on: string, anchor: HTMLElement) => setPopped({ kind: 'add', placeId: at.place.id, target, day: on, anchor }), onMove: move });

  return (
    <PageFrame {...frame}>
      <Look />
      <div
        ref={measure}
        className="srw"
        aria-busy={busy}
        onKeyDown={(event) => {
          if (event.key !== 'Escape' || moving === null) return;
          setMoving(null);
          speak(t('week.moving.stopped', 'It stays where it was.'));
        }}
      >
        <div className="srw-head">
          <div className="srw-group" style={{ gap: 2 }}>
            <button type="button" className="srw-icon" aria-label={t('week.before', 'Week before')} onClick={() => show({ week: beside(from, -1) })}>
              <Icon name="chevron-left" />
            </button>
            <h2 aria-live="polite">{say.week(from)}</h2>
            <button type="button" className="srw-icon" aria-label={t('week.after', 'Week after')} onClick={() => show({ week: beside(from, 1) })}>
              <Icon name="chevron-right" />
            </button>
          </div>
          {states.length === 1 ? <StateChip t={t} state={states[0]!} /> : null}
          {setUp.places.length > 1 ? (
            <select className="srw-in" style={{ width: 'auto', maxWidth: 200, fontWeight: 600, paddingInlineEnd: 26 }} aria-label={t('week.place', 'Place')} value={several ? EVERY : places[0]!.id} onChange={(event) => show({ place: event.target.value })}>
              {setUp.places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.name}
                </option>
              ))}
              <option value={EVERY}>{everyWord}</option>
            </select>
          ) : (
            <span className="srw-place">
              <Icon name="store" size={15} /> <bdi>{places[0]!.name}</bdi>
            </span>
          )}
          <div className="srw-group srw-push">
            {phone ? null : (
              <div className="srw-group" role="group" aria-label={t('week.by', 'Show the week')} style={{ gap: 0, border: '1px solid var(--border-strong)', borderRadius: 10, overflow: 'hidden', background: 'var(--surface)' }}>
                {(['person', 'job'] as const).map((one) => (
                  <button key={one} type="button" className="srw-do" aria-pressed={by === one} style={{ borderRadius: 0, minHeight: 36, padding: '0 12px', ...(by === one ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : {}) }} onClick={() => (by === one ? undefined : show({ by: one }))}>
                    {one === 'person' ? t('week.byPerson', 'By person') : t('week.byJob', 'By job')}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="srw-btn low" style={{ width: 38, padding: 0 }} aria-label={t('week.print', 'Print for the wall')} title={t('week.print', 'Print for the wall')} disabled={judged.every(({ at }) => at.shifts.length === 0)} onClick={() => setPaper({})}>
              <Icon name="printer" />
            </button>
            {summary !== '' && wide && !panelShown ? (
              <button type="button" className="srw-link" onClick={() => side.current?.focus()}>
                {summary}
              </button>
            ) : null}
            {changed.length > 0 && drafts.length === 0 ? (
              <button type="button" className="srw-link" onClick={() => void navigate({ to: under(WEEK, 'publish', changed[0]!.at.week!.id) })}>
                {t('week.changes', '{count, plural, one {# change} other {# changes}}', { count: changed.length })}
              </button>
            ) : null}
            {drafts.length === 0 ? null : (
              <button type="button" className="srw-btn main low" onClick={(event) => (drafts.length === 1 ? void navigate({ to: under(WEEK, 'publish', drafts[0]!.at.week!.id) }) : setPopped({ kind: 'publish', anchor: event.currentTarget }))}>
                <Icon name="send" size={15} /> {t('week.publish', 'Publish')}
              </button>
            )}
          </div>
        </div>

        {unfinished ? (
          <Banner
            icon="list-checks"
            title={t('week.unfinished.title', 'Setting up is not finished.')}
            action={
              <button type="button" className="srw-btn" onClick={() => void navigate({ to: under(SETTINGS, 'first-run') })}>
                {t('week.unfinished.do', 'Go on')}
              </button>
            }
          >
            {t('week.unfinished.body', 'You go on where you stopped.')}
          </Banner>
        ) : null}
        {found === 'gone' ? <Banner tone="info" icon="info">{t('week.shiftGone', 'This shift is not there any more.')}</Banner> : null}
        {trouble_}
        {moving === null ? null : (
          <Banner
            tone="info"
            icon="arrow-left-right"
            title={t('week.moving.title', 'Moving {name}, {day}, {span}.', { name: memberOf(setUp, moving.memberId)?.name ?? t('week.open', 'Open'), day: say.day(moving.day), span: span(moving) })}
            action={
              <button type="button" className="srw-do" onClick={() => setMoving(null)}>
                {t('week.moving.stop', 'Stop')}
              </button>
            }
          >
            {phone ? t('week.moving.phone', 'Choose a day, then a person.') : t('week.moving.body', 'Choose a cell, or go with the arrow keys and press Enter. Esc leaves it where it is.')}
          </Banner>
        )}
        {told === null ? null : (
          <Banner
            tone={told.tone}
            icon={told.icon}
            title={told.title}
            action={
              <span className="srw-group" style={{ gap: 0 }}>
                {told.undo === undefined ? null : (
                  <button type="button" className="srw-do" disabled={busy} onClick={told.undo}>
                    <Icon name="undo-2" size={15} /> {t('week.undo', 'Undo')}
                  </button>
                )}
                <button type="button" className="srw-do" aria-label={t('week.close', 'Close')} onClick={() => setTold(null)}>
                  <Icon name="x" size={15} />
                </button>
              </span>
            }
          >
            {told.body}
          </Banner>
        )}
        {progress !== null && judged.some(({ at }) => at.shifts.length > 0) ? <Banner tone="info" icon="loader">{progress}</Banner> : null}
        {states.length === 1 && states[0] === 'past' ? <Banner tone="info" icon="lock">{t('week.past', 'This week is over. It stays as it was; only hours can still be corrected.')}</Banner> : null}
        {changed.filter(({ one }) => one.seen === false).slice(0, 3).map(({ at, one }) => {
          const name = memberOf(setUp, one.memberId)?.name ?? '';
          const zone = at.place.zone;
          const before = one.before === null ? null : span({ zone, startsAt: one.before.from, endsAt: one.before.to });
          return (
            <Banner key={`${one.shiftId} ${one.memberId}`} tone="info" icon="eye-off">
              {one.after === null
                ? t('week.unseen.gone', '{name} has not seen yet that this shift is not theirs any more: {day}, {before}.', { name, day: say.day(dayOfMoment(at.place, one.before!.from)), before: before! })
                : before === null
                  ? t('week.unseen.new', '{name} has not seen the new shift on {day} yet: {after}.', { name, day: say.day(one.after.day), after: span(one.after) })
                  : t('week.unseen.changed', '{name} has not seen the change on {day} yet: {after} instead of {before}.', { name, day: say.day(one.after.day), after: span(one.after), before })}
            </Banner>
          );
        })}

        {data === null ? (
          <p role="status" className="srw-sub">
            {t('shared.loading', 'Loading')}
          </p>
        ) : (
          <>
            {!wide && summary !== '' ? (
              <div className="srw-card line">
                <div className="srw-line" style={{ marginBottom: 0 }}>
                  <div className="grow">
                    {warningCount === 0 ? null : (
                      <div className="srw-warn">
                        <Icon name="triangle-alert" size={14} />
                        <span>
                          <b>{t('week.line.warnings', '{warnings}:', { warnings: warningsWord(t, warningCount) })}</b>{' '}
                          {judged.flatMap(({ at, warnings }) => warnings.filter((one) => !isKnown(at, one)).map((one) => [kept(setUp.members.find((other) => other.personId === one.personId)?.name ?? ''), say.short(one.until)].filter((part) => part !== '').join(' '))).slice(0, 4).join(' · ')}
                        </span>
                      </div>
                    )}
                    {gapCount === 0 ? null : (
                      <div className="srw-warn gap">
                        <Icon name="circle-dashed" size={14} />
                        <span>
                          <b>{t('week.line.warnings', '{warnings}:', { warnings: gapsWord(t, gapCount) })}</b> {judged.flatMap(({ at }) => gapsIn(at).map((shift) => `${say.short(shift.day)} ${kept(jobNameOf(setUp, shift))}`.trim())).slice(0, 4).join(' · ')}
                        </span>
                      </div>
                    )}
                  </div>
                  <button type="button" className="srw-do" aria-expanded={lineOpen} onClick={() => setLineOpen(!lineOpen)}>
                    {lineOpen ? t('week.hide', 'Hide') : t('week.show', 'Show')} <Icon name={lineOpen ? 'chevron-up' : 'chevron-down'} size={15} />
                  </button>
                </div>
                {lineOpen ? (
                  <div className="srw-open">
                    <div>{list}</div>
                    <div>{gapList}</div>
                  </div>
                ) : null}
              </div>
            ) : null}
            {phone ? <DayStrip t={t} say={say} now={now} list={judged} day={theDay} onDay={setPicked} /> : null}
            <div className="srw-cols">
              <div className="srw-main">
                {judged.map((one) => (
                  <div key={one.at.place.id} style={{ position: 'relative' }}>
                    {phone ? (
                      <>
                        {empty(one.at)}
                        <DayList {...tableProps(one)} day={theDay} />
                      </>
                    ) : (
                      <>
                        {empty(one.at)}
                        <WeekTable {...tableProps(one)} by={by} narrow={!wide || panelShown} />
                      </>
                    )}
                  </div>
                ))}
              </div>
              {wide && panelShown ? (
                <aside className="srw-side wide srw-card" aria-label={t('week.shift.title', 'Shift')}>
                  {panelNode}
                </aside>
              ) : wide && (anyWarnings || gapCount > 0) ? (
                <aside ref={side} tabIndex={-1} className="srw-side srw-card srw-pad" aria-label={t('week.side', 'Warnings and gaps')}>
                  {anyWarnings ? (
                    <>
                      <h3>{warningsWord(t, judged.reduce((sum, { warnings }) => sum + warnings.length, 0))}</h3>
                      {list}
                    </>
                  ) : null}
                  {anyWarnings && gapCount > 0 ? <hr className="srw-rule" /> : null}
                  {gapCount > 0 ? (
                    <>
                      <h3>{gapsWord(t, gapCount)}</h3>
                      {gapList}
                    </>
                  ) : null}
                </aside>
              ) : null}
            </div>
          </>
        )}
        <GuideLink t={t} guide="office" />
        {!wide && panelShown ? (
          <Over title={t('week.shift.title', 'Shift')} closeLabel={t('week.close', 'Close')} onClose={() => closer.current()}>
            {trouble_}
            {panelNode}
          </Over>
        ) : null}
        {popNode}
      </div>
      {paper === null || data === null ? null : <Paper t={t} say={say} setUp={setUp} weeks={data.weeks} {...(paper.people === undefined ? {} : { people: paper.people })} now={now} onDone={() => setPaper(null)} />}
    </PageFrame>
  );
}
