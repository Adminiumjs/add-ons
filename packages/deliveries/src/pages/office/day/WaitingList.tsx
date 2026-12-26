/** The orders that are on no round yet, by the day they are wished for: ticked, dragged, or found by name. */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { addressed, dotted } from '../../shared/marks.ts';
import type { Ports } from '../common/ports.ts';
import { Btn, Chip, Empty, Icon, Num, Pick, Pop, StopChip } from '../common/parts.tsx';
import { dayFor, type Round, type Stop } from '../common/rows.ts';
import { nameOf, type Say } from '../common/say.ts';
import { findStops } from '../common/load.ts';
import { stopPath } from '../common/where.ts';

export const DRAGGED = 'application/x-deliveries-stops';

export interface WaitingProps {
  t: AddOnTranslate;
  say: Say;
  ports: Ports;
  day: string;
  stops: readonly Stop[];
  rounds: readonly Round[];
  roundName: (round: Round) => string;
  ticked: ReadonlySet<string>;
  onTick: (ids: ReadonlySet<string>) => void;
  target: Round | null;
  busy: boolean;
  compact: boolean;
  onPut: (round: Round | null) => void;
  onOtherDay: () => void;
  onGo: (to: string) => void;
  menu: ReactNode;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  closer?: ReactNode;
  /** What stands here while there is nothing at all yet. */
  empty?: ReactNode;
}

const townOf = (stop: Stop): string => [stop.postcode, stop.town].filter((one) => one !== '').join(' ');
const meets = (stop: Stop, words: string): boolean => [stop.name, stop.line1, stop.postcode, stop.town, stop.reference].some((one) => one.toLowerCase().includes(words));
/** By the day first, then as a van would go through the towns. */
const byPlace = (a: Stop, b: Stop): number => a.postcode.localeCompare(b.postcode) || a.town.localeCompare(b.town) || (a.door !== '' && a.door === b.door ? 0 : a.name.localeCompare(b.name)) || Number(a.id) - Number(b.id);

function Mark({ t, stop }: { t: AddOnTranslate; stop: Stop }): ReactNode {
  if (stop.needsLook) return <Chip tone="danger" icon="circle-alert">{t('day.mark.look', 'Look at it')}</Chip>;
  if (stop.place === null) return <Chip tone="warn" icon="map-pin-off">{t('day.mark.noPin', 'No pin')}</Chip>;
  if (stop.place.by === 'town') return <Chip tone="warn" icon="map-pin">{t('shared.office.townOnly', 'Town only')}</Chip>;
  if (stop.tries > 0) return <Chip tone="info" icon="repeat">{t('day.mark.again', 'Again')}</Chip>;
  return null;
}

