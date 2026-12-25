/** What has no good end yet: said by a phone too late, not delivered, taken back, or never answered. Nothing leaves this list by itself. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import type { AddOnTranslate } from '../../shared/host.ts';
import { dotted, joined } from '../../shared/marks.ts';
import { pressedToo, roundName } from '../../shared/names.ts';
import * as acts from '../common/acts.ts';
import { AnswerBox } from '../common/AnswerBox.tsx';
import { loadUnfinished } from '../common/load.ts';
import { Look } from '../common/look.tsx';
import { Btn, Chip, Dot, Done, Empty, Icon, IconBtn, isTouch, Note, Refused, useSize, Waiting } from '../common/parts.tsx';
import { inDoubt, isOver, lackOf, roundIdOf, roundIn, stopIn, takesBack, type LateAct, type Round, type Stop } from '../common/rows.ts';
import { driverName, firstName, lackedWords, lateWords, nameOf, partWords, outcomeOf, reasonName, useSay, whyWords } from '../common/say.ts';
import { addDays, dayAt } from '../common/time.ts';
import { refusedWords, useBusy, useOffice } from '../common/use-office.ts';
import { usePorts } from '../common/use-ports.ts';
import { stopPath, useGo } from '../common/where.ts';
import { AgainBox, type Target } from './AgainBox.tsx';

export function NotFinished({ t }: { t: AddOnTranslate }): ReactNode {
  const say = useSay();
  const go = useGo();
  const ports = usePorts();
  const [said, tell] = useSaid();
  const [box, size] = useSize();
  const today = dayAt(say.zone, Date.now());
  const read = useOffice(ports, today, (at) => loadUnfinished(at, today));
  const { shop, data } = read;
  const { busy, trouble, clear, run } = useBusy(t, read);
  const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [again, setAgain] = useState(false);
  const [asked, setAsked] = useState<Stop | null>(null);
  const [done, setDone] = useState<{ words: string; more?: string; undo?: () => void } | null>(null);
  const [seenAt, setSeenAt] = useState(Date.now());
  useEffect(() => setSeenAt(Date.now()), [data]);

  const reasonOf = useMemo(() => {
    const last = new Map<string, string | null>();
    for (const one of data?.said ?? []) last.set(one.stopId, one.reasonId);
    return (stop: Stop) => shop?.reasons.find((one) => one.id === last.get(stop.id)) ?? shop?.reasons.find((one) => one.code === stop.outcome) ?? null;
  }, [data, shop]);

  const frame = { t, title: t('notFinished.title', 'Not finished'), status: said, width: 'wide' as const, testId: 'deliveries-not-finished' };
  if (read.error !== null) return <PageFrame {...frame} error={read.error} onRetry={read.retry} />;
  if (data === null || shop === null) {
    return (
      <PageFrame {...frame}>
        <div ref={box} className="dvo">
          <Look />
          <Waiting label={t('shared.loading', 'Loading')} lines={5} />
          <Waiting label="" lines={5} />
        </div>
      </PageFrame>
    );
  }

  const roundOf = (id: string | null): Round | null => (id === null ? null : (data.rounds.get(id) ?? null));
  const rows = [...data.open, ...data.failed];
  // One a round left behind is on none any more: its day is the day of that round.
  const dayOf = (stop: Stop): string | null => stop.runDay ?? roundOf(roundIdOf(stop))?.day ?? null;
  // What usually comes again is ticked already; anybody can take the tick away.
  const isTicked = (stop: Stop): boolean => ticks.get(stop.id) ?? (data.open.includes(stop) || reasonOf(stop)?.again === true);
  const ticked = rows.filter(isTicked);
  // What failed today is offered tomorrow, what was left from yesterday still today.
  const dayAfter = ticked.reduce((latest, one) => {
    const was = dayOf(one);
    return was !== null && was >= latest ? addDays(was, 1) : latest;
  }, today);
  const handed = data.lates.filter((one) => one.kind === 'handover');
  // A press taken back is answered on its stop, not here one by one.
  const others = data.lates.filter((one) => one.kind !== 'handover' && !(takesBack(one) && data.doubt.some((stop) => stop.id === one.stopId)));

  // The driver's last word on it: after “pressed by mistake” may come why it was not handed over.
  const tookBack = (stop: Stop): LateAct | null => data.lates.filter((one) => one.stopId === stop.id && takesBack(one)).sort((a, b) => a.saidAt - b.saidAt).at(-1) ?? null;

  // Handed over yesterday, and on a van again today: before it drives there twice.
  const twice = new Map<string, Stop[]>();
  for (const act of handed) {
    const stop = act.stopId === null ? undefined : data.spoken.get(act.stopId);
    if (stop === undefined || stop.runId === null || stop.runId === act.runId || isOver(stop) || stop.recalled || (stop.state !== 'planned' && stop.state !== 'on_way')) continue;
    const there = twice.get(stop.runId) ?? [];
    if (!there.includes(stop)) twice.set(stop.runId, [...there, stop]);
  }

  const finish = (words: string, more: { more?: string; undo?: () => void } = {}): void => {
    setDone({ words, ...more });
    tell(words);
  };
  const believe = (act: LateAct, stop: Stop): void =>
    void run(async () => {
      const other = stop.runId !== null && stop.runId !== act.runId && !isOver(stop) ? roundOf(stop.runId) : null;
      await acts.believe(ports, shop, act, stop);
      finish(act.kind === 'handover' ? t('notFinished.counted', '{name} is counted as delivered.', { name: nameOf(t, stop) }) : t('notFinished.countedTry', '{name} is counted as not delivered.', { name: nameOf(t, stop) }), other === null || other.state === 'out' ? {} : { more: t('notFinished.takenOff', 'It was taken off “{round}”.', { round: roundName(t, other) }) });
    });
  const dismiss = (act: LateAct, stop: Stop | null): void =>
    void run(async () => {
      await acts.dismiss(ports, act);
      finish(stop === null || act.kind !== 'handover' ? t('notFinished.seen', 'It is off the list.') : t('notFinished.notCounted', '{name} is not counted as delivered.', { name: nameOf(t, stop) }), {
        undo: () => {
          setDone(null);
          void run(() => acts.reopen(ports, act));
        },
      });
    });
  const giveDay = (day: string, to: Target): void => {
    setAgain(false);
    void run(async () => {
      const { on, missed } = await acts.giveDay(ports, ticked, day, say.zone);
      if (to !== 'day' && on.length > 0) {
        const rounds = (await ports.list('runs', [{ column: 'day', op: 'eq', value: day }])).map(roundIn);
        const at = { zone: say.zone, now: Date.now() };
        const round = to === 'new' ? await acts.newRound(ports, shop, rounds, day, '', acts.startOf(day, today, at), { vanId: null }) : to;
        const now = (await Promise.all(on.map((one) => ports.get('stops', one.id)))).flatMap((row) => (row === null ? [] : [stopIn(row)]));
        const there = (await ports.list('stops', [{ column: 'run_id', op: 'eq', value: Number(round.id) }])).map(stopIn);
        const put = await acts.putStops(ports, round, there, now, at);
        if (put.missed[0] !== undefined) throw acts.movedOn(put.missed[0].error) ? new acts.Meanwhile('stop') : new Error(refusedWords(t, put.missed[0].error));
        finish(t('notFinished.put', '{count, plural, one {# stop is on “{round}”, {day}.} other {# stops are on “{round}”, {day}.}}', { count: put.on.length, round: roundName(t, round), day: say.day(day) }));
      } else if (on.length > 0) finish(t('notFinished.given', '{count, plural, one {# stop waits for {day}.} other {# stops wait for {day}.}}', { count: on.length, day: say.day(day) }));
      setTicks(new Map());
      if (missed[0] !== undefined) throw acts.movedOn(missed[0].error) ? new acts.Meanwhile('stop') : new Error(refusedWords(t, missed[0].error));
    });
  };

  const who = (stop: Stop | null, runId: string | null, late?: LateAct): ReactNode => {
    const round = roundOf(runId);
    const order = stop?.sourceTable == null ? '' : t('notFinished.order', 'order {reference}', { reference: stop.reference });
    return (
      <span style={{ minWidth: 0 }}>
        {stop === null ? (
          <b>{late?.stopId == null ? round === null ? '' : roundName(t, round) : t('notFinished.stopGone', 'A stop that is not there any more')}</b>
        ) : (
          <a
            href={stopPath(stop.id)}
            className="dvo-plain dvo-any"
            style={{ fontWeight: 700 }}
            onClick={(event) => {
              event.preventDefault();
              go(stopPath(stop.id));
            }}
          >
            <bdi>{nameOf(t, stop)}</bdi>
          </a>
        )}
        <span className="dvo-mut dvo-any" style={{ display: 'block' }}>
          {dotted(round === null || stop === null ? '' : stop.runId === round.id && stop.position !== null ? t('notFinished.place', '{round}, stop {number}', { round: roundName(t, round), number: say.number(stop.position) }) : roundName(t, round), order, stop?.town)}
        </span>
      </span>
    );
  };
  const tick = (stop: Stop): ReactNode => <input type="checkbox" className="dvo-box" aria-label={t('notFinished.tick', 'Bring {name} again', { name: nameOf(t, stop) })} checked={isTicked(stop)} onChange={(event) => setTicks(new Map(ticks).set(stop.id, event.target.checked))} />;
  const footer = (
    <div className="dvo-foot" style={{ padding: '12px 18px' }}>
      <b className="dvo-grow">{t('notFinished.ticked', '{count, plural, one {# ticked} other {# ticked}}', { count: ticked.length })}</b>
      <span style={{ position: 'relative' }}>
        <Btn look="p" icon="calendar-plus" disabled={busy || ticked.length === 0} aria-expanded={again} onClick={() => setAgain(!again)}>
          {t('notFinished.again', 'Another day …')}
        </Btn>
        {again && shop !== null ? <AgainBox t={t} say={say} law={shop.law} ports={ports} today={today} first={dayAfter} count={ticked.length} busy={busy} onSave={giveDay} onClose={() => setAgain(false)} /> : null}
      </span>
    </div>
  );
  const heading = (words: string, sub?: string): ReactNode => (
    <div style={{ padding: '14px 18px 11px' }}>
      <h2 className="dvo-h">{words}</h2>
      {sub === undefined ? null : <p className="dvo-mut">{sub}</p>}
    </div>
  );
  const phones = [...new Set(handed.map((one) => one.byName))];
  const heard = handed.reduce((most, one) => Math.max(most, one.receivedAt), 0);
  const lateRow = (act: LateAct): ReactNode => {
    const stop = act.stopId === null ? null : (data.spoken.get(act.stopId) ?? null);
    const words = lateWords(t, shop, act, stop === null ? '' : nameOf(t, stop), say.locale);
    const more = dotted(...pressedToo(t, act), act.words);
    const usable = stop !== null && (act.kind === 'handover' ? stop.state !== 'delivered' : act.kind === 'try' && !isOver(stop) && roundIdOf(stop) === act.runId && acts.reasonIn(shop, act) !== null);
    return (
      <li key={act.id} className="dvo-left no" data-late={act.id}>
        {who(stop, act.runId, act)}
        <span className="dvo-any">
          <b>{t('notFinished.said', '{name} said: {words}', { name: firstName(act.byName), words })}</b>
          <span className="dvo-mut" style={{ display: 'block' }}>
            {dayAt(say.zone, act.saidAt) === today ? say.time(act.saidAt) : say.moment(act.saidAt)}
            {whyWords(t, act.why) === '' ? null : (
              <>
                <Dot />
                {whyWords(t, act.why)}
              </>
            )}
            {more === '' ? null : <span style={{ display: 'block' }}>{more}</span>}
          </span>
        </span>
        <span>
          {usable ? (
            <>
              <Btn look="p" icon="check" disabled={busy} onClick={() => believe(act, stop)}>
                {act.kind === 'handover' ? t('shared.office.was', 'It was delivered') : t('notFinished.count', 'Count it')}
              </Btn>
              <Btn disabled={busy} onClick={() => dismiss(act, stop)}>
                {act.kind === 'handover' ? t('notFinished.wasNot', 'It was not') : t('notFinished.leave', 'Do not count it')}
              </Btn>
            </>
          ) : (
            <Btn icon="check" disabled={busy} onClick={() => dismiss(act, null)}>
              {t('notFinished.read', 'Seen')}
            </Btn>
          )}
        </span>
      </li>
    );
  };
  const nothing = data.lates.length === 0 && data.doubt.length === 0 && data.part.length === 0 && rows.length === 0 && data.back.length === 0;
  return (
    <PageFrame {...frame}>
      <div ref={box} className={`dvo dvo-${size}${isTouch() ? ' dvo-touch' : ''}`}>
        <Look />
        <p className="dvo-mut">{t('notFinished.asOf', 'As it is on {moment}', { moment: say.moment(seenAt) })}</p>
        {trouble === null ? null : (
          <Refused title={trouble.title} action={<IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={clear} />}>
            {trouble.body}
          </Refused>
        )}
        {done === null ? null : (
          <Done
            action={
              done.undo === undefined ? (
                <IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={() => setDone(null)} />
              ) : (
                <Btn look="g" icon="undo-2" disabled={busy} onClick={done.undo}>
                  {t('shared.office.undo', 'Undo')}
                </Btn>
              )
            }
          >
            <b>{done.words}</b> {done.more}
          </Done>
        )}
        {nothing ? (
          <section className="dvo-card">
            <Empty icon="circle-check" title={t('notFinished.none', 'Everything is finished.')}>
              {data.yesterday === 0 ? t('notFinished.none.body', 'No stop is without an answer.') : t('notFinished.none.all', '{count, plural, one {The stop of yesterday has an answer.} other {All # stops of yesterday have an answer.}}', { count: data.yesterday })}
            </Empty>
          </section>
        ) : null}
        {handed.length === 0 ? null : (
          <section className="dvo-card warn" data-part="late">
            <div style={{ padding: '16px 18px 12px' }}>
              <h2 style={{ fontSize: 17, fontWeight: 800 }}>{t('notFinished.late', 'Handed over, but not counted ({count})', { count: say.number(handed.length) })}</h2>
              <p className="dvo-mut">
                {phones.length === 1 ? t('notFinished.latePhone', '{name}’s phone had no signal. It sent this at {time}, when it could not count any more.', { name: firstName(phones[0]!), time: dayAt(say.zone, heard) === today ? say.time(heard) : say.moment(heard) }) : t('notFinished.latePhones', 'These phones had no signal. They sent this when it could not count any more.')}
              </p>
            </div>
            {[...twice].map(([runId, stops]) => {
              const round = roundOf(runId)!;
              const out = round.state === 'out';
              const driver = driverName(shop, round.driverId);
              return (
                <div key={runId} style={{ margin: '0 18px 14px' }}>
                  <Note
                    tone="warn"
                    icon="triangle-alert"
                    title={out ? t('notFinished.twice.out', '{count, plural, one {# of them is on a round that is out now.} other {# of them are on a round that is out now.}}', { count: stops.length }) : t('notFinished.twice', '{count, plural, one {# of them is also on “{round}”, which leaves at {time}.} other {# of them are also on “{round}”, which leaves at {time}.}}', { count: stops.length, round: roundName(t, round), time: dayAt(say.zone, round.startsAt) === today ? say.time(round.startsAt) : say.moment(round.startsAt) })}
                    action={
                      <Btn
                        icon="undo-2"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            if (out) await acts.callBack(ports, stops, Date.now());
                            else await acts.takeStopsOff(ports, stops);
                          })
                        }
                      >
                        {out ? t('notFinished.callBack', 'Do not deliver them') : t('notFinished.takeOff', 'Take them off')}
                      </Btn>
                    }
                  >
                    {out ? (driver === null ? null : t('shared.office.doNot', '{name} sees “Do not deliver” as soon as there is a signal.', { name: firstName(driver) })) : t('notFinished.twice.body', 'Take them off before the van leaves.')}
                  </Note>
                </div>
              );
            })}
            <ul>{handed.map(lateRow)}</ul>
          </section>
        )}
        {data.doubt.length === 0 ? null : (
          <section className="dvo-card warn" data-part="doubt">
            {heading(t('notFinished.doubt', 'Pressed by mistake ({count})', { count: say.number(data.doubt.length) }), t('notFinished.doubt.body', 'The driver took “handed over” back. Until you say what happened these are not delivered, for the customer either.'))}
            <ul>
              {data.doubt.map((stop) => {
                const act = tookBack(stop);
                return (
                  <li key={stop.id} className="dvo-left no" data-doubt={stop.id}>
                    {who(stop, stop.runId)}
                    <span className="dvo-any">
                      <b>{act === null ? t('shared.office.stop.inDoubt', 'Being checked') : t('notFinished.said', '{name} said: {words}', { name: firstName(act.byName), words: lateWords(t, shop, act, nameOf(t, stop), say.locale) })}</b>
                      <span className="dvo-mut" style={{ display: 'block' }}>
                        {act === null ? '' : dotted(dayAt(say.zone, act.saidAt) === today ? say.time(act.saidAt) : say.moment(act.saidAt), ...pressedToo(t, act), act.words)}
                      </span>
                    </span>
                    <span>
                      <Btn
                        look="p"
                        icon="check"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await acts.wasDelivered(ports, stop);
                            finish(t('notFinished.counted', '{name} is counted as delivered.', { name: nameOf(t, stop) }));
                          })
                        }
                      >
                        {t('shared.office.was', 'It was delivered')}
                      </Btn>
                      <Btn disabled={busy} onClick={() => setAsked(stop)}>
                        {t('notFinished.wasNot', 'It was not')}
                      </Btn>
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {others.length === 0 ? null : (
          <section className="dvo-card" data-part="other-late">
            {heading(t('notFinished.others', 'Said too late ({count})', { count: say.number(others.length) }), t('notFinished.others.body', 'It changed nothing. Look whether it still matters.'))}
            <ul>{others.map(lateRow)}</ul>
          </section>
        )}
        {data.open.length === 0 ? null : (
          <section className="dvo-card" data-part="open">
            {heading(t('notFinished.open', 'Left open ({count})', { count: say.number(data.open.length) }), t('notFinished.open.body', 'The round is over, and nobody said what became of these.'))}
            <ul>
              {data.open.map((stop) => (
                <li key={stop.id} className="dvo-left">
                  {tick(stop)}
                  {who(stop, roundIdOf(stop))}
                  <span>
                    <b>{t('shared.office.unanswered', 'No answer from the driver')}</b>
                    <span className="dvo-mut" style={{ display: 'block' }}>
                      {dayOf(stop) === null ? '' : say.day(dayOf(stop)!)}
                    </span>
                  </span>
                  <span>
                    <Btn disabled={busy} onClick={() => setAsked(stop)}>
                      {t('shared.office.was', 'It was delivered')}
                    </Btn>
                  </span>
                </li>
              ))}
            </ul>
            {data.failed.length === 0 ? footer : null}
          </section>
        )}
        {data.failed.length === 0 ? null : (
          <section className="dvo-card" data-part="failed">
            {heading(t('notFinished.failed', 'Not delivered ({count})', { count: say.number(data.failed.length) }))}
            <ul>
              {data.failed.map((stop) => {
                const reason = reasonOf(stop);
                return (
                  <li key={stop.id} className="dvo-left">
                    {tick(stop)}
                    {who(stop, roundIdOf(stop))}
                    <span>
                      <b>{joined(t, reason === null ? outcomeOf(t, shop, stop, say.locale) : reasonName(shop, reason, say.locale), stop.endedAt === null ? '' : dayAt(say.zone, stop.endedAt) === today ? say.time(stop.endedAt) : say.moment(stop.endedAt))}</b>
                      <span className="dvo-mut" style={{ display: 'block' }}>
                        {reason?.again === true ? t('notFinished.comesAgain', 'We bring it again') : t('notFinished.shop', 'The shop decides')}
                        {stop.tries > 1 ? (
                          <>
                            <Dot />
                            {t('notFinished.tries', '{count, plural, one {# try} other {# tries}}', { count: stop.tries })}
                          </>
                        ) : null}
                      </span>
                    </span>
                    <span>
                      <a
                        href={stopPath(stop.id)}
                        className="dvo-row"
                        style={{ gap: 6 }}
                        onClick={(event) => {
                          event.preventDefault();
                          go(stopPath(stop.id));
                        }}
                      >
                        <Icon name="package" size={15} />
                        {t('notFinished.openStop', 'Open')}
                      </a>
                    </span>
                  </li>
                );
              })}
            </ul>
            {footer}
          </section>
        )}
        {data.part.length === 0 ? null : (
          <section className="dvo-card" data-part="part">
            {heading(t('notFinished.part', 'Not everything handed over ({count})', { count: say.number(data.part.length) }), t('notFinished.part.body', 'What the customer did not want is back in the shop. What was missing or damaged can be brought on a stop of its own.'))}
            <ul>
              {data.part.map(({ stop, items }) => (
                <li key={stop.id} className="dvo-left no" data-rest={stop.id}>
                  {who(stop, roundIdOf(stop))}
                  <span className="dvo-any">
                    <b>{stop.part === null ? '' : partWords(t, stop.part)}</b>
                    {items
                      .filter((item) => !item.gone && lackedWords(t, item) !== '')
                      .map((item) => (
                        <span key={item.id} className="dvo-mut" style={{ display: 'block' }}>
                          {joined(t, item.name, lackedWords(t, item))}
                        </span>
                      ))}
                  </span>
                  <span>
                    {items.some((item) => lackOf(item) > 0) ? (
                      <Btn
                        look="p"
                        icon="package"
                        disabled={busy}
                        onClick={() =>
                          void run(async () => {
                            await acts.bringRest(ports, stop, items);
                            finish(t('shared.office.rest.made', 'What lacked is a stop of its own, and waits for a round.'));
                          })
                        }
                      >
                        {t('shared.office.rest.bring', 'Bring the rest')}
                      </Btn>
                    ) : null}
                    <Btn
                      icon="check"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await acts.settleRest(ports, stop);
                          finish(t('shared.office.rest.settled', 'Nothing more is brought.'));
                        })
                      }
                    >
                      {t('shared.office.rest.none', 'Bring nothing more')}
                    </Btn>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {data.back.length === 0 ? null : (
          <section className="dvo-card" data-part="back">
            {heading(t('notFinished.back', 'Called back ({count})', { count: say.number(data.back.length) }))}
            <ul>
              {data.back.map((stop) => {
                const onVan = roundOf(stop.runId)?.state === 'out';
                return (
                  <li key={stop.id} className="dvo-left no">
                    {who(stop, stop.runId)}
                    <span>
                      <b>{joined(t, t('notFinished.takenBack', 'Called back by the shop'), stop.changedAt === null ? '' : dayAt(say.zone, stop.changedAt) === today ? say.time(stop.changedAt) : say.moment(stop.changedAt))}</b>
                    </span>
                    <span>{onVan ? <Chip icon="truck">{t('notFinished.onVan', 'still on the van')}</Chip> : <Chip icon="warehouse">{t('notFinished.inShop', 'back in the shop')}</Chip>}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {nothing || data.open.length > 0 ? null : (
          <section className="dvo-card dvo-row dvo-wrap" style={{ padding: '14px 18px' }}>
            <h2 className="dvo-h">{t('notFinished.open', 'Left open ({count})', { count: say.number(0) })}</h2>
            <span className="dvo-mut">{t('notFinished.open.none', 'No other stop is without an answer.')}</span>
          </section>
        )}
        {asked === null ? null : (
          <AnswerBox
            t={t}
            say={say}
            shop={shop}
            stop={asked}
            title={t('notFinished.answer', 'What became of {name}', { name: nameOf(t, asked) })}
            day={dayOf(asked) ?? today}
            at={Math.min((inDoubt(asked) ? tookBack(asked)?.saidAt : undefined) ?? asked.from ?? Date.now(), Date.now())}
            busy={busy}
            {...(inDoubt(asked) ? { first: 'failed' as const, reason: tookBack(asked)?.reasonId ?? null } : {})}
            onClose={() => setAsked(null)}
            onSave={(given, at) => {
              const stop = asked;
              setAsked(null);
              void run(async () => {
                if (inDoubt(stop)) {
                  await acts.answerDoubt(ports, stop, given, at);
                  return finish(t('notFinished.entered', 'It is entered for {name}.', { name: nameOf(t, stop) }));
                }
                const before = (await ports.list('handovers', [{ column: 'stop_id', op: 'eq', value: Number(stop.id) }])).length;
                if (before > 0) throw new acts.Meanwhile('stop');
                await acts.answer(ports, stop, [], given, at);
                finish(t('notFinished.entered', 'It is entered for {name}.', { name: nameOf(t, stop) }));
              });
            }}
          />
        )}
      </div>
    </PageFrame>
  );
}
