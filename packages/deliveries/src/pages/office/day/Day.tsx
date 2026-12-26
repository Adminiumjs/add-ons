/** The day board: what waits on one side, the day's rounds on the other. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import { NO_LAW, nextOpen, shutOn } from '../../../shared/days.ts';
import { GuideLink } from '../../shared/guide.tsx';
import { useAccess, type AddOnTranslate } from '../../shared/host.ts';
import { joined, sentences } from '../../shared/marks.ts';
import { roundName as called } from '../../shared/names.ts';
import * as acts from '../common/acts.ts';
import { DayBox } from '../common/DayBox.tsx';
import { loadDay, loadStopsOf } from '../common/load.ts';
import { Look } from '../common/look.tsx';
import { shutWords } from '../common/Heeds.tsx';
import { Btn, Dot, Done, Empty, Icon, IconBtn, isTouch, Note, Over, PickRow, Refused, RunChip, useSize, Waiting } from '../common/parts.tsx';
import { rides, type Round, type Stop } from '../common/rows.ts';
import { driverName, firstName, nameOf, useSay } from '../common/say.ts';
import { addDays, dayAt, isDay, timeAt } from '../common/time.ts';
import { refusedWords, useBusy, useLateLinks, useOffice, usePlaces } from '../common/use-office.ts';
import { usePorts } from '../common/use-ports.ts';
import { dayPath, importPath, roundPath, setupPath, useGo } from '../common/where.ts';
import { NewStop } from './NewStop.tsx';
import { RoundColumn } from './RoundColumn.tsx';
import { DRAGGED, WaitingList } from './WaitingList.tsx';

/** In the morning the day itself is put together, after noon the next one. */
const firstDay = (zone: string, now: number): string => (timeAt(zone, now) < '12:00' ? dayAt(zone, now) : addDays(dayAt(zone, now), 1));

interface Put {
  round: Round;
  stops: readonly Stop[];
}

