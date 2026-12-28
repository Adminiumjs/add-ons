/**
 * The week as a table: people or jobs down, days across. A shift is moved by
 * dragging it, or with "Move to …" and a cell chosen by mouse, finger or
 * arrow keys. One cell of the table is in the way of Tab; arrow keys go on
 * from there.
 */
import { useRef, useState, type DragEvent, type KeyboardEvent, type ReactNode } from 'react';

import type { Warning } from '../../rules/index.ts';
import { awayWord } from '../shared/away.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { gapsIn, isKnown, minutesOf } from './check.ts';
import { daysOf, todayAt, type PlaceWeek, type SetUp, type Shift, type WeekData } from './data.ts';
import { Face, gapsWord, Icon, StateChip } from './parts.tsx';
import { jobNameOf, jobTint, linesOf, type Line, type Target } from './rows.ts';
import { span, warningText, type Say } from './say.ts';
import { hm } from './when.ts';

export interface BoxProps {
  t: AddOnTranslate;
  say: Say;
  setUp: SetUp;
  shift: Shift;
  warnings: readonly Warning[];
  /** The person has not opened a change yet. */
  unseen: boolean;
  /** What stands under the times: the job, or by job the name. */
  under: 'job' | 'name';
}

/** The warnings a shift itself is marked with: a short rest marks the later of its two shifts, a sum over the week marks the person. */
export const shownOn = (open: readonly Warning[], shift: Shift): readonly Warning[] => open.filter((one) => one.personId !== null && one.rule !== 'week' && one.rule !== 'weekDays' && (one.rule === 'rest' || one.rule === 'sunday' ? one.shiftIds.at(-1) === shift.id : one.shiftIds.includes(shift.id)));

/** What one shift says to somebody who listens. */
export function shiftLabel({ t, say, setUp, shift, warnings, unseen }: BoxProps): string {
  const name = setUp.members.find((one) => one.id === shift.memberId)?.name ?? t('week.nobody', 'Nobody yet');
  const said = warnings.map((one) => warningText(t, one, (id) => setUp.jobs.find((job) => job.id === id)?.name ?? ''));
  const [from, to] = span(shift).split('–');
  return say.join(
    t('week.shift.label', '{name}, {day}, {from} to {to}', { name, day: say.long(shift.day), from: from ?? '', to: to ?? '' }),
    jobNameOf(setUp, shift),
    shift.state === 'cancelled' ? t('week.cancelled', 'Cancelled') : '',
    ...said,
    unseen ? t('week.unseen', 'Change not seen yet') : '',
  );
}

export const boxClass = ({ setUp, shift, warnings }: BoxProps): string =>
  ['srw-shift', shift.state === 'cancelled' ? 'off' : shift.memberId === null ? 'gap' : `j${String(jobTint(setUp, shift.jobId))}`, warnings.length > 0 ? 'warned' : ''].filter((one) => one !== '').join(' ');

export function ShiftFace(props: BoxProps): ReactNode {
  const { t, setUp, shift, warnings, unseen, under } = props;
  const gap = shift.memberId === null && shift.state !== 'cancelled';
  const name = setUp.members.find((one) => one.id === shift.memberId)?.name ?? '';
  return (
    <>
      <span className="srw-n">{span(shift)}</span>
      <span className="srw-job">{under === 'name' && !gap ? <bdi>{name}</bdi> : <bdi>{jobNameOf(setUp, shift)}</bdi>}</span>
      {gap ? <span style={{ display: 'block' }}>{t('week.missing', '1 missing')}</span> : null}
      {shift.state === 'cancelled' ? <span style={{ display: 'block' }}>{t('week.cancelled', 'Cancelled')}</span> : null}
      {warnings.length > 0 || unseen ? (
        <span className={`srw-sign ${warnings.length > 0 ? '' : 'seen'}`}>
          {unseen ? <Icon name="eye-off" size={13} /> : null}
          {warnings.length > 0 ? <Icon name="triangle-alert" size={14} /> : null}
        </span>
      ) : null}
    </>
  );
}

/** The days somebody is away in a week: where each stretch begins and ends. */
export const awayOn = (data: WeekData, memberId: string, day: string): WeekData['away'][number] | undefined => data.away.find((one) => one.memberId === memberId && one.first <= day && one.last >= day);

