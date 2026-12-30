/** The stops of a round in their order. Drawn by a finger or a mouse, moved with the arrow keys, or sent to a place from the menu. */
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { addressed, listed } from '../../shared/marks.ts';
import { Chip, Icon, IconBtn, isTouch, Num, PickRow, Pop, StopChip } from '../common/parts.tsx';
import { type Item, minutesLate, type Round, type Stop } from '../common/rows.ts';
import { nameOf, type Say } from '../common/say.ts';
import type { Line } from '../common/way.ts';
import { stopPath } from '../common/where.ts';

export const moved = (ids: readonly string[], id: string, to: number): string[] => {
  const left = ids.filter((one) => one !== id);
  left.splice(Math.max(0, Math.min(left.length, to)), 0, id);
  return left;
};
/** What scrolls when the list is longer than the window. */
function scroller(element: HTMLElement): HTMLElement | null {
  for (let at = element.parentElement; at !== null; at = at.parentElement) {
    if (at.scrollHeight > at.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  }
  return document.scrollingElement as HTMLElement | null;
}

export interface StopListProps {
  t: AddOnTranslate;
  say: Say;
  round: Round;
  line: Line;
  gone: readonly Stop[];
  items: readonly Item[];
  busy: boolean;
  narrow: boolean;
  goods: boolean;
  mayMove: boolean;
  onOrder: (ids: string[], said: string) => void;
  onSay: (words: string) => void;
  onGo: (to: string) => void;
  onOff: (stop: Stop) => void;
  onPin: (stop: Stop) => void;
  moveMenu: (stop: Stop, close: () => void) => ReactNode;
}

export function StopList({ t, say, round, line, gone, items, busy, narrow, goods, mayMove, onOrder, onSay, onGo, onOff, onPin, moveMenu }: StopListProps): ReactNode {
  // Nobody is on the way any more: no time is guessed.
  const ended = round.state === 'done' || round.state === 'closed';
  const ids = line.open.map((one) => one.id);
  const [held, setHeld] = useState<{ id: string; ids: string[]; keys: boolean } | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const list = useRef<HTMLOListElement>(null);
  const live = useRef(held);
  live.current = held;
  const key = ids.join();
  // The round is read again while a stop is lifted: what was held no longer fits it.
  useEffect(() => setHeld(null), [key]);
  const shown = held === null ? line.open : held.ids.flatMap((id) => line.open.find((one) => one.id === id) ?? []);
  // The number that belongs to each place among those still open.
  const numbers = ids.map((id) => line.numbers.get(id)!);
  const all = say.number(Math.max(line.over.length + ids.length, ...numbers));

  const drop = (keep: boolean): void => {
    const now = live.current;
    setHeld(null);
    if (now === null) return;
    const stop = line.open.find((one) => one.id === now.id)!;
    if (!keep || now.ids.join() === key) return onSay(t('round.lift.left', '{name} stays where it was.', { name: nameOf(t, stop) }));
    onOrder(now.ids, t('round.lift.put', '{name} is stop {place} now.', { name: nameOf(t, stop), place: say.number(numbers[now.ids.indexOf(now.id)]!) }));
  };
  const onKey = (event: KeyboardEvent<HTMLButtonElement>, stop: Stop): void => {
    const step = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (held === null) {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        if (busy || !mayMove) return;
        setHeld({ id: stop.id, ids, keys: true });
        onSay(t('round.lift', '{name} is lifted, place {place} of {all}.', { name: nameOf(t, stop), place: say.number(numbers[ids.indexOf(stop.id)]!), all }));
      } else if (step !== 0) {
        event.preventDefault();
        const grips = [...(list.current?.querySelectorAll<HTMLButtonElement>('.dvo-grip') ?? [])];
        grips[grips.indexOf(event.currentTarget) + step]?.focus();
      }
      return;
    }
    if (event.key === 'Escape' || event.key === 'Tab') {
      event.stopPropagation();
      return drop(false);
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      return drop(true);
    }
    const now = held.ids.indexOf(held.id);
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? held.ids.length - 1 : now + step;
    if (to === now || to < 0 || to >= held.ids.length) return;
    event.preventDefault();
    setHeld({ ...held, ids: moved(held.ids, held.id, to) });
    onSay(t('round.lift.place', 'Place {place} of {all}.', { place: say.number(numbers[to]!), all }));
  };
  // The row that was moved keeps the keyboard.
  useEffect(() => {
    if (held?.keys === true) list.current?.querySelector<HTMLElement>(`[data-stop="${held.id}"] .dvo-grip`)?.focus();
  }, [held]);

  const grab = (event: PointerEvent<HTMLButtonElement>, stop: Stop): void => {
    if (busy || !mayMove || event.button !== 0 || list.current === null) return;
    // Held by the list and not by the dots: those move in the page as the row does, and a finger's way would end there.
    const grip = list.current;
    const finger = event.pointerId;
    const pane = scroller(grip);
    let y = event.clientY;
    let on = false;
    let frame = 0;
    const look = (): void => {
      const rows = [...(list.current?.querySelectorAll<HTMLElement>('[data-open]') ?? [])];
      const now = live.current;
      if (now === null || rows.length === 0) return;
      const over = rows.findIndex((row) => y < row.getBoundingClientRect().bottom);
      const to = over === -1 ? rows.length - 1 : over;
      if (to !== now.ids.indexOf(stop.id)) setHeld({ ...now, ids: moved(now.ids, stop.id, to) });
    };
    // Near the edge of the window the list goes by under the finger.
    const roll = (): void => {
      const near = y < 110 ? y - 110 : y > window.innerHeight - 70 ? y - window.innerHeight + 70 : 0;
      if (near !== 0) {
        pane?.scrollBy(0, near / 5);
        look();
      }
      frame = requestAnimationFrame(roll);
    };
    const move = (at: globalThis.PointerEvent): void => {
      if (at.pointerId !== finger) return;
      if (!on && Math.abs(at.clientY - y) < 4) return;
      y = at.clientY;
      if (!on) {
        on = true;
        setHeld({ id: stop.id, ids, keys: false });
        frame = requestAnimationFrame(roll);
        return;
      }
      look();
    };
    const end = (keep: boolean) => (at: globalThis.PointerEvent): void => {
      if (at.pointerId !== finger) return;
      cancelAnimationFrame(frame);
      grip.removeEventListener('pointermove', move);
      grip.removeEventListener('pointerup', put);
      grip.removeEventListener('pointercancel', leave);
      if (on) drop(keep);
    };
    const [put, leave] = [end(true), end(false)];
    grip.setPointerCapture?.(finger);
    grip.addEventListener('pointermove', move);
    grip.addEventListener('pointerup', put);
    grip.addEventListener('pointercancel', leave);
  };

  const name = (stop: Stop): ReactNode => (
    <a
      href={stopPath(stop.id)}
      className="dvo-plain dvo-any"
      style={{ fontWeight: 600 }}
      onClick={(event) => {
        event.preventDefault();
        onGo(stopPath(stop.id));
      }}
    >
      <bdi>{nameOf(t, stop)}</bdi>
    </a>
  );
  const place = (stop: Stop, at: number | null, over: boolean): ReactNode => {
    const there = line.way.stops.find((one) => one.id === stop.id);
    const late = !over && !ended && (there?.late ?? 0) > 0;
    const window = stop.from === null || stop.to === null ? t('shared.office.noWindow', 'no window') : <Num>{say.span(stop.from, stop.to)}</Num>;
    const things = items.filter((one) => one.stopId === stop.id && !one.gone).map((one) => one.name);
    return (
      <>
        <Num strong>{at === null ? '' : say.number(at)}</Num>
        <span style={{ minWidth: 0, lineHeight: 1.4 }}>
          {name(stop)}
          <span className="dvo-mut dvo-small dvo-any" style={{ display: 'block' }}>
            <bdi>{addressed(stop.line1, stop.town)}</bdi>
          </span>
          {narrow ? <span className="dvo-mut dvo-small dvo-wraps">{window}</span> : null}
          {late ? (
            <span className="dvo-in-warn dvo-small" style={{ display: 'block', fontWeight: 600 }}>
              {t('round.windowEnds', 'The window ends at {time}', { time: say.time(stop.to!) })}
            </span>
          ) : null}
          {!over && !late && minutesLate(stop) > 0 ? <Chip tone="warn" icon="clock">{t('shared.office.comesLate', 'About {count} min late', { count: minutesLate(stop) })}</Chip> : null}
          {!over && stop.place?.by === 'town' ? <Chip tone="warn" icon="map-pin">{t('shared.office.townOnly', 'Town only')}</Chip> : null}
          {!over && stop.changedAt !== null && !stop.recalled ? <Chip tone="info" icon="pencil">{t('shared.office.changed', 'Changed {time}', { time: say.time(stop.changedAt) })}</Chip> : null}
        </span>
        {goods ? <span className="dvo-mut dvo-cut">{listed(t, things)}</span> : null}
        {narrow ? null : <span className="dvo-mut dvo-small">{window}</span>}
        <span className="dvo-row" style={{ gap: 4, justifyContent: 'flex-end', position: 'relative' }}>
          {over || stop.recalled || stop.state === 'on_way' ? (
            <StopChip t={t} state={stop.state} recalled={stop.recalled} />
          ) : ended ? (
            <Chip tone="warn" icon="circle-alert">{t('shared.office.noAnswer', 'No answer')}</Chip>
          ) : there === undefined || there.at === null ? (
            stop.place === null ? <Chip tone="warn" icon="map-pin-off">{t('shared.office.noPin', 'No pin')}</Chip> : null
          ) : (
            <span className={`dvo-about${late ? ' out' : ''}`}>
              {late ? <Icon name="clock-alert" size={14} /> : null}
              <Num>{say.time(there.at)}</Num>
            </span>
          )}
          {over || !mayMove ? null : (
            <>
              <IconBtn icon="ellipsis-vertical" look="g" label={t('round.more', 'More for {name}', { name: nameOf(t, stop) })} aria-expanded={menu === stop.id} disabled={busy} style={{ width: 28 }} onClick={() => setMenu(menu === stop.id ? null : stop.id)} />
              {menu === stop.id ? (
                <Pop title={t('round.more', 'More for {name}', { name: nameOf(t, stop) })} onClose={() => setMenu(null)}>
                  {[
                    { icon: 'arrow-up-to-line', words: t('round.toStart', 'To the start'), to: 0 },
                    { icon: 'arrow-down-to-line', words: t('round.toEnd', 'To the end'), to: ids.length - 1 },
                  ].map((one) => (
                    <PickRow
                      key={one.icon}
                      icon={one.icon}
                      disabled={ids[one.to] === stop.id}
                      onClick={() => {
                        setMenu(null);
                        onOrder(moved(ids, stop.id, one.to), t('round.lift.put', '{name} is stop {place} now.', { name: nameOf(t, stop), place: say.number(numbers[one.to]!) }));
                      }}
                    >
                      {one.words}
                    </PickRow>
                  ))}
                  <PickRow
                    icon="map-pin"
                    onClick={() => {
                      setMenu(null);
                      onPin(stop);
                    }}
                  >
                    {stop.place === null ? t('round.setPin', 'Set the pin') : t('round.movePin', 'Move the pin')}
                  </PickRow>
                  {moveMenu(stop, () => setMenu(null))}
                  {stop.recalled ? null : (
                    <PickRow
                      icon="undo-2"
                      onClick={() => {
                        setMenu(null);
                        onOff(stop);
                      }}
                    >
                      {round.state === 'out' ? t('round.callBack', 'Do not deliver it') : t('round.takeOff', 'Take it off this round')}
                    </PickRow>
                  )}
                </Pop>
              ) : null}
            </>
          )}
        </span>
      </>
    );
  };
  const lifted = held?.keys === true ? line.open.find((one) => one.id === held.id) : undefined;
  return (
    <section className="dvo-card" aria-label={t('round.list', 'Stops in their order')}>
      <div className="dvo-legend" style={{ borderTop: 0, borderRadius: '14px 14px 0 0', padding: '8px 16px' }}>
        <span>{mayMove && ids.length > 1 ? isTouch() ? t('round.hint.touch', 'Drag the dots to change the order.') : t('round.hint', 'Drag to change the order, or use the arrow keys.') : ''}</span>
        <span className="dvo-nw">{ended ? t('round.windowHead', 'Window') : t('shared.office.about', 'There at about')}</span>
      </div>
      {lifted === undefined ? null : (
        <p className="dvo-row" style={{ background: 'var(--accent-soft)', borderTop: '1px solid var(--border)', padding: '9px 16px' }}>
          <Icon name="grip-vertical" />
          <span>
            <b>{t('round.lift', '{name} is lifted, place {place} of {all}.', { name: nameOf(t, lifted), place: say.number(numbers[held!.ids.indexOf(lifted.id)]!), all })}</b> {t('round.lift.keys', 'Arrow keys move it, Enter puts it down, Esc leaves it where it was.')}
          </span>
        </p>
      )}
      <ol ref={list}>
        {line.over.map((stop) => (
          <li key={stop.id} className={`dvo-place done${goods ? ' goods' : ''}`} data-stop={stop.id}>
            <span className="dvo-sub">
              <Icon name="lock" size={14} />
            </span>
            {place(stop, line.numbers.get(stop.id)!, true)}
          </li>
        ))}
        {shown.map((stop, at) => (
          <li key={stop.id} data-open className={`dvo-place${goods ? ' goods' : ''}${held?.id === stop.id ? ' held' : ''}`} data-stop={stop.id}>
            {mayMove ? (
              <button type="button" className="dvo-grip" aria-pressed={held?.id === stop.id} aria-label={t('round.grip', 'Move {name}, stop {place}', { name: nameOf(t, stop), place: say.number(numbers[at]!) })} onKeyDown={(event) => onKey(event, stop)} onPointerDown={(event) => grab(event, stop)}>
                <Icon name="grip-vertical" />
              </button>
            ) : (
              <span />
            )}
            {place(stop, numbers[at]!, false)}
          </li>
        ))}
        {gone.map((stop) => (
          <li key={stop.id} className={`dvo-place done${goods ? ' goods' : ''}`} data-stop={stop.id}>
            <span />
            {place(stop, null, true)}
          </li>
        ))}
      </ol>
    </section>
  );
}