export function DayBoard({ t, asked }: { t: AddOnTranslate; asked: string | undefined }): ReactNode {
  const say = useSay();
  const go = useGo();
  const ports = usePorts();
  const access = useAccess();
  const [said, tell] = useSaid();
  const [box, size] = useSize();
  const today = dayAt(say.zone, Date.now());
  const [day, setDay] = useState(() => (isDay(asked) ? asked : firstDay(say.zone, Date.now())));
  useEffect(() => {
    if (isDay(asked)) setDay(asked);
  }, [asked]);
  const read = useOffice(ports, `${day} ${today}`, (at) => loadDay(at, day, today));
  const { shop, data } = read;
  const { busy, trouble, clear, run } = useBusy(t, read);
  useLateLinks(ports);
  usePlaces(ports, useMemo(() => (data === null ? undefined : [...data.waiting, ...data.stops]), [data]), read.reload);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [chosen, setChosen] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [typing, setTyping] = useState(false);
  const [moving, setMoving] = useState<readonly string[] | null>(null);
  const [done, setDone] = useState<{ words: string; more?: string; put?: Put } | null>(null);
  const [missed, setMissed] = useState<{ title: string; body: string } | null>(null);

  // A tick on a stop that is gone from the list is no tick.
  const waiting = data?.waiting;
  useEffect(() => {
    if (waiting === undefined) return;
    setTicked((now) => {
      const left = [...now].filter((id) => waiting.some((one) => one.id === id));
      return left.length === now.size ? now : new Set(left);
    });
  }, [waiting]);
  useEffect(() => {
    setDone(null);
    setMissed(null);
    setChosen(null);
  }, [day]);

  const names = useMemo(() => {
    const out = new Map<string, string>();
    for (const one of [...(data?.rounds ?? []), ...(data?.now ?? [])]) out.set(one.id, called(t, one));
    return out;
  }, [data, t]);
  const roundName = (round: Round): string => names.get(round.id) ?? called(t, round);

  const title = t('day.title', 'Day board');
  const frame = { t, title, status: said, width: 'wide' as const, testId: 'deliveries-day' };
  if (read.error !== null) return <PageFrame {...frame} error={read.error} onRetry={read.retry} />;

  const at = { zone: say.zone, now: Date.now() };
  const rounds = data?.rounds ?? [];
  const taking = rounds.filter((one) => one.state === 'planning' || one.state === 'ready' || one.state === 'out');
  const shut = shop === null ? null : shutOn(shop.law, day);
  const open = shut === null || shop === null ? null : nextOpen(shop.law, day);
  const lacks =
    shop === null
      ? []
      : [
          ...(shop.vans.some((one) => one.active) ? [] : [t('day.lack.van', 'a van')]),
          ...(shop.drivers.some((one) => one.active) ? [] : [t('day.lack.driver', 'a driver who can sign in')]),
          ...(shop.depots.some((one) => one.active) ? [] : [t('day.lack.depot', 'the place your vans leave from')]),
        ];
  const target = taking.find((one) => one.id === chosen) ?? taking.find((one) => one.state === 'planning') ?? taking[0] ?? null;
  const onRound = (round: Round): Stop[] => (data?.stops ?? []).filter((one) => one.runId === round.id);

  const put = (ids: readonly string[], into: Round | null): void => {
    if (data === null || shop === null) return;
    const stops = ids.flatMap((id) => [...data.waiting, ...data.stops].filter((one) => one.id === id && one.runId !== (into?.id ?? '')));
    if (stops.length === 0) return;
    setMenu(false);
    setDrawer(false);
    setDone(null);
    setMissed(null);
    void run(async () => {
      const round = into ?? (await acts.newRound(ports, shop, [...data.rounds, ...data.now], day, '', acts.startOf(day, today, at)));
      const result = await acts.putStops(ports, round, onRound(round), stops, at);
      const name = roundName(round);
      setChosen(round.id);
      setTicked(new Set(result.missed.map((one) => one.stop.id)));
      if (result.on.length > 0) {
        const words = t('day.put.done', '{count, plural, one {# stop is on “{round}”.} other {# stops are on “{round}”.}}', { count: result.on.length, round: name });
        const driver = driverName(shop, round.driverId);
        const more = round.state === 'planning' ? t('day.put.end', '{count, plural, one {It stands at its end.} other {They stand at its end.}}', { count: result.on.length }) : driver === null ? undefined : t('day.put.phone', '{count, plural, one {It is on {name}’s phone now.} other {They are on {name}’s phone now.}}', { count: result.on.length, name: firstName(driver) });
        setDone({ words, ...(more === undefined ? {} : { more }), ...(round.state === 'out' || result.on.some((one) => one.state !== 'waiting') ? {} : { put: { round, stops: result.on } }) });
        tell(words);
      }
      if (result.missed.length > 0) {
        const now = (await Promise.all(result.missed.slice(0, 5).map((one) => ports.get('stops', one.stop.id)))).map((row) => (row === null ? null : String(row['run_id'] ?? '')));
        const first = result.missed[0]!;
        const elsewhere = now[0] !== null && now[0] !== '' && now[0] !== round.id ? now[0] : null;
        const place = elsewhere === null ? null : (names.get(elsewhere) ?? null);
        setMissed({
          title: t('day.missed', '{count, plural, one {{name} was not put on “{round}”.} other {# stops were not put on “{round}”.}}', { count: result.missed.length, name: nameOf(t, first.stop), round: name }),
          body: acts.movedOn(first.error)
            ? place === null
              ? t('day.missed.gone', 'Somebody else changed it a moment ago. What is still here is still ticked.')
              : t('day.missed.other', 'Somebody else put it on “{round}” a moment ago. What is still here is still ticked.', { round: place })
            : refusedWords(t, first.error),
        });
      }
    });
  };
  const takeOff = (ids: readonly string[]): void => {
    if (data === null) return;
    const stops = data.stops.filter((one) => ids.includes(one.id) && acts.mayComeOff(one, rounds.find((round) => round.id === one.runId) ?? null));
    if (stops.length > 0) void run(async () => void (await acts.takeStopsOff(ports, stops)));
  };
  const undo = (what: Put): void => {
    setDone(null);
    void run(async () => {
      await acts.undoPut(ports, what.stops);
      setTicked(new Set(what.stops.map((one) => one.id)));
    });
  };
  const make = (): void => {
    if (data === null || shop === null) return;
    void run(async () => {
      const round = await acts.newRound(ports, shop, [...data.rounds, ...data.now], day, '', acts.startOf(day, today, at));
      setChosen(round.id);
      tell(t('day.made', '“{round}” is there.', { round: roundName(round) }));
    });
  };
  // One round has one copy on a day; one whose copy broke off is offered again, and gone on with.
  const before = acts.toCopy(data?.before ?? [], data?.rounds ?? [], day);
  const goesOn = (data?.rounds ?? []).some((round) => round.copying && round.state === 'planning');
  const copy = (): void => {
    if (data === null || shop === null) return;
    void run(async () => {
      const last = await loadStopsOf(ports, before);
      const made = await acts.copyRounds(ports, shop, before, last, data.waiting, [...data.rounds, ...data.now], day, at);
      const count = made.matched + made.made;
      setDone({ words: t('day.copied', '{count, plural, one {# round is copied.} other {# rounds are copied.}}', { count: made.rounds.length }), more: t('day.copied.stops', '{count, plural, =0 {No order for the same doors waits yet.} one {# stop for the same door is on it.} other {# stops for the same doors are on them.}}', { count }) });
    });
  };
  const show = (next: string): void => {
    setDay(next);
    go(dayPath(next), true);
  };

  const copyWords = goesOn ? t('day.copy.goOn', 'Go on copying') : t('day.copy', '{count, plural, one {Copy last {weekday}’s round} other {Copy last {weekday}’s rounds}}', { count: before.length, weekday: say.weekday(day) });
  const actions = (
    <div className="dvo-row" style={{ gap: size === 'narrow' ? 6 : 10, flexShrink: 0 }}>
      <Look />
      {before.length === 0 || shop === null ? null : size === 'wide' ? (
        <Btn icon="copy" disabled={busy} onClick={copy}>
          {copyWords}
        </Btn>
      ) : (
        <IconBtn icon="copy" label={copyWords} disabled={busy} onClick={copy} />
      )}
      {size !== 'wide' ? (
        <IconBtn icon="map-pin-plus" label={t('day.stop.title', 'New stop')} onClick={() => setTyping(true)} />
      ) : (
        <Btn icon="map-pin-plus" onClick={() => setTyping(true)}>
          {t('day.stop.title', 'New stop')}
        </Btn>
      )}
      {size === 'narrow' ? (
        <IconBtn look="p" icon="plus" label={t('day.newRound', 'New round')} disabled={busy || shop === null} onClick={make} />
      ) : (
        <Btn look="p" icon="plus" disabled={busy || shop === null} onClick={make}>
          {t('day.newRound', 'New round')}
        </Btn>
      )}
    </div>
  );

  const list = (inDrawer: boolean): ReactNode =>
    data === null ? null : (
      <WaitingList
        t={t}
        say={say}
        ports={ports}
        day={day}
        stops={data.waiting}
        rounds={taking}
        roundName={roundName}
        ticked={ticked}
        onTick={setTicked}
        target={target}
        busy={busy}
        compact={size === 'narrow' || (!inDrawer && rounds.length > 1)}
        onPut={(round) => put([...ticked], round)}
        onOtherDay={() => setMoving([...ticked])}
        onGo={go}
        menuOpen={menu}
        {...(rounds.length > 0
          ? {}
          : {
              empty: (
                <Empty
                  icon="inbox"
                  title={t('day.nothing', 'No order waits.')}
                  action={
                    <Btn icon="upload" onClick={() => go(importPath())}>
                      {t('day.bringList', 'Bring a list')}
                    </Btn>
                  }
                >
                  {t('day.nothing.body', 'Orders from a connected shop come in by themselves. You can also bring a list, or type a stop.')}
                </Empty>
              ),
            })}
        setMenuOpen={setMenu}
        menu={
          <>
            {taking.map((one) => (
              <PickRow key={one.id} icon="truck" hint={t('shared.office.stops', '{count, plural, one {# stop} other {# stops}}', { count: onRound(one).filter(rides).length })} onClick={() => put([...ticked], one)}>
                {roundName(one)}
              </PickRow>
            ))}
            <PickRow icon="plus" onClick={() => put([...ticked], null)}>
              {t('day.menu.new', 'A new round on {day}', { day: say.day(day) })}
            </PickRow>
            <PickRow
              icon="calendar"
              onClick={() => {
                setMenu(false);
                setMoving([...ticked]);
              }}
            >
              {t('day.menu.day', 'Another day …')}
            </PickRow>
          </>
        }
        {...(inDrawer ? { closer: <IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={() => setDrawer(false)} /> } : {})}
      />
    );

  const count = rounds.reduce((sum, one) => sum + onRound(one).filter(rides).length, 0);
  return (
    <PageFrame {...frame} actions={actions}>
      <div ref={box} className={`dvo dvo-${size}${isTouch() ? ' dvo-touch' : ''}`}>
        <Look />
        {data === null || day === today || data.now.length === 0 ? null : (
          <section className="dvo-card dvo-strip" aria-label={t('day.today', 'Today')}>
            <b>{joined(t, t('day.today', 'Today'), say.day(today))}</b>
            {data.now.map((one) => {
              const over = one.done + one.failed;
              const heard = data.heard.get(one.id);
              return (
                <a
                  key={one.id}
                  className="dvo-plain"
                  href={roundPath(one.id)}
                  onClick={(event) => {
                    event.preventDefault();
                    go(roundPath(one.id));
                  }}
                >
                  <b>{roundName(one)}</b>
                  <RunChip t={t} state={one.state} />
                  <span>
                    {one.state === 'done' || one.state === 'closed' ? (
                      <>
                        {one.backAt === null ? null : (
                          <>
                            {t('day.strip.back', 'back {time}', { time: say.time(one.backSaidAt ?? one.backAt) })}
                            <Dot />
                          </>
                        )}
                        {t('day.strip.delivered', '{done} of {all} delivered', { done: say.number(one.done), all: say.number(one.all) })}
                      </>
                    ) : (
                      <>
                        {t('shared.office.doneOf', '{done} of {all}', { done: say.number(over), all: say.number(one.all) })}
                        {heard === undefined ? null : (
                          <>
                            <Dot />
                            {t('shared.office.heard', 'last heard {time}', { time: say.time(heard) })}
                          </>
                        )}
                      </>
                    )}
                  </span>
                </a>
              );
            })}
          </section>
        )}
        <div className="dvo-dayrow">
          <IconBtn icon="chevron-left" label={t('day.before', 'The day before')} onClick={() => show(addDays(day, -1))} />
          <h2 aria-live="polite">{say.day(day)}</h2>
          <IconBtn icon="chevron-right" label={t('day.after', 'The day after')} onClick={() => show(addDays(day, 1))} />
          {day === today ? null : <Btn onClick={() => show(today)}>{t('day.today', 'Today')}</Btn>}
          {data === null ? null : (
            <span className="dvo-mut" style={{ marginInlineStart: 8 }}>
              {t('day.count', '{rounds, plural, one {# round} other {# rounds}}, {stops, plural, one {# stop} other {# stops}}', { rounds: rounds.length, stops: count })}
            </span>
          )}
          {size === 'wide' || data === null ? null : (
            <span style={{ marginInlineStart: 'auto' }}>
              <Btn icon="panel-left-open" aria-expanded={drawer} onClick={() => setDrawer(true)}>
                {t('day.waiting', 'Not on a round yet ({count})', { count: say.number(data.waiting.length) })}
              </Btn>
            </span>
          )}
        </div>
        {shut === null || shut.why === 'area' ? null : (
          <Note tone="warn" icon="calendar-x" action={open === null ? undefined : <Btn onClick={() => show(open)}>{say.day(open)}</Btn>}>
            {sentences(t, shutWords(t, say, day, shut), open === null ? '' : t('day.nextOpen', 'The next day you deliver:'))}
          </Note>
        )}
        {lacks.length === 0 ? null : (
          <Note tone="info" icon="list-checks" title={t('day.lacks', 'Before a first round can go out:')} action={<Btn onClick={() => go(setupPath())}>{t('day.setup', 'To the set-up')}</Btn>}>
            {say.list(lacks)}
          </Note>
        )}
        {trouble === null ? null : (
          <Refused title={trouble.title} action={<IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={clear} />}>
            {trouble.body}
          </Refused>
        )}
        {missed === null ? null : (
          <Refused title={missed.title} action={<IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={() => setMissed(null)} />}>
            {missed.body}
          </Refused>
        )}
        {done === null ? null : (
          <Done
            action={
              done.put === undefined ? (
                <IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={() => setDone(null)} />
              ) : (
                <Btn look="g" icon="undo-2" disabled={busy} onClick={() => undo(done.put!)}>
                  {t('shared.office.undo', 'Undo')}
                </Btn>
              )
            }
          >
            <b>{done.words}</b> {done.more}
          </Done>
        )}
        {data === null || shop === null ? (
          <div className="dvo-board">
            <Waiting label={t('shared.loading', 'Loading')} lines={10} />
            <Waiting label="" lines={9} />
          </div>
        ) : (
          <div className="dvo-board" style={size === 'wide' ? { gridTemplateColumns: rounds.length > 1 ? 'minmax(300px,360px) minmax(0,1fr)' : 'minmax(0,572fr) minmax(0,539fr)' } : {}}>
            {size !== 'wide' ? null : (
              <section
                className="dvo-card dvo-list tall dvo-sticky"
                data-part="waiting"
                aria-label={t('day.waiting.label', 'Not on a round yet')}
                onDragOver={(event) => {
                  if (event.dataTransfer.types.includes(DRAGGED)) event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  takeOff(JSON.parse(event.dataTransfer.getData(DRAGGED) || '[]') as string[]);
                }}
              >
                {list(false)}
              </section>
            )}
            <div className="dvo-rounds" style={size !== 'wide' ? {} : { gridTemplateColumns: rounds.length > 1 ? 'repeat(auto-fill,minmax(226px,1fr))' : rounds.length === 1 ? 'minmax(0,1fr) 190px' : 'minmax(0,1fr)' }}>
              {rounds.map((round) => (
                <RoundColumn
                  key={round.id}
                  t={t}
                  say={say}
                  shop={shop}
                  round={round}
                  name={roundName(round)}
                  rounds={[...rounds, ...(day === today ? [] : data.now)]}
                  stops={onRound(round)}
                  fresh={new Set(done?.put?.round.id === round.id ? done.put.stops.map((one) => one.id) : [])}
                  busy={busy}
                  tight={rounds.length > 1 && size !== 'narrow'}
                  onVan={(id) => void run(() => acts.changeRound(ports, round, { vehicle_id: id }))}
                  onDriver={(id) =>
                    void run(async () => {
                      await acts.giveDriver(ports, shop, round, id);
                      const name = driverName(shop, id);
                      if (round.state !== 'planning' && name !== null) setDone({ words: t('shared.office.handed', '{name} has this round now.', { name: firstName(name) }), more: t('shared.office.handed.body', 'It is gone from the other phone. What is done stays done.') });
                    })
                  }
                  onRelease={(windows) =>
                    void run(async () => {
                      await acts.release(ports, round, onRound(round), windows);
                      setDone({ words: t('shared.office.released', '“{round}” is released.', { round: roundName(round) }) });
                      tell(t('shared.office.released', '“{round}” is released.', { round: roundName(round) }));
                    })
                  }
                  onBack={() => void run(() => acts.backToPlanning(ports, round))}
                  onDrop={() => void run(() => acts.dropRound(ports, round))}
                  onPut={(ids) => put(ids, round)}
                  onGo={go}
                />
              ))}
              <NewTile t={t} busy={busy} onNew={make} onPut={(ids) => put(ids, null)} />
            </div>
          </div>
        )}
        <GuideLink t={t} guide="office" />
        {drawer && size !== 'wide' ? (
          <Over side title={t('day.waiting.label', 'Not on a round yet')} closeLabel={t('shared.office.close', 'Close')} onClose={() => setDrawer(false)}>
            <div className={`dvo dvo-${size === 'narrow' ? 'narrow' : 'mid'}${isTouch() ? ' dvo-touch' : ''}`} style={{ gap: 0, minHeight: '100%' }} data-part="waiting">
              {list(true)}
            </div>
          </Over>
        ) : null}
        {typing && shop !== null ? (
          <NewStop
            t={t}
            day={day}
            windowMinutes={shop.settings.windowMinutes}
            busy={busy}
            amount={shop.settings.amountShown}
            onClose={() => setTyping(false)}
            onSave={(typed) =>
              void run(async () => {
                const stop = await acts.typeStop(ports, typed, say.zone, (access as { currency?: string | null }).currency ?? null);
                setTyping(false);
                setTicked((now) => new Set([...now, stop.id]));
                setDone({ words: t('day.stop.done', '{name} is in the list, and ticked.', { name: nameOf(t, stop) }) });
              })
            }
          />
        ) : null}
        {moving === null || data === null ? null : (
          <Over title={t('day.move.title', 'Another day')} closeLabel={t('shared.office.close', 'Close')} onClose={() => setMoving(null)}>
            <div className="body">
              <p>{t('day.move.body', '{count, plural, one {# stop is wished for the day you choose.} other {# stops are wished for the day you choose.}}', { count: moving.length })}</p>
              <DayBox
                t={t}
                say={say}
                law={shop?.law ?? NO_LAW}
                today={today}
                first={addDays(day < today ? today : day, 1)}
                value=""
                onDay={(next) => {
                  const stops = data.waiting.filter((one) => moving.includes(one.id));
                  setMoving(null);
                  void run(async () => {
                    const result = await acts.giveDay(ports, stops, next, say.zone);
                    setTicked(new Set());
                    setDone({ words: t('day.moved', '{count, plural, one {# stop is for {day} now.} other {# stops are for {day} now.}}', { count: result.on.length, day: say.day(next) }) });
                  });
                }}
              />
            </div>
          </Over>
        )}
      </div>
    </PageFrame>
  );
}

function NewTile({ t, busy, onNew, onPut }: { t: AddOnTranslate; busy: boolean; onNew: () => void; onPut: (ids: readonly string[]) => void }): ReactNode {
  const [over, setOver] = useState(false);
  return (
    <button
      type="button"
      className={`dvo-new${over ? ' over' : ''}`}
      disabled={busy}
      onClick={onNew}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(DRAGGED)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        onPut(JSON.parse(event.dataTransfer.getData(DRAGGED) || '[]') as string[]);
      }}
    >
      <Icon name="plus" size={21} />
      <b>{t('day.newRound', 'New round')}</b>
      <span className="dvo-mut">{t('day.newRound.drag', 'Or drag stops here.')}</span>
    </button>
  );
}