export interface TableProps {
  t: AddOnTranslate;
  say: Say;
  setUp: SetUp;
  data: WeekData;
  at: PlaceWeek;
  warnings: readonly Warning[];
  unseen: ReadonlySet<string>;
  by: 'person' | 'job';
  narrow: boolean;
  /** Several places: the table names its own. */
  named: boolean;
  /** Nothing can be changed: the week is over. */
  locked: boolean;
  now: number;
  /** The shift that is open beside or under the table. */
  opened: string | null;
  moving: Shift | null;
  onShift: (at: PlaceWeek, shift: Shift, anchor: HTMLElement) => void;
  onAdd: (at: PlaceWeek, target: Target, day: string, anchor: HTMLElement) => void;
  onMove: (at: PlaceWeek, shift: Shift, target: Target, day: string) => void;
}

const DRAGGED = 'application/x-staff-rota-shift';

export function WeekTable(props: TableProps): ReactNode {
  const { t, say, setUp, data, at, warnings, unseen, by, narrow, named, locked, now, opened, moving, onShift, onAdd, onMove } = props;
  const days = daysOf(at.weekOf);
  const today = todayAt(at.place, now);
  const lines = linesOf(t, setUp, at, by);
  const own = useRef<HTMLDivElement>(null);
  const [stop, setStop] = useState('');
  const [lifted, setLifted] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const target = moving !== null && moving.placeId === at.place.id;
  const open = warnings.filter((one) => !isKnown(at, one));
  const cells = lines.flatMap((_, line) => days.map((_day, column) => `${String(line)}-${String(column)}`));
  const first = cells.includes(stop) ? stop : cells[0];

  const go = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -9], End: [0, 9] }[event.key];
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-cell]');
    if (step === undefined || button === null || own.current === null || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    const inside = (cell: string): HTMLElement[] => [...own.current!.querySelectorAll<HTMLElement>(`[data-cell="${cell}"]`)];
    const [line = 0, column = 0] = (button.dataset['cell'] ?? '').split('-').map(Number);
    const side = getComputedStyle(own.current).direction === 'rtl' ? -1 : 1;
    const here = inside(`${String(line)}-${String(column)}`);
    const among = here[here.indexOf(button) + step[0]!];
    if (step[0] !== 0 && among !== undefined) return among.focus();
    const nextColumn = Math.max(0, Math.min(6, column + (Math.abs(step[1]!) > 1 ? step[1]! : step[1]! * side)));
    const next = inside(`${String(Math.max(0, Math.min(lines.length - 1, line + step[0]!)))}-${String(nextColumn)}`);
    (step[0] === -1 ? next.at(-1) : next[0])?.focus();
  };

  const drop = (line: Line, day: string, key: string) =>
    locked
      ? {}
      : {
          onDragOver: (event: DragEvent) => {
            if (!event.dataTransfer.types.includes(DRAGGED) || lifted === null) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            if (over !== key) setOver(key);
          },
          onDragLeave: () => setOver((now_) => (now_ === key ? null : now_)),
          onDrop: (event: DragEvent) => {
            event.preventDefault();
            setOver(null);
            setLifted(null);
            const shift = at.shifts.find((one) => one.id === event.dataTransfer.getData(DRAGGED));
            if (shift !== undefined) onMove(at, shift, line.target, day);
          },
        };

  const cell = (line: Line, row: number, day: string, column: number): ReactNode => {
    const key = `${String(row)}-${String(column)}`;
    const shifts = line.shifts.filter((shift) => shift.day === day);
    const away = line.member === undefined ? undefined : awayOn(data, line.member.id, day);
    const tab = key === first ? 0 : -1;
    const focus = { 'data-cell': key, onFocus: () => setStop(key) };
    const band =
      away === undefined ? null : (
        <span className={`srw-away ${shifts.length === 0 ? 'tall' : ''} ${away.first < day && column > 0 ? 'on' : ''} ${away.last > day && column < 6 ? 'off' : ''}`}>
          {away.first === day || column === 0 || shifts.length > 0 ? (
            <>
              <Icon name="minus" size={13} /> {awayWord(t, away, day)}
            </>
          ) : null}
        </span>
      );
    const label = say.join(line.name, say.long(day), away === undefined ? '' : awayWord(t, away, day));
    const add =
      // A job has room for one more on the same day; a second shift of a person is asked for on the first.
      (shifts.length > 0 && (by === 'person' || moving !== null)) || (locked && moving === null) ? null : (
        <button
          type="button"
          className={`srw-add ${over === key ? 'over' : ''} ${shifts.length > 0 ? 'more' : ''}`}
          {...focus}
          tabIndex={shifts.length > 0 ? -1 : tab}
          aria-label={target ? t('week.moveHere', 'Move to {cell}', { cell: label }) : t('week.addHere', 'Add a shift: {cell}', { cell: label })}
          onClick={(event) => (target && moving !== null ? onMove(at, moving, line.target, day) : onAdd(at, line.target, day, event.currentTarget))}
        >
          <Icon name="plus" size={15} />
        </button>
      );
    return (
      <td key={day} className={over === key && shifts.length > 0 ? 'over' : ''} {...drop(line, day, key)} {...(locked && shifts.length === 0 ? { 'data-cell': key, tabIndex: tab, onFocus: () => setStop(key), 'aria-label': label } : {})}>
        <div className="srw-cell">
          {add !== null && band !== null && shifts.length === 0 ? (
            <div className="srw-bed">
              {band}
              {add}
            </div>
          ) : (
            <>
              {band}
              {shifts.length > 0 ? null : add}
            </>
          )}
          {shifts.map((shift, i) => {
            const box: BoxProps = { t, say, setUp, shift, warnings: shownOn(open, shift), unseen: unseen.has(shift.id), under: by === 'job' ? 'name' : 'job' };
            const still = locked || shift.state === 'cancelled';
            return (
              <button
                key={shift.id}
                type="button"
                className={`${boxClass(box)} ${opened === shift.id ? 'open' : ''} ${lifted === shift.id || moving?.id === shift.id ? 'lifted' : ''}`}
                data-shift={shift.id}
                {...focus}
                tabIndex={i === 0 ? tab : -1}
                draggable={!still && moving === null}
                aria-label={target ? t('week.moveHere', 'Move to {cell}', { cell: label }) : shiftLabel(box)}
                aria-haspopup={target ? undefined : 'dialog'}
                onDragStart={(event) => {
                  event.dataTransfer.setData(DRAGGED, shift.id);
                  event.dataTransfer.effectAllowed = 'move';
                  setLifted(shift.id);
                }}
                onDragEnd={() => (setLifted(null), setOver(null))}
                onClick={(event) => (target && moving !== null ? onMove(at, moving, line.target, day) : onShift(at, shift, event.currentTarget))}
              >
                <ShiftFace {...box} />
              </button>
            );
          })}
          {shifts.length > 0 ? add : null}
        </div>
      </td>
    );
  };

  const head = (line: Line): ReactNode => {
    if (by === 'job')
      return (
        <span className={`srw-chip`} style={line.index === 0 ? undefined : { background: ['', 'var(--pos-soft)', 'var(--info-soft)', 'var(--accent-soft)'][line.index], color: 'var(--fg)' }}>
          <bdi>{line.name}</bdi>
        </span>
      );
    if (line.member === undefined)
      return (
        <div>
          <span>
            <b><bdi>{line.name}</bdi></b>
            <span className="srw-sub">{gapsWord(t, gapsIn(at).length)}</span>
          </span>
        </div>
      );
    const minutes = minutesOf(line.shifts.filter((shift) => shift.state !== 'cancelled'));
    const whole = open.some((one) => (one.rule === 'week' || one.rule === 'weekDays') && one.personId === line.member!.personId);
    const { agreed } = line.member;
    return (
      <div>
        {narrow ? null : <Face name={line.name} index={line.index} />}
        <span style={{ minWidth: 0 }}>
          <b><bdi>{line.name}</bdi></b>
          <span className={`srw-sub ${whole ? 'warn' : ''}`}>
            {agreed === null ? <span className="srw-n">{hm(minutes)}</span> : t('week.hours', '{is} of {agreed}', { is: hm(minutes), agreed: hm(agreed) })} {whole ? <Icon name="triangle-alert" size={13} /> : null}
          </span>
        </span>
      </div>
    );
  };

  return (
    <div ref={own} className={`srw-table ${narrow ? 'narrow' : ''} ${target ? 'moving' : ''}`} onKeyDown={go}>
      <table role="grid" aria-label={t('week.table', '{place}, {week}', { place: at.place.name, week: say.week(at.weekOf) })}>
        <colgroup>
          <col className="name" />
          {days.map((day) => (
            <col key={day} />
          ))}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">{by === 'job' ? t('week.job', 'Job') : t('week.name', 'Name')}</th>
            {days.map((day) => (
              <th key={day} scope="col" className={day === today ? 'today' : ''} aria-label={say.long(day)} {...(day === today ? { 'aria-current': 'date' as const } : {})}>
                {say.head(day)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {named ? (
            <tr>
              <th scope="colgroup" colSpan={8} className="band">
                <span className="srw-band">
                  <bdi>{at.place.name}</bdi> <StateChip t={t} state={at.week?.state ?? 'draft'} />
                </span>
              </th>
            </tr>
          ) : null}
          {lines.map((line, row) => (
            <tr key={line.key} data-line={line.key}>
              <th scope="row" className="srw-who">
                {head(line)}
              </th>
              {days.map((day, column) => cell(line, row, day, column))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
