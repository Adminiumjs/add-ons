/** The small lists beside a cell: templates for an empty one, people for a gap, what can be done with a shift, and which week to copy. */
import { useEffect, useState, type ReactNode } from 'react';

import { addDays } from '../../shared/time.ts';
import type { AwaySpan } from '../shared/away.ts';
import { AwayForm } from '../shared/AwayForm.tsx';
import type { AddOnTranslate } from '../shared/host.ts';
import { weeksBefore, type Draft } from './acts.ts';
import { candidatesFor, isKnown, memberOf } from './check.ts';
import type { PlaceWeek, SetUp, Shift, WeekData } from './data.ts';
import { Banner, Face, Icon, Pop, type Judgement } from './parts.tsx';
import type { Ports } from './ports.ts';
import { jobNameOf, type Target } from './rows.ts';
import { span, warningText, type Say } from './say.ts';
import { againstText } from './Shift.tsx';
import { useBusyThen } from './use-elsewhere.ts';
import { hm, spanOf } from './when.ts';
import { shownOn } from './WeekTable.tsx';

export type Popped =
  | { kind: 'add'; placeId: string; target: Target; day: string; anchor: HTMLElement }
  | { kind: 'shift' | 'gap'; placeId: string; shiftId: string; anchor: HTMLElement }
  | { kind: 'away'; placeId: string; memberId: string; day: string; anchor: HTMLElement }
  | { kind: 'publish'; anchor: HTMLElement }
  | { kind: 'copy'; placeId: string; anchor: HTMLElement };

export interface PopsProps {
  t: AddOnTranslate;
  say: Say;
  ports: Ports;
  setUp: SetUp;
  data: WeekData;
  judged: readonly Judgement[];
  one: Popped;
  from: string;
  now: number;
  phone: boolean;
  busy: boolean;
  /** To the list of templates, for those who may change it. */
  templatesTo: (() => void) | null;
  over: (at: PlaceWeek) => boolean;
  onClose: () => void;
  onNext: (next: Popped) => void;
  onPublish: (at: PlaceWeek) => void;
  onCopy: (at: PlaceWeek, week: string) => void;
  onAdd: (at: PlaceWeek, draft: Draft, days: readonly string[]) => void;
  onOther: (at: PlaceWeek, start: Draft) => void;
  onOpen: (at: PlaceWeek, shiftId: string, ask?: boolean) => void;
  onMove: (at: PlaceWeek, shift: Shift, target: Target, day: string) => void;
  onRemove: (at: PlaceWeek, shift: Shift) => void;
  /** Writes down that somebody is away; null for whoever may not. */
  onAway: ((memberId: string, span: AwaySpan) => void) | null;
  onAwayBack: (memberId: string, away: WeekData['away'][number]) => void;
  onLift: (shift: Shift) => void;
}

