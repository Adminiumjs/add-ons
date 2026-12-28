/**
 * ONE SHIFT: its times, break, job and person, and the notes. In a week
 * nobody has seen yet everything is saved as it is chosen. In one that is
 * out, a change is told to its person: so there it is put together first and
 * saved once.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Warning } from '../../rules/index.ts';
import { addDays } from '../../shared/time.ts';
import type { AddOnTranslate } from '../shared/host.ts';
import { stop } from '../shared/marks.ts';
import { noteOf, notesFromStaff, type Draft, type Edit } from './acts.ts';
import { candidatesFor, isKnown, type Candidate } from './check.ts';
import type { PlaceWeek, SetUp, Shift, WeekData } from './data.ts';
import { Banner, Face, Icon } from './parts.tsx';
import type { Ports } from './ports.ts';
import { span, warningText, type Say } from './say.ts';
import { useBusyThen } from './use-elsewhere.ts';
import { clockAt, hm, lengthOf, spanOf, timeOf } from './when.ts';

export interface PanelProps {
  t: AddOnTranslate;
  say: Say;
  ports: Ports;
  setUp: SetUp;
  data: WeekData;
  at: PlaceWeek;
  now: number;
  /** Null for one that is being made. */
  shift: Shift | null;
  start: Draft;
  warnings: readonly Warning[];
  unseen: boolean;
  busy: boolean;
  onAdd: (draft: Draft) => Promise<boolean>;
  onChange: (shift: Shift, edit: Edit) => Promise<boolean>;
  onOffer: (shift: Shift | null) => void;
  onTakeAway: (shift: Shift) => void;
  onNote: (shift: Shift, forWhom: 'lead' | 'person', text: string) => Promise<boolean>;
  onKnow: (warning: Warning) => void;
  onPrint: (memberId: string) => void;
  onClose: () => void;
  /** What Esc and a click beside a panel do: this shift's own way out, which asks once about a change that is not saved. False: it stays. */
  closer: { current: () => boolean };
  /** Opened to call it off: the question stands there already. */
  ask: boolean;
}

/** What stands against one person, in a few words. */
export function againstText(t: AddOnTranslate, setUp: SetUp, one: Candidate): string {
  if (one.clash !== null) return one.clash.placeId === one.member.placeId ? t('week.pick.another', 'is on another shift, {span}', { span: span(one.clash) }) : t('week.pick.elsewhere', 'is already on a shift elsewhere');
  const [warning] = one.warnings;
  return warning === undefined ? '' : warningText(t, warning, (id) => setUp.jobs.find((job) => job.id === id)?.name ?? '');
}

function Note({ label, icon, placeholder, value, onSave }: { label: string; icon: string; placeholder: string; value: string; onSave: (text: string) => Promise<boolean> }): ReactNode {
  const [text, setText] = useState(value);
  const saved = useRef(value);
  useEffect(() => {
    // Somebody else's words arrive unless this one is writing.
    setText((now) => (now === saved.current ? value : now));
    saved.current = value;
  }, [value]);
  return (
    <label className="srw-field">
      <span className="srw-row" style={{ gap: 6 }}>
        <Icon name={icon} size={14} /> {label}
      </span>
      <textarea className="srw-in" rows={2} maxLength={500} placeholder={placeholder} value={text} onChange={(event) => setText(event.target.value)} onBlur={() => (text.trim() === saved.current ? undefined : void onSave(text))} />
    </label>
  );
}

