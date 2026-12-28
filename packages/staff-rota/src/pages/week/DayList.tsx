/** The week on a phone: one day at a time, the shifts by their beginning, then who is away and who has nothing that day. */
import type { ReactNode } from 'react';

import { awayWord } from '../shared/away.ts';
import { gapsIn, isKnown } from './check.ts';
import { daysOf, todayAt } from './data.ts';
import { Face, Icon, StateChip } from './parts.tsx';
import type { Target } from './rows.ts';
import { awayOn, boxClass, shiftLabel, ShiftFace, shownOn, type BoxProps, type TableProps } from './WeekTable.tsx';

export interface DayListProps extends Omit<TableProps, 'by' | 'narrow'> {
  day: string;
}

/** The seven days, each with a mark where something is missing or warned of. */
export function DayStrip({ t, say, now, list, day, onDay }: { t: DayListProps['t']; say: DayListProps['say']; now: number; list: readonly Pick<TableProps, 'at' | 'warnings'>[]; day: string; onDay: (day: string) => void }): ReactNode {
  const [head] = list;
  if (head === undefined) return null;
  return (
    <div className="srw-strip" role="group" aria-label={t('week.strip', 'Days of the week')}>
      {daysOf(head.at.weekOf).map((one) => {
        const gap = list.some(({ at }) => gapsIn(at).some((shift) => shift.day === one));
        const warned = list.some(({ at, warnings }) => at.shifts.some((shift) => shift.day === one && shownOn(warnings.filter((warning) => !isKnown(at, warning)), shift).length > 0));
        const said = say.join(say.long(one), gap ? t('week.strip.gap', 'something is missing') : '', warned ? t('week.strip.warned', 'with a warning') : '');
        return (
          <button key={one} type="button" aria-pressed={one === day} aria-label={said} className={one === todayAt(head.at.place, now) ? 'today' : ''} onClick={() => onDay(one)}>
            {say.short(one)}
            <b>{Number(one.slice(8))}</b>
            {gap || warned ? <i className={gap ? 'gap' : ''} /> : null}
          </button>
        );
      })}
    </div>
  );
}

export function DayList(props: DayListProps): ReactNode {
  const { t, say, setUp, data, at, warnings, unseen, named, locked, opened, moving, onShift, onAdd, onMove, day } = props;
  const target = moving !== null && moving.placeId === at.place.id;
  const people = setUp.members.filter((member) => member.placeId === at.place.id);
  const shifts = at.shifts.filter((shift) => shift.day === day);
  const without = people.filter((member) => member.active && !shifts.some((shift) => shift.memberId === member.id && shift.state !== 'cancelled'));
  const put = (where: Target, anchor: HTMLElement): void => (target && moving !== null ? onMove(at, moving, where, day) : onAdd(at, where, day, anchor));
  const face = (memberId: string | null): ReactNode => {
    const index = people.findIndex((member) => member.id === memberId);
    return index === -1 ? (
      <span className="srw-face" aria-hidden="true" style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>
        <Icon name="circle-dashed" size={15} />
      </span>
    ) : (
      <Face name={people[index]!.name} index={index} />
    );
  };
  return (
    <section className="srw-card" aria-label={say.join(at.place.name, say.long(day))}>
      {named ? (
        <h3 className="srw-pad srw-band" style={{ margin: 0, paddingBottom: 6 }}>
          <bdi>{at.place.name}</bdi> <StateChip t={t} state={at.week?.state ?? 'draft'} />
        </h3>
      ) : null}
      <ul className="srw-list">
        {shifts.map((shift) => {
          const box: BoxProps = { t, say, setUp, shift, warnings: shownOn(warnings.filter((one) => !isKnown(at, one)), shift), unseen: unseen.has(shift.id), under: 'job' };
          const member = people.find((one) => one.id === shift.memberId);
          return (
            <li key={shift.id}>
              {face(shift.memberId)}
              <button
                type="button"
                className={`${boxClass(box)} ${opened === shift.id ? 'open' : ''} ${moving?.id === shift.id ? 'lifted' : ''}`}
                data-shift={shift.id}
                aria-label={shiftLabel(box)}
                aria-haspopup="dialog"
                onClick={(event) => (target && moving !== null && shift.memberId !== null ? onMove(at, moving, { memberId: shift.memberId }, day) : onShift(at, shift, event.currentTarget))}
              >
                {member === undefined ? null : <b style={{ display: 'block' }}><bdi>{member.name}</bdi></b>}
                <ShiftFace {...box} />
              </button>
            </li>
          );
        })}
        {without.map((member) => (
          <li key={member.id}>
            {face(member.id)}
            <span className="grow">
              <b><bdi>{member.name}</bdi></b>
              {awayOn(data, member.id, day) === undefined ? null : <span className="srw-sub"> {awayWord(t, awayOn(data, member.id, day)!, day)}</span>}
            </span>
            {locked ? null : (
              <button type="button" className="srw-add" aria-label={target ? t('week.moveHere', 'Move to {cell}', { cell: say.join(member.name, say.long(day)) }) : t('week.addHere', 'Add a shift: {cell}', { cell: say.join(member.name, say.long(day)) })} onClick={(event) => put({ memberId: member.id }, event.currentTarget)}>
                <Icon name="plus" size={17} />
              </button>
            )}
          </li>
        ))}
        {locked ? null : (
          <li>
            <button type="button" className="srw-do" onClick={(event) => put({ memberId: null }, event.currentTarget)}>
              <Icon name="circle-dashed" /> {target ? t('week.moveOpen', 'Leave it open on this day') : t('week.addOpen', 'A shift nobody has yet')}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
