/** One round: its order, its van and driver, letting it out, and what came back with it. */
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';

import { helps } from '../../../order/suggest.ts';
import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import type { AddOnTranslate } from '../../shared/host.ts';
import { listed, sentences } from '../../shared/marks.ts';
import { roundName } from '../../shared/names.ts';
import * as acts from '../common/acts.ts';
import { loadDay, loadRound, type Day, type OneRound } from '../common/load.ts';
import { Look } from '../common/look.tsx';
import { Btn, Dot, Done, Empty, Icon, IconBtn, isTouch, Note, Over, Pick, PickRow, Pop, Refused, RunChip, Text, useSize, Waiting } from '../common/parts.tsx';
import { PinBox } from '../common/PinBox.tsx';
import type { Ports } from '../common/ports.ts';
import { heedsOf } from '../common/heed.ts';
import { Heeds } from '../common/Heeds.tsx';
import { ReleaseBox } from '../common/Release.tsx';
import { whyNot } from '../common/why-not.ts';
import { inOrder, isOver, lastSaid, type Round, type Shop, type Stop } from '../common/rows.ts';
import { driverName, firstName, lackedWords, nameOf, outcomeOf, reasonName, useAmounts, useSay } from '../common/say.ts';
import { Sketch } from '../common/Sketch.tsx';
import { dayAt, HOUR, isDay, iso, momentIn, timeAt } from '../common/time.ts';
import { useBusy, useOffice, usePlaces } from '../common/use-office.ts';
import { usePorts } from '../common/use-ports.ts';
import { lineOf, outside, suggested, walked } from '../common/way.ts';
import { choices } from '../common/choices.ts';
import { dayPath, notFinishedPath, stopPath, useGo } from '../common/where.ts';
import { Compare } from './Compare.tsx';
import { StopList } from './StopList.tsx';

type Read = { follows: OneRound['follows']; one: OneRound | null; day: Day | null };
async function load(ports: Ports, id: string, today: string): Promise<Read> {
  const one = await loadRound(ports, id);
  if (one === null) return { follows: [], one, day: null };
  return { follows: one.follows, one, day: await loadDay(ports, one.round.day, today) };
}