export function ShiftPanel({ t, say, ports, setUp, data, at, now, shift, start, warnings, unseen, busy, onAdd, onChange, onOffer, onTakeAway, onNote, onKnow, onPrint, onClose, closer, ask }: PanelProps): ReactNode {
  const zone = at.place.zone;
  const out = at.week !== null && at.week.state !== 'draft';
  const together = shift === null || out;
  const stored: Draft = shift ?? start;
  const storedKey = [stored.memberId, stored.jobId, stored.day, stored.startsAt, stored.endsAt, stored.breakMinutes].join('|');
  const texts = (draft: Draft): { from: string; to: string; pause: string } => (draft.endsAt === draft.startsAt ? { from: '', to: '', pause: hm(draft.breakMinutes) } : { from: clockAt(zone, draft.startsAt), to: clockAt(zone, draft.endsAt), pause: hm(draft.breakMinutes) });
  const [typed, setTyped] = useState(() => texts(stored));
  const [jobId, setJobId] = useState(stored.jobId);
  const [memberId, setMemberId] = useState(stored.memberId);
  const [all, setAll] = useState(stored.memberId === null);
  const [asking, setAsking] = useState(ask);
  const [leaving, setLeaving] = useState(false);
  const [before, setBefore] = useState<{ member: string | null } | null>(null);
  const [tried, setTried] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    setTyped(texts(stored));
    setJobId(stored.jobId);
    setMemberId(stored.memberId);
    setLeaving(false);
  }, [storedKey]);

  const [from, to, pause] = [timeOf(typed.from), timeOf(typed.to), lengthOf(typed.pause)];
  const draft = useMemo((): Draft | null => {
    if (from === null || to === null || pause === null) return null;
    const sameTimes = from === clockAt(zone, stored.startsAt) && to === clockAt(zone, stored.endsAt) && stored.endsAt > stored.startsAt;
    const times = sameTimes ? { startsAt: stored.startsAt, endsAt: stored.endsAt } : spanOf(zone, stored.day, from, to);
    return pause * 60_000 >= times.endsAt - times.startsAt ? null : { memberId, jobId, day: stored.day, ...times, breakMinutes: pause };
  }, [from, to, pause, memberId, jobId, storedKey, zone]);
  const edit = useMemo((): Edit => {
    if (draft === null) return {};
    return Object.fromEntries((Object.keys(draft) as (keyof Draft)[]).filter((name) => draft[name] !== stored[name]).map((name) => [name, draft[name]])) as Edit;
  }, [draft, storedKey]);
  const differs = Object.keys(edit).length > 0;
  const bad = { from: from === null, to: to === null || (from !== null && from === to), pause: pause === null || (from !== null && to !== null && draft === null) };

  const save = async (change: Edit): Promise<boolean> => {
    if (shift === null) return false;
    return Object.keys(change).length === 0 ? true : onChange(shift, change);
  };
  const settle = (): void => {
    if (from !== null || to !== null || pause !== null) setTyped((was) => ({ from: from ?? was.from, to: to ?? was.to, pause: pause === null ? was.pause : hm(pause) }));
    if (!together && differs) void save(edit);
  };
  const choose = (next: string | null): void => {
    setBefore(null);
    setMemberId(next);
    if (together || shift === null) return;
    void save({ ...edit, memberId: next }).then((done) => (done ? setBefore({ member: stored.memberId }) : setMemberId(stored.memberId)));
  };
  const finish = (): void => {
    setTried(true);
    if (draft === null) return;
    void (shift === null ? onAdd(draft) : save(edit));
  };
  const close = (): boolean => {
    if (shift !== null && together && (differs || draft === null) && !leaving) {
      setLeaving(true);
      return false;
    }
    onClose();
    return true;
  };
  closer.current = close;

  const asked: Shift = { ...(shift ?? { id: '', weekId: at.week?.id ?? '', placeId: at.place.id, zone, personId: null, jobName: null, state: 'draft' as const, minutes: 0, asked: 0 }), ...(draft ?? { ...stored, endsAt: Math.max(stored.endsAt, stored.startsAt) }) };
  const busyThen = useBusyThen(ports, setUp, at, asked);
  const candidates = candidatesFor({ setUp, data, at, now }, asked, busyThen);
  const chosen = candidates.find((one) => one.member.id === memberId);
  const member = setUp.members.find((one) => one.id === memberId);
  const jobName = (id: string | null): string => setUp.jobs.find((job) => job.id === id)?.name ?? '';
  const job = jobName(jobId);
  const mine = shift === null ? [] : warnings.filter((one) => one.shiftIds.includes(shift.id) && !isKnown(at, one));
  // What a choice that is not saved yet would bring.
  const coming = together && differs ? (chosen?.warnings ?? []) : [];
  const groups = [
    ['open', t('week.pick.open', 'Available')],
    ['warned', t('week.pick.warned', 'With a warning')],
    ['cannot', t('week.pick.cannot', 'Cannot')],
  ] as const;
  const show = (all ? candidates : candidates.filter((one) => one.member.id === memberId));
  const nobody = all && !candidates.some((one) => one.group === 'open');
  const own = (forWhom: 'lead' | 'person'): string => (shift === null ? '' : (noteOf(data.notes, shift, forWhom)?.text ?? ''));

  const person = (one: Candidate): ReactNode => {
    const on = one.member.id === memberId;
    const against = againstText(t, setUp, one);
    const index = setUp.members.filter((other) => other.placeId === at.place.id).findIndex((other) => other.id === one.member.id);
    const is = hm(one.minutes);
    const has = on && (!together || !differs) && shift !== null;
    const hours = one.agreed === null ? (has ? is : t('week.pick.hours', 'would be {is}', { is })) : has ? t('week.pick.has', '{is} of {agreed} agreed', { is, agreed: hm(one.agreed) }) : t('week.pick.would', 'would be {is} of {agreed} agreed', { is, agreed: hm(one.agreed) });
    return (
      <button key={one.member.id} type="button" className={`srw-pick ${on ? 'on' : ''}`} aria-pressed={on} disabled={busy} onClick={() => (on ? setAll(true) : choose(one.member.id))}>
        <Face name={one.member.name} index={index} />
        <span className="grow">
          <b><bdi>{one.member.name}</bdi></b>
          <span className="srw-sub" style={{ display: 'block' }}>
            {against === '' || has ? (
              hours
            ) : (
              <>
                {one.group === 'warned' ? (
                  <span style={{ color: 'var(--warn)', verticalAlign: '-2px', display: 'inline-block', marginInlineEnd: 4 }}>
                    <Icon name="triangle-alert" size={13} />
                  </span>
                ) : null}
                {against}
              </>
            )}
          </span>
        </span>
        {on ? <Icon name="check" /> : null}
      </button>
    );
  };

  const field = (name: 'from' | 'to' | 'pause', label: string, wrong: boolean): ReactNode => (
    <label className="srw-field">
      {label}
      <input
        className="srw-in srw-n"
        inputMode="numeric"
        autoComplete="off"
        dir="ltr"
        value={typed[name]}
        placeholder={name === 'pause' ? '0:00' : '--:--'}
        aria-invalid={wrong && (typed[name] !== '' || tried)}
        onChange={(event) => setTyped((was) => ({ ...was, [name]: event.target.value }))}
        onBlur={settle}
        onKeyDown={(event) => (event.key === 'Enter' ? (event.preventDefault(), shift === null ? finish() : settle()) : undefined)}
      />
    </label>
  );

  return (
    <div
      className="srw-panelin"
      data-part="shift-panel"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        event.preventDefault();
        close();
      }}
    >
      <div className="srw-row">
        <h2 ref={title} tabIndex={-1} style={{ outline: 'none' }}>
          {job === '' ? say.day(stored.day) : t('week.gap.title', '{day}, {job}', { day: say.day(stored.day), job })}
        </h2>
        {shift === null ? null : stored.memberId === null ? (
          <span className="srw-chip danger">
            <Icon name="circle-dashed" size={13} /> {t('week.open', 'Open')}
          </span>
        ) : (
          <span className="srw-chip">
            <Icon name="calendar" size={13} /> {t('week.planned', 'Planned')}
          </span>
        )}
        <button type="button" className="srw-icon" aria-label={t('week.close', 'Close')} onClick={close}>
          <Icon name="x" />
        </button>
      </div>

      {leaving ? (
        <Banner
          tone="warn"
          icon="triangle-alert"
          alert
          title={t('week.leave.title', 'Your change is not saved yet.')}
          action={
            <button type="button" className="srw-do" onClick={onClose}>
              {t('week.leave.drop', 'Discard the change')}
            </button>
          }
        />
      ) : null}
      {before !== null && member !== undefined ? (
        <Banner
          tone="pos"
          icon="check"
          title={t('week.on.title', '{name} is on it.', { name: member.name })}
          action={
            <button type="button" className="srw-do" onClick={() => (setBefore(null), void save({ memberId: before.member }))}>
              <Icon name="undo-2" size={15} /> {t('week.undo', 'Undo')}
            </button>
          }
        >
          {t('week.on.body', 'Told when you publish.')}
        </Banner>
      ) : null}
      {out && !asking ? (
        member !== undefined && member.userId === null ? (
          <Banner tone="info" icon="printer" title={t('week.noAccount.title', '{name} has no account.', { name: member.name })}>
            {t('week.noAccount.body', 'Say it in person, or print the week.')}
            <div style={{ marginTop: 8 }}>
              <button type="button" className="srw-btn low" onClick={() => onPrint(member.id)}>
                <Icon name="printer" size={15} /> {t('week.printWeek', 'Print the week')}
              </button>
            </div>
          </Banner>
        ) : (
          <Banner tone="info" icon="bell">
            {member === undefined ? t('week.out.open', 'This week is published. Whoever you choose is told as soon as you save.') : t('week.out.body', 'This week is published. {name} is told as soon as you save.', { name: member.name })}
          </Banner>
        )
      ) : null}
      {unseen && member !== undefined ? (
        <Banner tone="info" icon="eye-off">
          {t('week.unseen.one', '{name} has not seen the last change yet.', { name: member.name })}
        </Banner>
      ) : null}
      {mine.map((one) => (
        <Banner key={one.key} tone={one.level === 'red' ? 'danger' : 'warn'} icon="triangle-alert" title={`${warningText(t, one, jobName)}${stop(t)}`}>
          {t('week.stillPlan', 'You can still keep it.')}
          <div style={{ marginTop: 8 }}>
            <button type="button" className="srw-btn low" onClick={() => onKnow(one)}>
              {t('week.know', 'I know')}
            </button>
          </div>
        </Banner>
      ))}
      {coming.map((one) => (
        <Banner key={one.key} tone="warn" icon="triangle-alert" title={`${warningText(t, one, jobName)}${stop(t)}`}>
          {t('week.stillPlan', 'You can still keep it.')}
        </Banner>
      ))}
      {asking && shift !== null ? (
        <Banner tone="info" icon="ban" title={t('week.cancel.title', 'Cancel this shift?')}>
          {member === undefined ? t('week.cancel.open', 'It stays in the week as cancelled.') : member.userId === null ? t('week.cancel.noAccount', 'It stays in the week as cancelled. {name} has no account: say it in person.', { name: member.name }) : t('week.cancel.body', 'It stays in the week as cancelled, and {name} is told.', { name: member.name })}
          <div className="srw-row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <button type="button" className="srw-btn main" disabled={busy} onClick={() => onTakeAway(shift)}>
              <Icon name="ban" size={15} /> {t('week.cancel.yes', 'Cancel the shift')}
            </button>
            <button type="button" className="srw-btn" onClick={() => setAsking(false)}>
              {t('week.cancel.no', 'Keep it')}
            </button>
          </div>
        </Banner>
      ) : null}

      <div className="srw-fields">
        {field('from', t('week.from', 'From'), bad.from)}
        {field('to', t('week.to', 'To'), bad.to)}
        {field('pause', t('week.break', 'Break'), bad.pause)}
        <label className="srw-field">
          {t('week.job', 'Job')}
          <select
            className="srw-in"
            value={jobId ?? ''}
            onChange={(event) => {
              const next = event.target.value === '' ? null : event.target.value;
              setJobId(next);
              if (!together) void save({ ...edit, jobId: next });
            }}
          >
            {setUp.jobs.some((one) => one.active) && jobId !== null ? null : <option value="">{t('week.noJob', 'No job')}</option>}
            {setUp.jobs
              .filter((one) => one.active || one.id === jobId)
              .map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      {(typed.from !== '' && bad.from) || (typed.to !== '' && bad.to) || bad.pause || (tried && draft === null) ? (
        <p className="srw-bad" role="alert" style={{ margin: 0 }}>
          {!bad.from && !bad.to && bad.pause ? t('week.bad.break', 'The break is a length, like 0:30, and shorter than the shift.') : t('week.bad.time', 'Write a time like 6:30 or 14:00, and an end that differs from the beginning.')}
        </p>
      ) : from !== null && to !== null && to < from ? (
        <p className="srw-sub" style={{ margin: 0 }}>
          {t('week.nextDay', 'Ends on {day}.', { day: say.day(addDays(stored.day, 1)) })}
        </p>
      ) : null}

      <h3>{t('week.person', 'Person')}</h3>
      <div>
        {nobody ? (
          <>
            <p style={{ margin: '0 0 8px' }}>{t('week.pick.nobody', 'Nobody is available then.')}</p>
            <button type="button" className="srw-btn" disabled={busy} onClick={() => (memberId === null || together ? (setMemberId(null), onOffer(shift)) : choose(null))}>
              <Icon name="megaphone" /> {t('week.pick.offer', 'Leave open and offer it')}
            </button>
          </>
        ) : null}
        {all
          ? groups.map(([group, label]) => {
              const some = show.filter((one) => one.group === group);
              return some.length === 0 ? null : (
                <div key={group} role="group" aria-label={label}>
                  <h4>{label}</h4>
                  {some.map(person)}
                </div>
              );
            })
          : show.map(person)}
        <div className="srw-row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
          {all ? null : (
            <button type="button" className="srw-btn low" onClick={() => setAll(true)}>
              <Icon name="user" size={15} /> {t('week.pick.else', 'Somebody else …')}
            </button>
          )}
          {memberId !== null && !nobody ? (
            <button type="button" className="srw-do" disabled={busy} onClick={() => choose(null)}>
              <Icon name="circle-dashed" size={15} /> {t('week.makeOpen', 'Make it open')}
            </button>
          ) : null}
        </div>
      </div>

      {together && (shift === null || differs || draft === null) ? (
        <button type="button" className="srw-btn main all" disabled={busy} onClick={finish}>
          {shift === null ? t('week.add.save', 'Add the shift') : member === undefined || member.userId === null ? t('week.save', 'Save') : t('week.saveTell', 'Save and tell {name}', { name: member.name })}
        </button>
      ) : null}

      {shift === null ? null : (
        <>
          <hr className="srw-rule" style={{ margin: '2px 0' }} />
          {notesFromStaff(data.notes, shift).map((note) => (
            <Banner key={note.id} tone="info" icon="message-square" title={t('week.note.from', '{name} wrote:', { name: setUp.members.find((one) => one.id === note.memberId)?.name ?? '' })}>
              <bdi>{note.text}</bdi>
            </Banner>
          ))}
          <Note label={t('week.note.person', 'For the person')} icon="message-square" placeholder={t('week.note.personHint', 'Stands on the phone with the shift')} value={own('person')} onSave={(text) => onNote(shift, 'person', text)} />
          <Note label={t('week.note.lead', 'Only for leads')} icon="lock" placeholder={t('week.note.leadHint', 'The person never sees this')} value={own('lead')} onSave={(text) => onNote(shift, 'lead', text)} />
          {asking ? null : (
            <div>
              <button type="button" className="srw-do" disabled={busy} onClick={() => (out ? setAsking(true) : onTakeAway(shift))}>
                <Icon name={out ? 'ban' : 'trash-2'} size={15} /> {out ? t('week.cancel.ask', 'Cancel the shift …') : t('week.takeAway', 'Take it away')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