export function WaitingList(props: WaitingProps): ReactNode {
  const { t, say, ports, day, stops, ticked, onTick, target, busy, compact, onPut, onGo, roundName, menu, menuOpen, setMenuOpen, closer, empty } = props;
  const [typed, setTyped] = useState('');
  const [town, setTown] = useState('');
  const from = useRef<string | null>(null);
  const words = typed.trim().toLowerCase();
  const list = useMemo(() => stops.filter((one) => (words === '' || meets(one, words)) && (town === '' || townOf(one) === town)).sort((a, b) => (dayFor(a) ?? '9').localeCompare(dayFor(b) ?? '9') || byPlace(a, b)), [stops, words, town]);
  const towns = useMemo(() => [...new Map(stops.map((one) => [townOf(one), stops.filter((other) => townOf(other) === townOf(one)).length] as const))].filter(([name]) => name !== '').sort((a, b) => a[0].localeCompare(b[0])), [stops]);
  const groups = useMemo(() => [...new Set(list.map(dayFor))].map((wanted) => ({ wanted, stops: list.filter((one) => dayFor(one) === wanted) })), [list]);

  // Somebody asks on the phone: the same search looks at the stops that are on a round, or done, too.
  const [found, setFound] = useState<{ words: string; stops: readonly Stop[] } | null>(null);
  useEffect(() => {
    if (words.length < 2) return setFound(null);
    let here = true;
    const timer = setTimeout(() => {
      findStops(ports, typed, ['name', 'reference', 'phone']).then(
        (rows) => here && setFound({ words, stops: rows.filter((one) => one.state !== 'waiting') }),
        () => here && setFound(null),
      );
    }, 250);
    return () => {
      here = false;
      clearTimeout(timer);
    };
  }, [ports, typed, words]);

  const tick = (id: string, on: boolean, range: boolean): void => {
    const next = new Set(ticked);
    const [a, b] = [list.findIndex((one) => one.id === from.current), list.findIndex((one) => one.id === id)];
    const many = range && a !== -1 ? list.slice(Math.min(a, b), Math.max(a, b) + 1).map((one) => one.id) : [id];
    for (const one of many) {
      if (on) next.add(one);
      else next.delete(one);
    }
    from.current = id;
    onTick(next);
  };
  const tickAll = (ids: readonly string[], on: boolean): void => onTick(new Set(on ? [...ticked, ...ids] : [...ticked].filter((id) => !ids.includes(id))));
  const shift = useRef(false);
  const walk = (event: KeyboardEvent<HTMLElement>): void => {
    if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type === 'checkbox' && ticked.size > 0 && !busy) {
      event.preventDefault();
      onPut(target);
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const all = [...event.currentTarget.querySelectorAll<HTMLInputElement>('input[data-tick]')];
    const at = all.indexOf(document.activeElement as HTMLInputElement);
    if (at === -1) return;
    event.preventDefault();
    all[Math.max(0, Math.min(all.length - 1, at + (event.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  };
  const groupTitle = (wanted: string | null, count: number): string => {
    if (wanted === null) return t('day.group.none', 'No day wished ({count})', { count: say.number(count) });
    if (wanted < day) return t('day.group.before', 'Wanted {day}, not delivered yet ({count})', { day: say.day(wanted), count: say.number(count) });
    return t('day.group.wanted', 'Wanted {day} ({count})', { day: say.day(wanted), count: say.number(count) });
  };
  // A column nobody has anything in takes its place from the names.
  const parcels = stops.some((one) => one.parcels !== null);
  const shownTicks = list.filter((one) => ticked.has(one.id)).length;

  return (
    <>
      <div className="dvo-row" style={{ padding: '13px 16px 10px' }}>
        <h2 className="dvo-h dvo-grow">{t('day.waiting', 'Not on a round yet ({count})', { count: say.number(stops.length) })}</h2>
        {closer}
      </div>
      <div className="dvo-row" style={{ padding: '0 16px 12px' }}>
        <div className="dvo-search dvo-grow">
          <Icon name="search" size={15} />
          <input
            type="search"
            className="dvo-in"
            aria-label={t('day.search', 'Search')}
            placeholder={t('day.search.hint', 'Name, street, reference')}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              // Name, Enter, name, Enter: no hand leaves the keyboard.
              if (event.key === 'Enter' && words !== '' && list[0] !== undefined) {
                tick(list[0].id, true, false);
                event.currentTarget.select();
              } else if (event.key === 'Escape') setTyped('');
              else if (event.key === 'ArrowDown') {
                event.preventDefault();
                event.currentTarget.closest('[data-part="waiting"]')?.querySelector<HTMLInputElement>('input[data-tick]')?.focus();
              }
            }}
          />
        </div>
        <span style={{ width: 148, flexShrink: 0 }}>
          <Pick label={t('day.town', 'Town')} value={town} onPick={setTown} options={[{ value: '', label: t('day.town.all', 'All towns') }, ...towns.map(([name, count]) => ({ value: name, label: t('day.town.count', '{town} ({count})', { town: name, count: say.number(count) }) }))]} />
        </span>
      </div>
      <div className={`scroll${compact ? ' dvo-compact' : parcels ? '' : ' dvo-bare'}`} onKeyDown={walk}>
        {found === null || found.words !== words || found.stops.length === 0 ? null : (
          <div data-part="elsewhere">
            <div className="dvo-group">
              <b>{t('day.elsewhere', 'On a round, or done')}</b>
            </div>
            <ul>
              {found.stops.slice(0, 6).map((one) => (
                <li key={one.id} className="dvo-row dvo-wrap" style={{ padding: '7px 16px', borderTop: '1px solid var(--border)', minHeight: 40 }}>
                  <a
                    href={stopPath(one.id)}
                    className="dvo-grow dvo-cut"
                    onClick={(event) => {
                      event.preventDefault();
                      onGo(stopPath(one.id));
                    }}
                  >
                    <bdi>{nameOf(t, one)}</bdi>
                  </a>
                  <span className="dvo-mut dvo-small">{dotted(one.reference, one.runDay === null ? '' : say.day(one.runDay))}</span>
                  <StopChip t={t} state={one.state} recalled={one.recalled} />
                </li>
              ))}
            </ul>
          </div>
        )}
        {stops.length === 0 && empty !== undefined ? (
          empty
        ) : stops.length === 0 ? (
          <Empty icon="circle-check" title={t('day.none', 'Every order is on a round.')}>
            {t('day.none.body', 'New orders come in here by themselves.')}
          </Empty>
        ) : list.length === 0 ? (
          <Empty icon="search" title={t('day.noMatch', 'Nothing here fits that.')} />
        ) : (
          <div className="dvo-lines">
            {groups.map(({ wanted, stops: of }) => {
              const on = of.filter((one) => ticked.has(one.id)).length;
              const title = groupTitle(wanted, of.length);
              return (
                <div key={wanted ?? ''}>
                  <div className="dvo-group">
                    <input
                      type="checkbox"
                      className="dvo-box"
                      aria-label={t('day.tickAll', 'Tick all: {group}', { group: title })}
                      checked={on === of.length}
                      ref={(box) => {
                        if (box !== null) box.indeterminate = on > 0 && on < of.length;
                      }}
                      onChange={(event) => tickAll(of.map((one) => one.id), event.target.checked)}
                    />
                    <b className={wanted !== null && wanted < day ? 'dvo-grow dvo-in-warn' : 'dvo-grow'}>{title}</b>
                    {parcels ? <span className="dvo-mut">{t('day.parcels', 'Parcels')}</span> : null}
                  </div>
                  <ul>
                    {of.map((one) => {
                      const isOn = ticked.has(one.id);
                      return (
                        <li key={one.id}>
                          <label
                            className={`dvo-line${isOn ? ' on' : ''}`}
                            draggable
                            onDragStart={(event) => {
                              event.dataTransfer.setData(DRAGGED, JSON.stringify(isOn ? [...ticked] : [one.id]));
                              event.dataTransfer.effectAllowed = 'move';
                            }}
                            onClick={(event) => {
                              shift.current = event.shiftKey;
                            }}
                          >
                            <input type="checkbox" data-tick className="dvo-box" checked={isOn} onChange={(event) => tick(one.id, event.target.checked, shift.current)} />
                            {compact ? (
                              <span style={{ minWidth: 0 }}>
                                <span className="dvo-cut dvo-own" dir="auto" style={{ display: 'block', fontWeight: 600 }}>
                                  <bdi>{nameOf(t, one)}</bdi>
                                </span>
                                <span className="dvo-mut dvo-small dvo-cut dvo-own" dir="auto" style={{ display: 'block' }} title={addressed(one.line1, townOf(one))}>
                                  <bdi>{addressed(one.line1, townOf(one))}</bdi>
                                </span>
                              </span>
                            ) : (
                              <>
                                <span className="dvo-cut dvo-own" dir="auto" style={{ fontWeight: 600 }}>
                                  <bdi>{nameOf(t, one)}</bdi>
                                </span>
                                <span className="dvo-mut dvo-cut dvo-own" dir="auto" title={addressed(one.line1, townOf(one))}>
                                  <bdi>{addressed(one.line1, townOf(one))}</bdi>
                                </span>
                              </>
                            )}
                            {compact ? (
                              <span className="dvo-row" style={{ gap: 8 }}>
                                <Mark t={t} stop={one} />
                                {parcels ? <Num>{one.parcels ?? '–'}</Num> : null}
                              </span>
                            ) : (
                              <>
                                {parcels ? (
                                  <span className="dvo-end">
                                    <Num>{one.parcels ?? '–'}</Num>
                                  </span>
                                ) : null}
                                <span>
                                  <Mark t={t} stop={one} />
                                </span>
                              </>
                            )}
                          </label>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {ticked.size === 0 ? null : (
        <div className="dvo-foot" data-part="put">
          <b className="dvo-grow">
            {t('day.ticked', '{count, plural, one {# ticked} other {# ticked}}', { count: ticked.size })}
            {shownTicks === ticked.size ? null : <span className="dvo-mut dvo-small"> {t('day.ticked.hidden', '{count, plural, one {(# not shown)} other {(# not shown)}}', { count: ticked.size - shownTicks })}</span>}
          </b>
          <Btn look="g" onClick={() => onTick(new Set())}>
            {t('day.untick', 'Untick')}
          </Btn>
          <span className="dvo-split" style={{ position: 'relative' }}>
            <Btn look="p" disabled={busy} onClick={() => onPut(target)}>
              {target === null ? t('day.put.new', 'Put on a new round') : t('day.put.on', 'Put on “{round}”', { round: roundName(target) })}
            </Btn>
            <Btn look="p i" icon="chevron-down" disabled={busy} aria-label={t('day.put.other', 'Other round')} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)} />
            {menuOpen ? (
              <Pop title={t('day.put.other', 'Other round')} up onClose={() => setMenuOpen(false)}>
                {menu}
              </Pop>
            ) : null}
          </span>
        </div>
      )}
    </>
  );
}