export function RoundScreen({ t, id }: { t: AddOnTranslate; id: string }): ReactNode {
  const say = useSay();
  const go = useGo();
  const ports = usePorts();
  const amounts = useAmounts();
  const [said, tell] = useSaid();
  const [box, size] = useSize();
  const today = dayAt(say.zone, Date.now());
  const read = useOffice(ports, id, (at) => load(at, id, today));
  const { shop, data } = read;
  const { busy, trouble, clear, run } = useBusy(t, read);
  usePlaces(ports, data?.one?.stops, read.reload);
  const [offer, setOffer] = useState<{ of: string; ids: string[] } | null>(null);
  const [none, setNone] = useState(false);
  const [open, setOpen] = useState<'release' | 'close' | 'edit' | null>(null);
  const [pin, setPin] = useState<string | null>(null);
  const [done, setDone] = useState<{ words: string; more?: string; undo?: () => void } | null>(null);

  const one = data?.one ?? null;
  const round = one?.round ?? null;
  const line = useMemo(() => (shop === null || one === null ? null : lineOf(shop, one.round, one.stops)), [shop, one]);
  const name = round === null ? t('round.title', 'Round') : roundName(t, round);
  const frame = { t, title: name, status: said, width: 'wide' as const, testId: 'deliveries-round', backTo: round === null ? dayPath() : dayPath(round.day) };
  if (read.error !== null) return <PageFrame {...frame} error={read.error} onRetry={read.retry} />;
  if (data !== null && one === null) {
    return (
      <PageFrame {...frame}>
        <div className="dvo">
          <Look />
          <section className="dvo-card">
            <Empty icon="truck" title={t('round.gone', 'This round is not there any more.')} action={<Btn onClick={() => go(dayPath())}>{t('round.toDay', 'To the day')}</Btn>} />
          </section>
        </div>
      </PageFrame>
    );
  }
  if (one === null || shop === null || line === null || round === null || data?.day == null) {
    return (
      <PageFrame {...frame}>
        <div ref={box} className="dvo">
          <Look />
          <Waiting label={t('shared.loading', 'Loading')} lines={2} />
          <Waiting label="" lines={12} />
        </div>
      </PageFrame>
    );
  }

  const beside = data.day.rounds;
  const { vans, drivers } = choices(t, shop, round, [...beside, ...data.day.now]);
  const van = shop.vans.find((held) => held.id === round.vanId);
  const state = round.state;
  const [planning, out] = [state === 'planning', state === 'out'];
  const changes = planning || state === 'ready' || out;
  const all = line.over.length + line.open.length;
  const gone = one.stops.filter((stop) => stop.state === 'withdrawn' || stop.state === 'cancelled').sort(inOrder);
  const noPin = line.open.filter((stop) => stop.place === null);
  const rough = line.open.filter((stop) => stop.place?.by === 'town');
  const wanting = [...noPin, ...rough];
  const late = outside(line.way);
  const last = [...line.way.stops].reverse().find((there) => there.at !== null)?.at ?? null;
  const missing = whyNot(t, shop, round, line.open.length, say.zone);
  const driver = driverName(shop, round.driverId);
  const more = van !== undefined && van.maxStops !== null ? all - van.maxStops : 0;
  const after = round.releasedAt === null ? [] : line.open.filter((stop) => stop.releasedAt !== null && stop.releasedAt > round.releasedAt! + 60_000);
  const key = line.open.map((stop) => stop.id).join();
  const offered = offer !== null && offer.of === key ? offer.ids : null;
  const taken = line.over.filter((stop) => stop.state === 'delivered');
  // Whoever paid less than all of it: the sum at the doors is not the sum in the van.
  const less = taken.filter((stop) => lastSaid(one.said.filter((said) => said.stopId === stop.id))?.shortPaid === true).length;
  // Of those it left behind only the ones somebody said something about.
  const answered = one.left.filter((stop) => one.said.some((said) => said.stopId === stop.id)).length;
  const due = [...line.over, ...line.open].filter((stop) => stop.open !== null && stop.state !== 'failed' && !stop.recalled);

  const order = (ids: readonly string[], words: string): void => {
    const before = line.open.map((stop) => stop.id);
    void run(async () => {
      await acts.setOrder(ports, one.stops, ids);
      tell(words);
      setDone({
        words,
        undo: () => {
          setDone(null);
          void run(async () => acts.setOrder(ports, (await loadRound(ports, round.id))?.stops ?? [], before));
        },
      });
    });
  };
  const ask = (): void => {
    setDone(null);
    const ids = suggested(line);
    const better = helps(line.way, walked(line, ids));
    setNone(!better);
    setOffer(better ? { of: key, ids } : null);
  };
  const off = (stop: Stop): void =>
    void run(async () => {
      if (out) await acts.callBack(ports, [stop], Date.now());
      else await acts.takeStopsOff(ports, [stop]);
      setDone({
        words: out ? t('round.calledBack', '{name} is called back.', { name: nameOf(t, stop) }) : t('round.takenOff', '{name} is off this round, and waits again.', { name: nameOf(t, stop) }),
        ...(out && driver !== null ? { more: t('shared.office.doNot', '{name} sees “Do not deliver” as soon as there is a signal.', { name: firstName(driver) }) } : {}),
      });
    });
  const close = (reason: string): void => {
    setOpen(null);
    void run(async () => {
      if (out) await acts.endRound(ports, round, reason);
      await acts.closeRound(ports, { ...round, state: 'done' });
      setDone({ words: t('round.closed', 'This round is closed.'), more: line.open.length > 0 ? t('round.closed.open', 'The stops left open are under “Not finished”.') : t('round.closed.phone', 'It is gone from the driver’s phone.') });
    });
  };
  const setDriver = (user: string | null): void =>
    void run(async () => {
      await acts.giveDriver(ports, shop, round, user);
      const next = driverName(shop, user);
      if (!planning && next !== null) setDone({ words: t('shared.office.handed', '{name} has this round now.', { name: firstName(next) }), more: t('shared.office.handed.body', 'It is gone from the other phone. What is done stays done.') });
    });

  const ended = state === 'done' || state === 'closed';
  const shownPins = offered === null && !ended ? line.open.flatMap((stop, at) => (stop.place === null ? [] : [{ id: stop.id, place: stop.place, number: say.number(line.numbers.get(stop.id)!), next: out && at === 0 }])) : [];
  const split = size === 'wide' && (offered !== null || shownPins.length > 0);
  const right =
    offered !== null ? (
      <Compare
        t={t}
        say={say}
        line={line}
        ids={offered}
                depot={line.start.place}
        busy={busy}
        onLeave={() => setOffer(null)}
        onTake={() => {
          setOffer(null);
          order(offered, t('round.taken', 'The suggested order is taken.'));
        }}
      />
    ) : (
      <div className="dvo-col" style={{ gap: 16 }}>
        <CameBack t={t} say={say} one={one} shop={shop} onGo={go} />
        {shownPins.length === 0 ? null : (
          <section className="dvo-card" style={{ overflow: 'hidden' }}>
            <Sketch t={t} depot={line.start.place} width={size === 'narrow' ? 360 : 680} height={size === 'narrow' ? 300 : size === 'mid' ? 400 : 600} spots={shownPins} />
          </section>
        )}
      </div>
    );
  const pinned = pin === null ? undefined : one.stops.find((stop) => stop.id === pin);
  return (
    <PageFrame {...frame}>
      <div ref={box} className={`dvo dvo-${size}${isTouch() ? ' dvo-touch' : ''}`}>
        <Look />
        <section className="dvo-card" style={{ padding: '14px 20px' }}>
          <div className="dvo-row dvo-wrap">
            <RunChip t={t} state={state} />
            <a
              href={dayPath(round.day)}
              className="dvo-plain"
              style={{ fontWeight: 700 }}
              onClick={(event) => {
                event.preventDefault();
                go(dayPath(round.day));
              }}
            >
              {say.day(round.day)}
            </a>
            <Pick icon="truck" label={t('shared.office.van', 'Van')} value={round.vanId ?? ''} options={vans} warn={changes && (round.vanId === null || van?.barred === true)} disabled={busy || !changes} onPick={(next) => void run(() => acts.changeRound(ports, round, { vehicle_id: next === '' ? null : next }))} />
            <Pick icon="user-round" label={t('shared.office.driver', 'Driver')} value={round.driverId ?? round.droveId ?? ''} options={drivers} warn={changes && round.driverId === null} disabled={busy || !changes} onPick={(next) => setDriver(next === '' ? null : next)} />
            {changes && !out ? (
              <LeavesAt t={t} value={timeAt(say.zone, round.startsAt)} disabled={busy} onTime={(time) => void run(() => acts.startAt(ports, round, momentIn(say.zone, round.day, time), one.stops))} />
            ) : (
              <span className="dvo-row" style={{ gap: 6 }}>
                <Icon name="clock" />
                {round.leftAt === null ? say.time(round.startsAt) : t('round.left', 'left {time}', { time: say.time(round.leftAt) })}
              </span>
            )}
            {changes ? <IconBtn icon="pencil" look="g" label={t('round.edit', 'Name, note and times')} disabled={busy} onClick={() => setOpen('edit')} /> : null}
            <span className="dvo-grow" />
            {planning ? (
              <span className="dvo-row dvo-wrap" style={{ position: 'relative' }}>
                <Btn icon="route" aria-expanded={offered !== null} disabled={busy || line.open.length < 2 || noPin.length === line.open.length} onClick={() => (offered === null ? ask() : setOffer(null))}>
                  {t('round.suggest', 'Suggested order')}
                </Btn>
                <Btn look={missing === null ? 'p' : ''} icon="send" aria-disabled={missing !== null || busy} aria-describedby="round-why" aria-expanded={open === 'release'} onClick={() => setOpen(open === 'release' ? null : 'release')}>
                  {t('shared.office.release', 'Release')}
                </Btn>
                {open === 'release' ? (
                  <Pop title={t('shared.office.release', 'Release')} talk width={330} onClose={() => setOpen(null)}>
                    <ReleaseBox
                      t={t}
                      say={say}
                      shop={shop}
                      round={round}
                      line={line}
                      busy={busy}
                      onClose={() => setOpen(null)}
                      onRelease={(windows) => {
                        setOpen(null);
                        void run(async () => {
                          await acts.release(ports, round, one.stops, windows);
                          const words = t('shared.office.released', '“{round}” is released.', { round: name });
                          setDone({ words });
                          tell(words);
                        });
                      }}
                    />
                  </Pop>
                ) : null}
              </span>
            ) : null}
            {state === 'ready' ? (
              <Btn icon="pencil" disabled={busy} onClick={() => void run(() => acts.backToPlanning(ports, round))}>
                {t('shared.office.back', 'Back to planning')}
              </Btn>
            ) : null}
            {out || state === 'done' ? (
              <span className="dvo-row dvo-wrap" style={{ position: 'relative' }}>
                {out && line.open.length > 1 ? (
                  <Btn icon="route" disabled={busy} aria-expanded={offered !== null} onClick={() => (offered === null ? ask() : setOffer(null))}>
                    {t('round.suggest', 'Suggested order')}
                  </Btn>
                ) : null}
                <Btn icon="lock" disabled={busy} aria-expanded={open === 'close'} onClick={() => (out ? setOpen(open === 'close' ? null : 'close') : close(''))}>
                  {t('round.close', 'Close this round')}
                </Btn>
                {open === 'close' ? <CloseTalk t={t} left={line.open.length} busy={busy} onLeave={() => setOpen(null)} onClose={close} /> : null}
              </span>
            ) : null}
          </div>
          <p style={{ marginTop: 12 }}>
            {changes && !out ? (
              <>
                <b>{t('shared.office.stops', '{count, plural, one {# stop} other {# stops}}', { count: all })}</b>
                {line.way.km === 0 ? null : (
                  <>
                    <Dot />
                    {t('shared.office.km', 'about {km} km', { km: say.number(Math.round(line.way.km)) })}
                  </>
                )}
                {last === null ? null : (
                  <>
                    <Dot />
                    {t('round.last', 'the last one at about {time}', { time: say.time(last) })}
                  </>
                )}
              </>
            ) : (
              <>
                <b>{t('shared.office.doneOf', '{done} of {all}', { done: say.number(line.over.filter(isOver).length + answered), all: say.number(all + one.left.length) })}</b>
                {!out || one.heard === null ? null : (
                  <>
                    <Dot />
                    {t('shared.office.heard', 'last heard {time}', { time: say.time(one.heard) })}
                  </>
                )}
                {round.backAt === null ? null : (
                  <>
                    <Dot />
                    {t('round.back', 'back {time}', { time: say.time(round.backSaidAt ?? round.backAt) })}
                  </>
                )}
              </>
            )}
            {due.length === 0 ? null : (
              <>
                <Dot />
                {out || !changes ? t('round.moneyOf', '{all} to collect at the doors, {taken} of it at those delivered', { taken: amounts.sum(taken), all: amounts.sum(due) }) : t('round.money', '{all} to collect at the doors', { all: amounts.sum(due) })}
                {less === 0 ? null : (
                  <>
                    <Dot />
                    <span className="dvo-in-warn">{t('round.moneyLess', '{count, plural, one {at # door not all of it was paid} other {at # doors not all of it was paid}}', { count: less })}</span>
                  </>
                )}
              </>
            )}
          </p>
          {planning && missing !== null ? (
            <p id="round-why" className="dvo-mut">
              {missing}
            </p>
          ) : null}
          {round.note === '' ? null : <p className="dvo-any dvo-mut">{t('round.note', 'Note for the driver: {note}', { note: round.note })}</p>}
          {round.endReason === '' ? null : <p className="dvo-any dvo-mut">{t('round.ended', 'Ended early: {reason}', { reason: round.endReason })}</p>}
        </section>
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
        {none ? (
          <Note tone="pos" icon="circle-check" title={t('round.fine', 'This order is fine as it is.')} action={<IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={() => setNone(false)} />}>
            {t('round.fine.body', 'No other order found is shorter or keeps more windows.')}
          </Note>
        ) : null}
        {changes && van?.barred === true ? (
          <Refused title={t('shared.office.vanBarred', '{van} must not drive.', { van: van.name })}>{van.fault === null ? null : van.fault.since === null ? van.fault.text : t('shared.office.fault', '{fault}, since {day}.', { fault: van.fault.text, day: say.moment(van.fault.since) })}</Refused>
        ) : null}
        {planning || state === 'ready' ? <Heeds t={t} say={say} day={round.day} heeds={heedsOf(shop, round, line.open)} /> : null}
        {planning && more > 0 ? (
          <Note tone="warn" icon="triangle-alert" title={t('shared.office.over', '{count, plural, one {One more than usual.} other {# more than usual.}}', { count: more })}>
            {t('shared.office.overBody', '{van} takes about {count} stops. You can leave it so.', { van: van!.name, count: say.number(van!.maxStops!) })}
          </Note>
        ) : null}
        {changes && late > 0 && offered === null ? (
          <Note tone="warn" icon="clock-alert" title={t('shared.office.outside', '{count, plural, one {# stop is outside its window} other {# stops are outside their window}}', { count: late })} />
        ) : null}
        {changes && noPin.length > 0 ? (
          <Note
            tone="warn"
            icon="map-pin-off"
            title={t('round.noPins', '{count, plural, one {# stop has no pin.} other {# stops have no pin.}}', { count: noPin.length })}
            action={
              <Btn icon="map-pin" disabled={busy} onClick={() => setPin(noPin[0]!.id)}>
                {t('round.firstPin', 'Set the first pin')}
              </Btn>
            }
          >
            {t('round.noPins.body', 'A suggested order puts them at the end, and nobody can say when the van is there.')}
          </Note>
        ) : null}
        {changes && noPin.length === 0 && rough.length > 0 ? (
          <Note
            tone="info"
            icon="map-pin"
            title={t('round.rough', '{count, plural, one {Of # stop only the town is known.} other {Of # stops only the town is known.}}', { count: rough.length })}
            action={
              <Btn icon="map-pin" disabled={busy} onClick={() => setPin(rough[0]!.id)}>
                {t('round.firstPin', 'Set the first pin')}
              </Btn>
            }
          >
            {t('round.rough.body', 'Their place in the order and their time are rough until a pin is set.')}
          </Note>
        ) : null}
        {state === 'ready' && round.releasedAt !== null ? (
          <Note tone="info" icon="bell" title={t('round.releasedAt', 'Released: {time}.', { time: say.moment(round.releasedAt) })}>
            {sentences(t, ...after.map((stop) => t('round.after', 'Stop {number} came after that.', { number: say.number(line.numbers.get(stop.id)!) })))}
          </Note>
        ) : null}
        {out ? (
          <Note tone="info" icon="truck" title={t('round.out', 'This round is out.')}>
            {driver === null ? t('round.out.nobody', 'What is done stays where it is.') : t('round.out.body', 'What is done stays where it is. When you move an open stop, {name} sees “Your round has changed”.', { name: firstName(driver) })}
          </Note>
        ) : null}
        <div className={`dvo-round${out ? ' live' : ''}`} style={size === 'wide' && !split ? { gridTemplateColumns: 'minmax(0,1fr)' } : {}}>
          {split ? null : right}
          {all === 0 && gone.length === 0 && one.left.length === 0 ? (
            <section className="dvo-card">
              <Empty icon="inbox" title={t('round.empty', 'No stop is on this round yet.')} action={<Btn look="p" onClick={() => go(dayPath(round.day))}>{t('round.toDay', 'To the day')}</Btn>} />
            </section>
          ) : (
            <StopList
              t={t}
              say={say}
              round={round}
              line={line}
              gone={gone}
              items={one.items}
              busy={busy}
              narrow={size === 'narrow'}
              goods={size === 'wide' && !split && one.items.length > 0}
              mayMove={changes}
              onOrder={order}
              onSay={tell}
              onGo={go}
              onOff={off}
              onPin={(stop) => setPin(stop.id)}
              moveMenu={(stop, leave) =>
                out
                  ? null
                  : beside
                      .filter((other) => other.id !== round.id && (other.state === 'planning' || other.state === 'ready' || other.state === 'out'))
                      .map((other) => (
                        <PickRow
                          key={other.id}
                          icon="truck"
                          onClick={() => {
                            leave();
                            void run(async () => {
                              const there = data.day!.stops.filter((held) => held.runId === other.id);
                              const { missed } = await acts.putStops(ports, other, there, [stop], { zone: say.zone, now: Date.now() });
                              if (missed[0] !== undefined) throw acts.movedOn(missed[0].error) ? new acts.Meanwhile('stop') : new Error(missed[0].error.message);
                              setDone({ words: t('round.movedTo', '{name} is on “{round}” now.', { name: nameOf(t, stop), round: roundName(t, other) }) });
                            });
                          }}
                        >
                          {t('round.moveTo', 'To “{round}”', { round: roundName(t, other) })}
                        </PickRow>
                      ))
              }
            />
          )}
          {split ? right : null}
        </div>
        {pinned === undefined ? null : (
          <PinBox
            key={pinned.id}
            t={t}
            shop={shop}
            round={round}
            stop={pinned}
            busy={busy}
            {...(wanting.length > 1 && wanting.includes(pinned) ? { more: t('round.pinsLeft', '({count} without a pin)', { count: say.number(wanting.length) }) } : {})}
            onClose={() => setPin(null)}
            onSave={(where) =>
              void run(() => acts.setPin(ports, pinned, where).then(() => undefined)).then((ok) => {
                // From one that has none to the next: ten pins are ten links pasted.
                if (ok) setPin(wanting.includes(pinned) ? (wanting.find((stop) => stop.id !== pinned.id && stop.door !== pinned.door)?.id ?? null) : null);
              })
            }
          />
        )}
        {open === 'edit' ? (
          <EditBox
            t={t}
            zone={say.zone}
            round={round}
            busy={busy}
            onClose={() => setOpen(null)}
            onSave={(values) => {
              setOpen(null);
              void run(() => acts.changeRound(ports, round, values));
            }}
          />
        ) : null}
      </div>
    </PageFrame>
  );
}

