/** When somebody cannot work: every week or on one day, without a word about why. It changes no shift, and it is kept without a signal. */
import { useMemo, useState, type ReactNode } from 'react';

import { useLocaleTag, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { comma } from '../shared/marks.ts';
import { ME, under } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { weekday } from '../../shared/time.ts';
import { momentAt, timeOf } from '../week/when.ts';
import { cannotValues, forget, type Told } from './acts.ts';
import type { QueueLine } from './kept/offline.ts';
import { Choice, Icon, Notice, Press, Screen, Tabs, Typed } from './frame.tsx';
import { cannotIn, membershipIds, WEEKDAYS, type Cannot as Entry, type Me, type Shift } from './mine.ts';
import { troubleText } from './OpenShifts.tsx';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { useMe } from './use-me.ts';
import { useShifts } from './use-shifts.ts';

const KIND = 'cannot';
/** A Monday to Sunday, to have the names of the days. */
const NAMED = ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04', '2024-01-05', '2024-01-06', '2024-01-07'];

interface Kept extends Entry {
  lines: readonly QueueLine[];
}
/** What was told and is still on this phone: a row for each place is one entry. */
export function keptIn(me: Me, lines: readonly QueueLine[], today: string): readonly Kept[] {
  const mine = lines.filter((line) => line.kind === KIND && line.op.type === 'create' && line.state !== 'sent');
  const rows = mine.map((line) => ({ id: line.id, ...(line.op.type === 'create' ? line.op.values : {}) }));
  return cannotIn(me, rows, today).map((one) => ({ ...one, lines: mine.filter((line) => one.ids.includes(line.id)) }));
}

/** A shift that stands in the time somebody just said they cannot work. */
export function hits(told: Told, shift: Shift): boolean {
  if (told.until !== null && shift.day > told.until) return false;
  // With both, every day from the one to the other.
  if (told.day !== null ? (told.until === null ? told.day !== shift.day : told.day > shift.day) : told.weekday !== weekday(shift.day)) return false;
  if (told.from === null || told.to === null) return true;
  return shift.startsAt < momentAt(shift.zone, shift.day, told.to) && momentAt(shift.zone, shift.day, told.from) < shift.endsAt;
}

export function Cannot({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useMe(t);
  const { me, now, today, say, phone, asOf } = read;
  const go = useNavigate();
  const locale = useLocaleTag();
  const dayName = (day: number): string => new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(new Date(`${NAMED[day]!}T12:00:00Z`));
  const own = useShifts(read);
  const rows = useRows('cannot', me === null || me.mine.length === 0 ? null : ask.cannot(membershipIds(me)));
  const [form, setForm] = useState(true);
  const [tab, setTab] = useState<'week' | 'day'>('week');
  const [chosen, setChosen] = useState<number | null>(null);
  const [day, setDay] = useState('');
  const [whole, setWhole] = useState(true);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [until, setUntil] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<Entry | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [said, tell] = useSaid();

  const there = useMemo(() => (me === null ? [] : cannotIn(me, rows.rows, today)), [me, rows.rows, today]);
  const kept = me === null ? [] : keptIn(me, phone.lines, today);
  const [start, end] = [timeOf(from), timeOf(to)];
  const bad = {
    chosen: tab === 'week' && chosen === null ? t('me.cannot.pickDay', 'Choose a day.') : null,
    day: tab === 'day' && (day === '' || day < today) ? (day === '' ? t('me.cannot.pickDay', 'Choose a day.') : t('me.cannot.past', 'This day is over.')) : null,
    from: whole || start !== null ? null : t('me.time.bad', 'A time like 6:30'),
    to: whole ? null : end === null ? t('me.time.bad', 'A time like 6:30') : start !== null && end !== '00:00' && end <= start ? t('me.cannot.night', 'The end is on the same day. For a night, tell the next day too.') : null,
    until: until === null || until === '' ? null : until < today ? t('me.cannot.past', 'This day is over.') : tab === 'day' && until < day ? t('me.cannot.before', 'That is before the first day.') : null,
  };
  const good = Object.values(bad).every((one) => one === null);
  const told: Told = { weekday: tab === 'week' ? chosen : null, day: tab === 'day' ? day : null, from: whole ? null : start, to: whole ? null : end === '00:00' ? '24:00' : end, until: until !== null && until !== '' && !(tab === 'day' && until === day) ? until : null };
  const clash = good ? own.shifts.find((shift) => shift.startsAt > now && hits(told, shift)) : undefined;

  const save = (): void => {
    setChecked(true);
    if (!good || busy || me === null) return;
    const values = { ...told, to: told.to === '24:00' ? '00:00' : told.to };
    const again = [...there, ...kept].some((one) => one.weekday === values.weekday && one.day === values.day && one.from === values.from && one.to === values.to && one.until === values.until);
    const done = (): void => {
      setForm(false);
      setBusy(false);
      setChecked(false);
      setChosen(null);
      setDay('');
      setWhole(true);
      setFrom('');
      setTo('');
      setUntil(null);
      tell(t('me.cannot.told', 'Told.'));
      rows.refetch();
    };
    if (again) return done();
    setBusy(true);
    setTrouble(null);
    void (async () => {
      try {
        for (const row of cannotValues(me.mine, values)) await phone.keep(KIND, 'availability', row);
        done();
      } catch {
        setBusy(false);
        setTrouble(t('refusal.other', 'This could not be saved. Try again.'));
      }
    })();
  };
  const remove = (one: Entry): void => {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    forget(phone.ports, one)
      .then(
        () => (setRemoving(null), tell(t('me.cannot.removed', 'Removed.'))),
        (caught: unknown) => setTrouble(troubleText(t, caught)),
      )
      .finally(() => {
        setBusy(false);
        rows.refetch();
      });
  };

  const title = (one: Entry): string => (one.day !== null ? (one.until === null ? say.day(one.day) : say.days(one.day, one.until)) : one.weekday === null ? '' : t('me.cannot.every', 'Every {day}', { day: dayName(one.weekday) }));
  const times = (one: Entry): ReactNode => (one.from === null || one.to === null ? t('me.cannot.allDay', 'All day') : <span className="srm-n">{`${one.from}–${one.to === '00:00' ? '24:00' : one.to}`}</span>);
  const entry = (one: Entry, extra: ReactNode, onRemove: () => void, off = false): ReactNode => (
    <li key={one.ids.join()} className="srm-row" style={{ minHeight: 64, padding: '8px 6px 8px 14px', gap: 8 }}>
      <span className="srm-grow">
        <b>{title(one)}</b>
        <span style={{ display: 'block' }}>
          {times(one)}
          {one.until === null || one.day !== null ? null : <>{comma(t)}{t('me.cannot.untilDay', 'until {day}', { day: say.day(one.until) })}</>}
        </span>
        {extra}
      </span>
      <button type="button" className="srm-icon" aria-label={t('me.cannot.remove', 'Remove: {what}', { what: title(one) })} {...(off ? { 'aria-disabled': true, style: { opacity: 0.4 } } : {})} onClick={() => (off ? undefined : onRemove())}>
        <Icon name="trash-2" size={21} />
      </button>
    </li>
  );

  const list =
    there.length + kept.length === 0 ? null : (
      <section className="srm-tight">
        <h2>{t('me.cannot.sofar', 'Told so far')}</h2>
        <ul className="srm-card list srm-lines">
          {there.map((one) =>
            removing?.ids.join() === one.ids.join() ? (
              <li key={one.ids.join()} className="srm-tight" style={{ padding: 14 }}>
                <b>{t('me.cannot.sure', 'Remove {what}?', { what: title(one) })}</b>
                <div className="srm-two">
                  <Press off={busy} icon="trash-2" onClick={() => remove(one)}>{t('me.cannot.yes', 'Remove')}</Press>
                  <Press onClick={() => setRemoving(null)}>{t('me.cannot.keep', 'Keep it')}</Press>
                </div>
              </li>
            ) : (
              entry(one, null, () => setRemoving(one), asOf !== null)
            ),
          )}
          {kept.map((one) => {
            const no = one.lines.find((line) => line.state === 'refused');
            return entry(
              one,
              <span className="srm-row srm-small" style={{ gap: 7 }}>
                <span className={no === undefined ? 'srm-warn' : ''} style={{ display: 'inline-flex' }}><Icon name={no === undefined ? 'cloud-upload' : 'circle-x'} size={18} /></span>
                <span>{no === undefined ? t('me.willBeSent', 'will be sent') : t('me.notTaken', 'Not taken: {why}', { why: refusal(t, { code: no.refusal?.code ?? '', message: no.refusal?.message ?? '' }).message })}</span>
              </span>,
              () => void one.lines.reduce(async (before, line) => (await before, await phone.queue.remove(line.id), undefined), Promise.resolve<undefined>(undefined)),
            );
          })}
        </ul>
      </section>
    );

  return (
    <Screen
      t={t}
      title={t('me.cannot.title', 'When I can’t')}
      read={read}
      loading={rows.loading}
      said={said}
      foot={
        <div className="srm-tight">
          {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
          {form ? <Press look="main" off={busy} onClick={save}>{t('me.save', 'Save')}</Press> : <Press icon="plus" onClick={() => setForm(true)}>{t('me.cannot.another', 'Add another')}</Press>}
        </div>
      }
    >
      <p>{t('me.cannot.noWhy', 'You don’t have to say why.')}</p>
      {form ? (
        <section className="srm-card">
          <div className="srm-stack" style={{ gap: 16 }}>
            <Tabs label={t('me.cannot.how', 'How often')} value={tab} onPick={setTab} tabs={[{ value: 'week', label: t('me.cannot.week', 'Every week') }, { value: 'day', label: t('me.cannot.once', 'Once') }]} />
            {tab === 'week' ? (
              <div className="srm-tight">
                <Choice label={t('me.cannot.weekday', 'Weekday')} className="srm-days">
                  {WEEKDAYS.map((key, i) => (
                    <button key={key} type="button" role="radio" aria-checked={chosen === i} aria-label={dayName(i)} className="srm-btn" onClick={() => setChosen(i)}>
                      {say.short(NAMED[i]!)}
                    </button>
                  ))}
                </Choice>
                {checked && bad.chosen !== null ? <b role="alert" style={{ color: 'var(--danger)' }}>{bad.chosen}</b> : null}
              </div>
            ) : (
              <Typed label={t('me.cannot.day', 'Day')} type="date" min={today} value={day} onChange={setDay} bad={checked ? bad.day : null} />
            )}
            <Choice label={t('me.cannot.when', 'When')} className="srm-two">
              {[true, false].map((all) => (
                <button key={String(all)} type="button" role="radio" aria-checked={whole === all} className="srm-btn" onClick={() => setWhole(all)}>
                  {all ? t('me.cannot.allDay', 'All day') : t('me.cannot.fromTo', 'From – to')}
                </button>
              ))}
            </Choice>
            {whole ? null : (
              <div className="srm-two">
                <Typed label={t('me.from', 'From')} inputMode="numeric" autoComplete="off" placeholder="12:00" value={from} onChange={setFrom} bad={checked ? bad.from : null} />
                <Typed label={t('me.to', 'To')} inputMode="numeric" autoComplete="off" placeholder="18:00" value={to} onChange={setTo} bad={checked ? bad.to : null} />
              </div>
            )}
            {until === null ? (
              <Press look="quiet" icon="calendar" onClick={() => setUntil('')}>{tab === 'week' ? t('me.cannot.onlyUntil', 'Only until a date …') : t('me.cannot.more', 'Several days …')}</Press>
            ) : (
              <Typed label={t('me.cannot.until', 'Until (can stay empty)')} type="date" min={tab === 'day' && day !== '' ? day : today} value={until} onChange={setUntil} bad={checked ? bad.until : null} />
            )}
            {clash === undefined ? null : (
              <div className="srm-tight">
                <Notice icon="info" title={t('me.cannot.clash', 'You have a shift then: {day}.', { day: say.day(clash.day) })}>{t('me.cannot.clashBody', 'This changes nothing by itself. Ask for a swap.')}</Notice>
                <Press icon="arrow-right-left" onClick={() => void go({ to: under(ME, 'swap', clash.id) })}>{t('me.cannot.swap', 'Ask for a swap')}</Press>
              </div>
            )}
          </div>
        </section>
      ) : null}
      {list}
    </Screen>
  );
}
