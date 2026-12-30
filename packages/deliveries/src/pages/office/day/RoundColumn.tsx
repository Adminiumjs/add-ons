/** One round of the day, as a column: its van, its driver, what is on it and when each is reached. */
import { useState, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { withoutWindow, type Window } from '../common/acts.ts';
import { choices } from '../common/choices.ts';
import { heedsOf } from '../common/heed.ts';
import { Heeds } from '../common/Heeds.tsx';
import { Btn, Chip, Dot, Icon, Note, Num, Pick, Pop, Refused, RunChip, StopChip } from '../common/parts.tsx';
import { ReleaseBox, tells } from '../common/Release.tsx';
import { whyNot } from '../common/why-not.ts';
import { inDoubt, inOrder, isOver, minutesLate, rides, type Round, type Shop, type Stop } from '../common/rows.ts';
import { nameOf, type Say } from '../common/say.ts';
import { lineOf, outside } from '../common/way.ts';
import { dayAt } from '../common/time.ts';
import { roundPath, stopPath } from '../common/where.ts';
import { DRAGGED } from './WaitingList.tsx';

export interface ColumnProps {
  t: AddOnTranslate;
  say: Say;
  shop: Shop;
  round: Round;
  name: string;
  rounds: readonly Round[];
  stops: readonly Stop[];
  fresh: ReadonlySet<string>;
  busy: boolean;
  /** Several rounds beside each other: a sign for a state, not its words. */
  tight: boolean;
  onVan: (id: string | null) => void;
  onDriver: (id: string | null) => void;
  onRelease: (windows: readonly Window[]) => void;
  onBack: () => void;
  onDrop: () => void;
  onPut: (ids: readonly string[]) => void;
  onGo: (to: string) => void;
}

/** A window over midnight names both its days, and is longer than a column is wide. */
const overnight = ({ from, to }: Stop, zone: string): boolean => from !== null && to !== null && dayAt(zone, from) !== dayAt(zone, to);

export function RoundColumn({ t, say, shop, round, name, rounds, stops, fresh, busy, tight, onVan, onDriver, onRelease, onBack, onDrop, onPut, onGo }: ColumnProps): ReactNode {
  const [over, setOver] = useState(false);
  const [asking, setAsking] = useState(false);
  const line = lineOf(shop, round, stops);
  const shown = [...line.over, ...line.open];
  const gone = stops.filter((one) => one.state === 'withdrawn' || one.state === 'cancelled').sort(inOrder);
  const van = shop.vans.find((one) => one.id === round.vanId);
  const { vans, drivers } = choices(t, shop, round, rounds);
  const open = round.state === 'planning' || round.state === 'ready' || round.state === 'out';
  const why = whyNot(t, shop, round, line.open.length, say.zone);
  const heeds = round.state === 'planning' || round.state === 'ready' ? heedsOf(shop, round, line.open) : [];
  const late = outside(line.way);
  const more = van !== undefined && van.maxStops !== null ? shown.length - van.maxStops : 0;
  const about = (id: string) => line.way.stops.find((one) => one.id === id);
  const link = (to: string, words: ReactNode, look = 'dvo-plain'): ReactNode => (
    <a
      href={to}
      className={look}
      onClick={(event) => {
        event.preventDefault();
        onGo(to);
      }}
    >
      {words}
    </a>
  );
  return (
    <section
      className={`dvo-card${over ? ' over' : ''}`}
      aria-label={name}
      data-round={round.id}
      onDragOver={(event) => {
        if (!open || !event.dataTransfer.types.includes(DRAGGED)) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={(event) => {
        if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setOver(false);
      }}
      onDrop={(event) => {
        setOver(false);
        if (!open) return;
        event.preventDefault();
        onPut(JSON.parse(event.dataTransfer.getData(DRAGGED) || '[]') as string[]);
      }}
    >
      <div className="dvo-head">
        <div className="dvo-row" style={{ gap: 8 }}>
          <h2 className="dvo-h dvo-grow dvo-cut">{link(roundPath(round.id), <bdi>{name}</bdi>)}</h2>
          <RunChip t={t} state={round.state} />
        </div>
        <Pick icon="truck" label={t('shared.office.van', 'Van')} value={round.vanId ?? ''} options={vans} warn={round.vanId === null || van?.barred === true} disabled={busy || !open} onPick={(id) => onVan(id === '' ? null : id)} />
        <Pick icon="user-round" label={t('shared.office.driver', 'Driver')} value={round.driverId ?? round.droveId ?? ''} options={drivers} warn={open && round.driverId === null} disabled={busy || !open} onPick={(id) => onDriver(id === '' ? null : id)} />
        <p>
          <b>{t('shared.office.stops', '{count, plural, one {# stop} other {# stops}}', { count: Math.max(shown.length, round.all) })}</b>
          <Dot />
          {t('day.from', 'from {time}', { time: say.time(round.startsAt) })}
          {round.state !== 'out' ? null : (
            <>
              <Dot />
              {t('shared.office.doneOf', '{done} of {all}', { done: say.number(round.done + round.failed), all: say.number(round.all) })}
            </>
          )}
          {round.state !== 'done' && round.state !== 'closed' ? null : (
            <>
              <Dot />
              {t('day.strip.delivered', '{done} of {all} delivered', { done: say.number(round.done), all: say.number(round.all) })}
            </>
          )}
        </p>
        {round.state === 'planning' && van?.barred === true ? (
          <Refused title={t('shared.office.vanBarred', '{van} must not drive.', { van: van.name })}>{van.fault === null ? null : van.fault.since === null ? van.fault.text : t('shared.office.fault', '{fault}, since {day}.', { fault: van.fault.text, day: say.moment(van.fault.since) })}</Refused>
        ) : null}
        <Heeds t={t} say={say} day={round.day} heeds={heeds} />
        {open && more > 0 ? (
          <Note tone="warn" icon="triangle-alert" title={t('shared.office.over', '{count, plural, one {One more than usual.} other {# more than usual.}}', { count: more })}>
            {t('shared.office.overBody', '{van} takes about {count} stops. You can leave it so.', { van: van!.name, count: say.number(van!.maxStops!) })}
          </Note>
        ) : null}
        {open && late > 0 ? (
          <p className="dvo-row dvo-in-warn" style={{ gap: 7, alignItems: 'flex-start', fontWeight: 600 }}>
            <Icon name="clock-alert" />
            <span>{t('shared.office.outside', '{count, plural, one {# stop is outside its window} other {# stops are outside their window}}', { count: late })}</span>
          </p>
        ) : null}
        {round.state === 'planning' ? (
          <div style={{ position: 'relative' }}>
            <Btn look={why === null ? 'p w' : 'w'} icon="send" aria-disabled={why !== null || busy} aria-describedby={`why-${round.id}`} onClick={() => (withoutWindow(line).length > 0 || heeds.length > 0 ? setAsking(true) : onRelease([]))}>
              {t('shared.office.release', 'Release')}
            </Btn>
            <p id={`why-${round.id}`} className="dvo-mut dvo-small" style={{ marginTop: 6 }}>
              {why ?? tells(t, shop, round, line.open)}
            </p>
            {asking ? (
              <Pop title={t('shared.office.release', 'Release')} talk width={310} onClose={() => setAsking(false)}>
                <ReleaseBox
                  t={t}
                  say={say}
                  shop={shop}
                  round={round}
                  line={line}
                  busy={busy}
                  onClose={() => setAsking(false)}
                  onRelease={(windows) => {
                    setAsking(false);
                    onRelease(windows);
                  }}
                />
              </Pop>
            ) : null}
          </div>
        ) : null}
        {round.state === 'ready' ? (
          <Btn look="w" icon="pencil" disabled={busy} onClick={onBack}>
            {t('shared.office.back', 'Back to planning')}
          </Btn>
        ) : null}
        {round.state === 'planning' && !stops.some(rides) ? (
          <Btn look="g w" icon="trash-2" disabled={busy} onClick={onDrop}>
            {t('shared.office.drop', 'Remove this round')}
          </Btn>
        ) : null}
      </div>
      {shown.length === 0 ? null : (
        <div className="dvo-legend">
          <span>{t('day.legend', 'Stop, town, window')}</span>
          {open ? <span>{t('shared.office.about', 'There at about')}</span> : null}
        </div>
      )}
      <ol>
        {shown.map((stop) => {
          const there = about(stop.id);
          return (
            <li
              key={stop.id}
              className={`dvo-stop${fresh.has(stop.id) ? ' fresh' : ''}`}
              data-stop={stop.id}
              draggable={round.state === 'planning' || round.state === 'ready' || stop.state === 'failed'}
              onDragStart={(event) => {
                event.dataTransfer.setData(DRAGGED, JSON.stringify([stop.id]));
                event.dataTransfer.effectAllowed = 'move';
              }}
            >
              <Num strong>{say.number(line.numbers.get(stop.id)!)}</Num>
              <span style={{ lineHeight: 1.4 }}>
                <span style={{ display: 'block', fontWeight: 600 }}>
                  {link(stopPath(stop.id), <bdi>{nameOf(t, stop)}</bdi>)}
                </span>
                <span className="dvo-mut dvo-small" style={{ display: 'block' }}>
                  <bdi>{stop.town}</bdi>
                  {tight ? null : <Dot />}
                  <span className={overnight(stop, say.zone) ? 'dvo-wraps' : 'dvo-nw'} style={tight ? { display: 'block' } : {}}>{stop.from === null || stop.to === null ? t('shared.office.noWindow', 'no window') : <Num>{say.span(stop.from, stop.to)}</Num>}</span>
                </span>
                {minutesLate(stop) > 0 ? <Chip tone="warn" icon="clock">{t('shared.office.comesLate', 'About {count} min late', { count: minutesLate(stop) })}</Chip> : null}
                {stop.changedAt !== null && !isOver(stop) && !inDoubt(stop) && !stop.recalled ? <Chip tone="info" icon="pencil">{t('shared.office.changed', 'Changed {time}', { time: say.time(stop.changedAt) })}</Chip> : null}
              </span>
              {isOver(stop) || inDoubt(stop) || stop.recalled || stop.state === 'on_way' ? (
                <StopChip t={t} state={stop.state} recalled={stop.recalled} small={tight} />
              ) : stop.place === null && there?.at === null ? (
                <Chip tone="warn" icon="map-pin-off">{t('shared.office.noPin', 'No pin')}</Chip>
              ) : there?.at === null || there === undefined || !open ? (
                <span />
              ) : (
                <span className={`dvo-about${there.late > 0 ? ' out' : ''}`}>
                  {there.late > 0 ? <Icon name="clock-alert" size={14} /> : null}
                  <Num>{say.time(there.at)}</Num>
                </span>
              )}
            </li>
          );
        })}
        {gone.map((stop) => (
          <li key={stop.id} className="dvo-stop gone">
            <span />
            <span className="dvo-cut">{link(stopPath(stop.id), <bdi>{nameOf(t, stop)}</bdi>)}</span>
            <StopChip t={t} state={stop.state} small={tight} />
          </li>
        ))}
      </ol>
    </section>
  );
}