/** The start of a round, kept once it is typed to its end. */
function LeavesAt({ t, value, disabled, onTime }: { t: AddOnTranslate; value: string; disabled: boolean; onTime: (time: string) => void }): ReactNode {
  const [typed, setTyped] = useState<string | null>(null);
  const keep = (): void => {
    if (typed !== null && /^\d{2}:\d{2}$/.test(typed) && typed !== value) onTime(typed);
    setTyped(null);
  };
  return (
    <span className="dvo-sel dvo-search" style={{ width: isTouch() ? 164 : 142 }}>
      <Icon name="clock" />
      <input type="time" className="dvo-in" style={{ paddingInlineStart: 36, paddingInlineEnd: 8 }} aria-label={t('round.leaves', 'Leaves at')} value={typed ?? value} disabled={disabled} onChange={(event) => setTyped(event.target.value)} onBlur={keep} onKeyDown={(event) => event.key === 'Enter' && keep()} />
    </span>
  );
}

function CloseTalk({ t, left, busy, onLeave, onClose }: { t: AddOnTranslate; left: number; busy: boolean; onLeave: () => void; onClose: (reason: string) => void }): ReactNode {
  const [reason, setReason] = useState('');
  return (
    <Pop title={t('round.close', 'Close this round')} talk width={330} onClose={onLeave}>
      <div className="dvo-col">
        <p>
          <b>{left === 0 ? t('round.close.ask', 'Close this round?') : t('round.close.open', '{count, plural, one {# stop has no answer yet.} other {# stops have no answer yet.}}', { count: left })}</b>
          <br />
          {left === 0 ? t('round.close.body', 'It disappears from the driver’s phone.') : t('round.close.openBody', 'The round disappears from the driver’s phone. The stops wait under “Not finished” until somebody says what became of them.')}
        </p>
        {left === 0 ? null : <Text label={t('round.close.why', 'Why it ends now')} value={reason} onText={setReason} maxLength={300} autoFocus />}
        <div className="dvo-row dvo-wrap">
          <Btn look="p" icon="lock" disabled={busy || (left > 0 && reason.trim() === '')} onClick={() => onClose(reason.trim())}>
            {t('round.close.now', 'Close it')}
          </Btn>
          <Btn onClick={onLeave}>{t('shared.office.cancel', 'Go back')}</Btn>
        </div>
      </div>
    </Pop>
  );
}