export function Pops({ t, say, ports, setUp, data, judged, one, from, now, phone, busy, templatesTo, over, onClose, onNext, onPublish, onCopy, onAdd, onOther, onOpen, onMove, onRemove, onAway, onAwayBack, onLift }: PopsProps): ReactNode {
  const jobName = (id: string): string => setUp.jobs.find((job) => job.id === id)?.name ?? '';
  const [also, setAlso] = useState<readonly string[]>('day' in one ? [one.day] : []);
  const [sources, setSources] = useState<readonly string[] | null>(null);
  const place = judged.find((other) => 'placeId' in one && other.at.place.id === one.placeId)?.at;
  const busyThen = useBusyThen(ports, setUp, place, one.kind === 'gap' ? (place?.shifts.find((other) => other.id === one.shiftId) ?? null) : null);
  const copyPlace = one.kind === 'copy' ? one.placeId : null;
  useEffect(() => {
    if (copyPlace === null) return;
    let here = true;
    weeksBefore(ports, copyPlace, from).then(
      (weeks) => here && setSources(weeks),
      () => here && setSources([]),
    );
    return () => {
      here = false;
    };
  }, [copyPlace]);
  const pop = { closeLabel: t('week.close', 'Close'), anchor: one.anchor, narrow: phone, onClose };
  if (one.kind === 'publish')
    return (
      <Pop {...pop} title={t('week.publish', 'Publish')}>
        {judged.filter(({ at }) => at.week?.state === 'draft' && at.shifts.length > 0).map(({ at }) => (
          <button key={at.place.id} type="button" className="srw-pick" onClick={() => onPublish(at)}>
            <Icon name="send" size={15} />
            <span className="grow">
              <b><bdi>{at.place.name}</bdi></b>
            </span>
          </button>
        ))}
      </Pop>
    );
  const judgement = judged.find((other) => other.at.place.id === one.placeId);
  if (judgement === undefined) return null;
  const { at } = judgement;
  if (one.kind === 'copy')
    return (
      <Pop {...pop} title={t('week.copy.which', 'Copy which week?')}>
        {sources === null ? <p className="srw-top srw-sub">{t('shared.loading', 'Loading')}</p> : null}
        {sources?.length === 0 ? <p className="srw-top srw-sub">{t('week.copy.none', 'There is no week before this one.')}</p> : null}
        {sources?.map((week) => (
          <button key={week} type="button" className="srw-pick" onClick={() => onCopy(at, week)}>
            <Icon name="copy" size={15} />
            <span className="grow">
              <b>{say.week(week)}</b>
            </span>
          </button>
        ))}
      </Pop>
    );
  /** For whoever may: that somebody is away from this day on, or is not after all. */
  const awayActs = (memberId: string, day: string): ReactNode => {
    if (onAway === null) return null;
    const there = data.away.find((absence) => absence.memberId === memberId && absence.first <= day && absence.last >= day);
    if (there !== undefined)
      return there.byHand ? (
        <button type="button" className="srw-pick" disabled={busy} onClick={() => onAwayBack(memberId, there)}>
          <Icon name="undo-2" size={15} /> <span className="grow">{t('week.away.back', 'Not away after all')}</span>
        </button>
      ) : null;
    return (
      <button type="button" className="srw-pick" onClick={() => onNext({ kind: 'away', placeId: at.place.id, memberId, day, anchor: one.anchor })}>
        <Icon name="minus" size={15} /> <span className="grow">{t('week.away.set', 'Away from … to …')}</span>
      </button>
    );
  };
  if (one.kind === 'away') {
    const member = memberOf(setUp, one.memberId);
    return (
      <Pop {...pop} title={t('week.away.who', '{name} is away', { name: member?.name ?? '' })}>
        <AwayForm t={t} day={one.day} busy={busy} onKeep={(span_) => onAway?.(one.memberId, span_)} />
      </Pop>
    );
  }
  if (one.kind === 'add') {
    const member = memberOf(setUp, one.target.memberId ?? null);
    const templates = setUp.templates.filter((template) => (template.placeId === null || template.placeId === at.place.id) && (one.target.jobId === undefined || template.jobId === null || template.jobId === one.target.jobId));
    const elsewhere = member !== undefined && [...data.around, ...data.weeks.flatMap((other) => other.shifts)].some((shift) => shift.personId === member.personId && shift.placeId !== at.place.id && shift.day === one.day && shift.state !== 'cancelled');
    const away = member === undefined ? undefined : data.away.find((absence) => absence.memberId === member.id && absence.first <= one.day && absence.last >= one.day);
    const heading = member !== undefined ? t('warn.warning.day', '{name}, {day}', { name: member.name, day: say.day(one.day) }) : one.target.jobId != null ? t('warn.warning.day', '{name}, {day}', { name: jobName(one.target.jobId), day: say.day(one.day) }) : t('warn.warning.day', '{name}, {day}', { name: t('week.open', 'Open'), day: say.day(one.day) });
    const base = { memberId: one.target.memberId ?? null, jobId: one.target.jobId ?? null, day: one.day };
    // Without a job named: one the person is trained for, before the first of the list.
    const open = setUp.jobs.filter((job) => job.active);
    const usual = (open.find((job) => member?.jobs.includes(job.id) === true) ?? open[0])?.id ?? null;
    return (
      <Pop {...pop} title={heading}>
        {elsewhere ? <Banner tone="warn" icon="triangle-alert">{t('week.elsewhere', 'is already planned elsewhere')}</Banner> : null}
        {away === undefined ? null : <Banner tone="warn" icon="triangle-alert">{t('week.awayUntil', 'Away until {day}.', { day: say.day(away.last) })}</Banner>}
        <div className="srw-scroll">
          {templates.map((template) => (
            <button
              key={template.id}
              type="button"
              className="srw-pick"
              disabled={busy}
              onClick={() => {
                onClose();
                onAdd(at, { ...base, jobId: template.jobId ?? base.jobId ?? usual, ...spanOf(at.place.zone, one.day, template.starts, template.ends), breakMinutes: template.breakMinutes }, also);
              }}
            >
              <span className="grow">
                <b><bdi>{template.name}</bdi></b>
              </span>
              <span className="srw-n">
                {template.starts}–{template.ends}
              </span>
            </button>
          ))}
        </div>
        {templates.length === 0 ? <p className="srw-top srw-sub">{t('week.templates.none', 'No templates yet. With one, a shift is two taps.')}</p> : <div className="srw-sub" style={{ padding: '8px 8px 2px' }}>{t('week.also', 'The same on')}</div>}
        {templates.length === 0 ? null : (
          <div className="srw-daychips" role="group" aria-label={t('week.also', 'The same on')}>
            {Array.from({ length: 7 }, (_, i) => addDays(at.weekOf, i)).map((on) => (
              <button key={on} type="button" aria-pressed={also.includes(on)} aria-label={say.long(on)} disabled={on === one.day} onClick={() => setAlso(also.includes(on) ? also.filter((had) => had !== on) : [...also, on].sort())}>
                {say.short(on)}
              </button>
            ))}
          </div>
        )}
        <hr className="srw-rule" style={{ margin: '4px 0' }} />
        <button
          type="button"
          className="srw-pick"
          onClick={() => onOther(at, { ...base, jobId: base.jobId ?? usual, ...spanOf(at.place.zone, one.day, '00:00', '00:00'), endsAt: spanOf(at.place.zone, one.day, '00:00', '00:00').startsAt, breakMinutes: 0 })}
        >
          <span className="grow">{t('week.otherTimes', 'Other times …')}</span>
          <Icon name="chevron-right" size={15} />
        </button>
        {member === undefined ? null : awayActs(member.id, one.day)}
        {templatesTo === null ? null : (
          <button type="button" className="srw-pick" onClick={() => templatesTo()}>
            <span className="grow">{t('week.templates', 'Change the templates …')}</span>
            <Icon name="chevron-right" size={15} />
          </button>
        )}
      </Pop>
    );
  }
  const shift = at.shifts.find((other) => other.id === one.shiftId);
  if (shift === undefined) return null;
  const about = say.join(span(shift), jobNameOf(setUp, shift), shift.state === 'cancelled' ? t('week.cancelled', 'Cancelled') : '');
  if (one.kind === 'gap' && !over(at)) {
    const order = candidatesFor({ setUp, data, at, now }, shift, busyThen);
    return (
      <Pop {...pop} title={say.join(say.day(shift.day), span(shift))}>
        <p className="srw-sub srw-under">
          {jobNameOf(setUp, shift) === '' ? t('week.missing', '1 missing') : t('week.gap.about', '{job}, 1 missing', { job: jobNameOf(setUp, shift) })}
        </p>
        <div className="srw-scroll">
          {order.map((candidate) => (
            <button
              key={candidate.member.id}
              type="button"
              className="srw-pick"
              disabled={busy}
              onClick={() => {
                onClose();
                onMove(at, shift, { memberId: candidate.member.id }, shift.day);
              }}
            >
              <Face name={candidate.member.name} index={setUp.members.filter((other) => other.placeId === at.place.id).indexOf(candidate.member)} />
              <span className="grow">
                <b><bdi>{candidate.member.name}</bdi></b>
                <span className="srw-sub" style={{ display: 'block' }}>
                  {candidate.group === 'open' ? (candidate.agreed === null ? hm(candidate.minutes - shift.minutes) : t('week.hours', '{is} of {agreed}', { is: hm(candidate.minutes - shift.minutes), agreed: hm(candidate.agreed) })) : againstText(t, setUp, candidate)}
                </span>
              </span>
              {candidate.group === 'open' ? <span className="can">{t('week.pick.can', 'available')}</span> : candidate.group === 'warned' ? <span style={{ color: 'var(--warn)' }}><Icon name="triangle-alert" size={15} /></span> : null}
            </button>
          ))}
        </div>
        <p className="srw-sub" style={{ margin: '6px 8px 4px' }}>{t('week.pick.order', 'Available first, then most hours left.')}</p>
        <hr className="srw-rule" style={{ margin: '4px 0' }} />
        <button type="button" className="srw-pick" onClick={() => onOpen(at, shift.id)}>
          <Icon name="pencil" size={15} /> <span className="grow">{t('week.change', 'Change')}</span>
        </button>
        <button type="button" className="srw-pick" onClick={() => onRemove(at, shift)} disabled={busy}>
          <Icon name="trash-2" size={15} /> <span className="grow">{t('week.takeAway', 'Take it away')}</span>
        </button>
      </Pop>
    );
  }
  const member = memberOf(setUp, shift.memberId);
  const still = over(at) || shift.state === 'cancelled';
  return (
    <Pop {...pop} title={member === undefined ? say.day(shift.day) : t('warn.warning.day', '{name}, {day}', { name: member.name, day: say.day(shift.day) })}>
      <p className="srw-sub srw-under">
        {about}
      </p>
      {shownOn(judgement.warnings, shift).filter((warning) => !isKnown(at, warning)).map((warning) => (
        <Banner key={warning.key} tone={warning.level === 'red' ? 'danger' : 'warn'} icon="triangle-alert">
          {warningText(t, warning, jobName)}
        </Banner>
      ))}
      {still ? (
        <button type="button" className="srw-pick" onClick={onClose}>
          {t('week.close', 'Close')}
        </button>
      ) : (
        <>
          <button type="button" className="srw-pick" onClick={() => onOpen(at, shift.id)}>
            <Icon name="pencil" size={15} /> <b className="grow">{t('week.change', 'Change')}</b>
          </button>
          <button
            type="button"
            className="srw-pick"
            onClick={() => onLift(shift)}
          >
            <Icon name="arrow-left-right" size={15} /> <b className="grow">{t('week.move', 'Move to …')}</b>
          </button>
          <button type="button" className="srw-pick" disabled={busy} onClick={() => (onClose(), onMove(at, shift, { memberId: null }, shift.day))}>
            <Icon name="circle-dashed" size={15} /> <b className="grow">{t('week.makeOpen', 'Make it open')}</b>
          </button>
          {/* The cell is taken: a second shift of the same day begins here. */}
          <button type="button" className="srw-pick" onClick={() => onNext({ kind: 'add', placeId: at.place.id, target: { memberId: shift.memberId }, day: shift.day, anchor: one.anchor })}>
            <Icon name="plus" size={15} /> <b className="grow">{t('week.another', 'Another shift that day')}</b>
          </button>
          {shift.memberId === null ? null : awayActs(shift.memberId, shift.day)}
          <button type="button" className="srw-pick" disabled={busy} onClick={() => (shift.state === 'draft' ? onRemove(at, shift) : onOpen(at, shift.id, true))}>
            <Icon name="trash-2" size={15} /> <b className="grow">{shift.state === 'draft' ? t('week.takeAway', 'Take it away') : t('week.cancel.ask', 'Cancel the shift …')}</b>
          </button>
        </>
      )}
    </Pop>
  );
}