function EditBox({ t, zone, round, busy, onClose, onSave }: { t: AddOnTranslate; zone: string; round: Round; busy: boolean; onClose: () => void; onSave: (values: acts.RoundChange) => void }): ReactNode {
  const [name, setName] = useState(round.name);
  // Without a name of its own it is called by its number again.
  const called = roundName(t, { ...round, name: '' });
  const [note, setNote] = useState(round.note);
  const [back, setBack] = useState(timeAt(zone, round.endsAt));
  const save = (event: FormEvent): void => {
    event.preventDefault();
    const typed = isDay(round.day) && /^\d{2}:\d{2}$/.test(back) ? momentIn(zone, round.day, back) : round.endsAt;
    const end = typed <= round.startsAt ? typed + 24 * HOUR : typed;
    onSave({ ...(name.trim() === round.name ? {} : { name: name.trim() === '' ? null : name.trim() }), ...(note === round.note ? {} : { note: note.trim() === '' ? null : note.trim() }), ...(back === timeAt(zone, round.endsAt) ? {} : { ends_at: iso(end) }) });
  };
  return (
    <Over title={t('round.edit', 'Name, note and times')} closeLabel={t('shared.office.close', 'Close')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          <Text label={t('round.name', 'Name')} value={name} onText={setName} maxLength={80} placeholder={called} autoFocus />
          <Text label={t('round.noteFor', 'Note for the driver')} value={note} onText={setNote} maxLength={500} area />
          <Text label={t('round.backBy', 'Back by')} value={back} onText={setBack} type="time" />
          <p className="dvo-mut">{t('round.backBy.hint', 'Until then the van and the driver are taken.')}</p>
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.office.cancel', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy}>
            {t('shared.office.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}

/** What stands in the van again: stops not delivered or taken back, and what was missing or broken at a door. */
function CameBack({ t, say, one, shop, onGo }: { t: AddOnTranslate; say: ReturnType<typeof useSay>; one: OneRound; shop: Shop; onGo: (to: string) => void }): ReactNode {
  if (one.round.state === 'planning' || one.round.state === 'ready') return null;
  const here = one.stops.filter((stop) => stop.state === 'failed' || stop.state === 'withdrawn' || (stop.recalled && stop.state !== 'delivered'));
  // Delivered since by somebody's word, it did not come back; on another van since, it did.
  const left = one.left.filter((stop) => stop.state !== 'delivered' || stop.runId !== null);
  const stops = [...here, ...left];
  const broken = one.items.filter((item) => !item.gone && (item.short > 0 || item.damaged > 0) && one.stops.some((stop) => stop.id === item.stopId));
  const why = (stop: Stop): string => {
    if (!left.includes(stop)) return stop.state === 'failed' && !stop.recalled ? outcomeOf(t, shop, stop, say.locale) : t('shared.office.stop.withdrawn', 'Called back');
    const last = lastSaid(one.said.filter((said) => said.stopId === stop.id && said.what === 'try'));
    return last === null ? t('shared.office.unanswered', 'No answer from the driver') : reasonName(shop, { id: last.reasonId ?? '' }, say.locale);
  };
  if (stops.length === 0 && broken.length === 0) return null;
  const link = (stop: Stop | undefined): ReactNode =>
    stop === undefined ? null : (
      <a
        href={stopPath(stop.id)}
        onClick={(event) => {
          event.preventDefault();
          onGo(stopPath(stop.id));
        }}
      >
        <bdi>{nameOf(t, stop)}</bdi>
      </a>
    );
  return (
    <section className="dvo-card" data-part="came-back">
      <div className="dvo-row dvo-wrap" style={{ padding: '14px 18px 11px' }}>
        <h2 className="dvo-h dvo-grow">{one.round.state === 'out' ? t('round.comesBack', 'What comes back ({count})', { count: say.number(stops.length + broken.length) }) : t('round.cameBack', 'What came back ({count})', { count: say.number(stops.length + broken.length) })}</h2>
        {stops.some((stop) => stop.state === 'failed' || (stop.state === 'waiting' && stop.againOn === null)) ? (
          <Btn icon="clipboard-list" onClick={() => onGo(notFinishedPath())}>
            {t('round.toUnfinished', 'Give it another day')}
          </Btn>
        ) : null}
      </div>
      <ul>
        {stops.map((stop) => (
          <li key={stop.id} className="dvo-row" style={{ padding: '8px 18px', borderTop: '1px solid var(--border)' }}>
            <span className="dvo-grow dvo-any">
              {link(stop)}
              <span className="dvo-mut"> {listed(t, one.items.filter((item) => item.stopId === stop.id && !item.gone).map((item) => item.name)) || (stop.parcels === null ? '' : t('round.parcels', '{count, plural, one {# parcel} other {# parcels}}', { count: stop.parcels }))}</span>
            </span>
            <span className="dvo-end">{why(stop)}</span>
          </li>
        ))}
        {broken.map((item) => (
          <li key={`item ${item.id}`} className="dvo-row" style={{ padding: '8px 18px', borderTop: '1px solid var(--border)' }}>
            <span className="dvo-grow">
              {link(one.stops.find((stop) => stop.id === item.stopId))}
              <span className="dvo-mut"> <bdi>{item.name}</bdi></span>
            </span>
            <span className="dvo-end">
              {lackedWords(t, item)}
              {item.note === '' ? null : <span className="dvo-mut"> <bdi>{item.note}</bdi></span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
