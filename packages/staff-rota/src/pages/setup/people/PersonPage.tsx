/** One person: what everybody reads of them, what the leads of their places read, and what nobody but planners and the pay office does. */
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { Combobox, Dialog, DialogBody, DialogFooter, DialogHeader, useLocaleTag, useNavigate, type AddOnTranslate } from '../../shared/host.ts';
import { useSaid } from '../../shared/PageFrame.tsx';
import { PEOPLE, WEEK } from '../../shared/paths.ts';
import { weekOf } from '../../../shared/time.ts';
import { Btn } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { Banner } from '../../week/parts.tsx';
import { usePorts as useWeekPorts } from '../../week/use-ports.ts';
import { hm } from '../../week/when.ts';
import { addToPlace, forget, here, isBack, jobsOf, keepDetail, keepEmail, keepFull, keepPayrollNo, leave, leavePlace, personalOf, setJob, shiftsAfter, under18Until, type AtPlace, type Crew, type Freed, type Person } from '../crew.ts';
import { asHours, hoursOf } from '../names.ts';
import { Chip, Field, PickSome, Saved, SavingWord } from '../parts.tsx';
import type { SetupPorts, Values } from '../ports.ts';
import { useCrew, type CrewRead } from '../use-crew.ts';
import { AwayCard } from './AwayCard.tsx';
import { Forget } from './Forget.tsx';
import { FaceOf, SetupFrame } from './frame.tsx';

export function PersonPage({ t, personId }: { t: AddOnTranslate; personId: string }): ReactNode {
  const read = useCrew(t);
  const [said, speak] = useSaid();
  return (
    <SetupFrame t={t} read={read} title={t('setup.people.title', 'People')} backTo={PEOPLE} said={said} testId="staff-rota-person">
      {(crew) => {
        const person = crew.people.find((one) => one.id === personId);
        if (person === undefined) return <Banner icon="info">{t('refusal.notFound', 'This is not there any more.')}</Banner>;
        return <One key={person.id} t={t} read={read} crew={crew} person={person} speak={speak} />;
      }}
    </SetupFrame>
  );
}

interface OneProps {
  t: AddOnTranslate;
  read: CrewRead;
  crew: Crew;
  person: Person;
  speak: (words: string) => void;
}
type Asking = { kind: 'leave' } | { kind: 'place'; at: AtPlace } | { kind: 'back' };

function One({ t, read, crew, person, speak }: OneProps): ReactNode {
  const { ports, run, today } = read;
  const week = useWeekPorts();
  const go = useNavigate();
  const span = spanIn(useLocaleTag());
  const [asking, setAsking] = useState<Asking | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [freed, setFreed] = useState<readonly Freed[]>([]);
  const day = (one: string): string => span(one, one, true);
  const placeOf = (id: string): string => crew.places.find((one) => one.id === id)?.name ?? '';
  const at = here(person);
  const trained = jobsOf(person);
  const save = (act: (to: SetupPorts) => Promise<unknown>): Promise<string | null> => run(() => act(ports));
  const loud = (act: (to: SetupPorts) => Promise<unknown>): void => void save(act).then(setTrouble);
  const detail = (one: AtPlace, values: Values): Promise<string | null> => save((to) => keepDetail(to, one, values));
  const [personal, setPersonal] = useState(false);
  useEffect(() => {
    let there = true;
    personalOf(ports, person).then((found) => there && setPersonal(found.what.length > 0), () => undefined);
    return () => {
      there = false;
    };
  }, [ports, person]);
  const others = crew.places.filter((place) => !at.some((one) => one.placeId === place.id));
  const until = under18Until(person, '');

  const hoursBad = (typed: string): string | null => {
    const minutes = hoursOf(typed);
    return minutes === false || (minutes ?? 0) > 168 * 60 ? t('setup.badHours', 'Hours like 20:00 or 7:30.') : null;
  };
  const numberBad = (one: AtPlace) => (typed: string): string | null => {
    const text = typed.trim();
    if (text === '') return null;
    if (!/^[1-9]\d{0,5}$/.test(text)) return t('setup.badNumber', 'A number of up to six digits.');
    const has = crew.people.find((other) => other.id !== person.id && here(other).some((their) => their.placeId === one.placeId && their.staffNo === Number(text)));
    return has === undefined ? null : t('setup.numberTaken', '{name} has this number already.', { name: has.short });
  };
  const done = (words: string, open: readonly Freed[]): void => {
    setAsking(null);
    setFreed(open);
    speak(words);
  };

  return (
    <>
      <div className="srh-head">
        <FaceOf crew={crew} person={person} />
        <h2><bdi>{person.short}</bdi></h2>
        {!person.active ? <Chip icon="log-out">{person.leftOn === null ? t('setup.left.word', 'Has left') : t('setup.left.on', 'Has left, {day}', { day: day(person.leftOn) })}</Chip> : person.userId === null ? <Chip icon="tablet">{t('setup.noAccount', 'No account')}</Chip> : <Chip icon="user-round">{t('setup.account', 'Account')}</Chip>}
        <span className="srh-grow" />
        <SavingWord t={t} saving={read.saving} />
        {person.active ? (
          <Btn icon="log-out" onClick={() => setAsking({ kind: 'leave' })}>
            {t('setup.leave', 'Has left …')}
          </Btn>
        ) : (
          <Btn icon="undo-2" onClick={() => setAsking({ kind: 'back' })}>
            {t('setup.back', 'Is back')}
          </Btn>
        )}
      </div>
      {trouble === null ? null : (
        <Banner tone="danger" icon="triangle-alert" alert>
          {trouble}
        </Banner>
      )}
      {person.active && person.leftOn !== null ? (
        <Banner icon="log-out" action={<Btn onClick={() => loud((to) => to.update('people', person.id, { left_on: null }))}>{t('setup.stays', 'Stays after all')}</Btn>}>
          {t('setup.leaves', 'The last day is {day}. After it: no new shifts and no PIN. Their own hours they can still read.', { day: day(person.leftOn) })}
        </Banner>
      ) : null}
      {!person.active ? <p>{t('setup.gone', '{years, plural, one {No new shifts and no PIN. The hours stay for # year, and whoever has an account still reads their own.} other {No new shifts and no PIN. The hours stay for # years, and whoever has an account still reads their own.}}', { years: Number(crew.settings?.['keep_years'] ?? 2) })}</p> : null}
      {freed.length === 0 ? null : (
        <Banner
          icon="calendar-days"
          action={
            <Btn icon="calendar-days" onClick={() => void go({ to: WEEK, search: { week: weekOf(freed[0]!.shift.day, crew.places.find((one) => one.id === freed[0]!.shift.placeId)?.starts), place: freed[0]!.shift.placeId } })}>
              {t('setup.freed.look', 'Look at them')}
            </Btn>
          }
        >
          <b>{t('setup.freed', '{count, plural, one {# shift after that day is open now.} other {# shifts after that day are open now.}}', { count: freed.length })}</b>
        </Banner>
      )}
      {person.active ? null : (
        <div className="srs-two">
          {person.userId === null ? null : <Account t={t} read={read} crew={crew} person={person} />}
          <Forget t={t} read={read} person={person} />
        </div>
      )}
      {!person.active ? null : (
        <div className="srs-two">
          <div className="srs-stack" style={{ gap: 16 }}>
            <section className="srh-card pad srs-stack" data-part="everybody">
              <h3 className="srh-h2">{t('setup.colleagues', 'What colleagues and leads see')}</h3>
              <Saved label={t('setup.short', 'Short name')} value={person.short} width={220} max={60} check={(typed) => (shortBad(typed) ? t('setup.badShort', 'A name with letters, and two digits at most.') : null)} onSave={(typed) => save((to) => to.update('people', person.id, { short_name: typed }))} />
              <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
                <legend style={{ fontWeight: 700, padding: 0 }}>{t('setup.jobs', 'Jobs')}</legend>
                {crew.jobs.length === 0 ? <p className="srh-mut">{t('setup.noJobs', 'There are no jobs yet. A new one is made with a new person, or under Jobs.')}</p> : null}
                {crew.jobs.map((job) => (
                  <label key={job.id} className="srw-check" style={{ minHeight: 36 }}>
                    <input type="checkbox" checked={trained.has(job.id)} disabled={read.busy || at.length === 0} onChange={() => loud((to) => setJob(to, person, job.id, !trained.has(job.id)))} />
                    <bdi>{job.name}</bdi>
                  </label>
                ))}
              </fieldset>
            </section>
            <AwayCard t={t} read={read} person={person} />
            <Account t={t} read={read} crew={crew} person={person} />
          </div>
          <div className="srs-stack" style={{ gap: 16 }}>
            <section className="srh-card pad srs-stack" data-part="planners">
              <h3 className="srh-h2">{t('setup.planners', 'Only planners and the pay office see this')}</h3>
              <Saved label={t('setup.full', 'Full name')} value={person.full} width={260} max={120} check={(typed) => (typed.trim() === '' ? t('setup.new.noName', 'Type a name.') : null)} onSave={(typed) => save((to) => keepFull(to, person, typed))} />
              <Saved label={t('setup.email', 'E-mail')} type="email" value={person.email} width={260} max={254} hint={t('setup.email.hint', 'Planners only: the pay office does not see it.')} check={(typed) => (typed.trim() === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed.trim()) ? null : t('setup.badMail', 'This is no e-mail address.'))} onSave={(typed) => save((to) => keepEmail(to, person, typed))} />
            </section>
            <section className="srh-card pad srs-stack" data-part="leads">
              <div>
                <h3 className="srh-h2">{t('setup.atPlaces', 'Places and agreed hours a week')}</h3>
                <p className="srh-mut">{t('setup.leadsToo', 'The lead of a place sees what stands here for that place. The phone number is for them and for planners, not for the pay office.')}</p>
              </div>
              <Saved label={t('setup.under18Until', 'Under 18 until')} type="date" value={until ?? ''} width={180} hint={t('setup.under18.hint', 'The 18th birthday. Empty for everybody older.')} onSave={(typed) => save(async (to) => { for (const one of person.at) await keepDetail(to, one, { under_18_until: typed === '' ? null : typed }); })} />
              {at.map((one) => (
                <div key={one.id} className="srs-at" data-part="at-place">
                  <span className="name"><bdi>{placeOf(one.placeId)}</bdi></span>
                  <Saved label={t('setup.hours', 'Agreed hours')} spoken={t('setup.hours.at', 'Agreed hours a week, {place}', { place: placeOf(one.placeId) })} value={one.agreed === null ? '' : hm(one.agreed)} mono width={112} placeholder="0:00" check={hoursBad} onSave={(typed) => detail(one, { hours_week: typed === '' ? null : asHours(hoursOf(typed) || 0) })} />
                  <Saved label={t('setup.staffNo', 'Staff number')} spoken={t('setup.staffNo.at', 'Staff number, {place}', { place: placeOf(one.placeId) })} value={one.staffNo === null ? '' : String(one.staffNo)} mono width={112} max={6} check={numberBad(one)} onSave={(typed) => save((to) => to.update('members', one.id, { staff_no: typed === '' ? null : Number(typed) }))} />
                  <Saved label={t('setup.payrollNo', 'Payroll number')} spoken={t('setup.payrollNo.at', 'Payroll number, {place}', { place: placeOf(one.placeId) })} value={one.payrollNo} mono width={136} max={40} onSave={(typed) => save((to) => keepPayrollNo(to, one, typed))} />
                  <Saved label={t('setup.phone', 'Phone')} spoken={t('setup.phone.at', 'Phone, {place}', { place: placeOf(one.placeId) })} type="tel" value={one.phone} width={150} max={40} onSave={(typed) => detail(one, { phone: typed === '' ? null : typed })} />
                  <label className="srw-check">
                    <input type="checkbox" checked={one.lead} disabled={read.busy} onChange={() => loud((to) => to.update('members', one.id, { lead: !one.lead }))} />
                    {t('setup.leadsPlace', 'Leads this place')}
                  </label>
                  <span className="srh-grow" />
                  <Btn icon="x" onClick={() => setAsking({ kind: 'place', at: one })}>
                    {t('setup.notHere', 'Not here any more')}
                  </Btn>
                </div>
              ))}
              {at.some((one) => one.lead) && person.userId !== null ? <p className="srh-mut">{t('setup.lead.role', 'Whoever leads a place also needs the role “Place lead”, given in Adminium’s own menu, under “People”.')}</p> : null}
              {others.length === 0 ? null : (
                <div className="srs-stack" style={{ gap: 8 }}>
                  <b>{t('setup.another', 'Another place')}</b>
                  <div className="srh-row">
                    {others.map((place) => (
                      <Btn key={place.id} icon="plus" disabled={read.busy} onClick={() => loud((to) => addToPlace(to, person, { placeId: place.id, agreed: null }))}>
                        <bdi>{place.name}</bdi>
                      </Btn>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
      {asking === null ? null : asking.kind === 'back' ? (
        <Back t={t} crew={crew} person={person} busy={read.busy} onClose={() => setAsking(null)} onBack={(places) => void save((to) => isBack(to, person, places)).then((refused) => (setTrouble(refused), done(t('setup.back.said', '{name} is back.', { name: person.short }), [])))} />
      ) : (
        <Leaving
          t={t}
          title={asking.kind === 'leave' ? t('setup.leave.title', 'When was, or is, the last day of {name}?', { name: person.short }) : t('setup.leavePlace.title', '{name} does not work at {place} any more?', { name: person.short, place: placeOf(asking.at.placeId) })}
          from={asking.kind === 'leave' ? (person.leftOn ?? today) : null}
          today={today}
          busy={read.busy}
          count={(from) => shiftsAfter(week, crew.places, asking.kind === 'leave' ? person.at : [asking.at], from)}
          onClose={() => setAsking(null)}
          clear={asking.kind === 'leave' ? (personal ? true : null) : null}
          onLeave={(last, open, clears) =>
            void save((to) => (asking.kind === 'leave' ? leave(to, week, crew, person, last, today).then((count) => (clears ? forget(to, person).then(() => count) : count)) : leavePlace(to, week, crew, person, asking.at, today))).then((refused) => {
              setTrouble(refused);
              if (refused === null) done(t('setup.leave.said', 'Saved.'), open);
              else setAsking(null);
            })
          }
        />
      )}
    </>
  );
}

export const shortBad = (typed: string): boolean => !/\p{L}/u.test(typed) || (typed.match(/\d/g)?.length ?? 0) > 2 || /[/@\\]|www\.|\.\w{2,}$/i.test(typed.trim());

interface LeavingProps {
  t: AddOnTranslate;
  title: string;
  /** The day asked for; null where it is today. */
  from: string | null;
  today: string;
  busy: boolean;
  count: (day: string) => Promise<readonly Freed[]>;
  /** Offered where the person has left for good and something of the kind stands there. */
  clear: true | null;
  onLeave: (day: string, freed: readonly Freed[], clear: boolean) => void;
  onClose: () => void;
}
/** What leaving does is said before it is done: which day, and how many shifts are open afterwards. */
function Leaving({ t, title, from, today, busy, count, clear, onLeave, onClose }: LeavingProps): ReactNode {
  const [last, setLast] = useState(from ?? today);
  const [clears, setClears] = useState(false);
  const [open, setOpen] = useState<readonly Freed[] | null>(null);
  const ask = useMemo(() => ({ count }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    let there = true;
    setOpen(null);
    if (last === '') return;
    ask.count(last).then((found) => there && setOpen(found), () => there && setOpen([]));
    return () => {
      there = false;
    };
  }, [ask, last]);
  return (
    <Dialog open size="sm" onOpenChange={(still) => (still ? undefined : onClose())}>
      <DialogHeader title={title} closeLabel={t('setup.close', 'Close')} />
      <DialogBody>
        <div className="srh srs-stack">
          {from === null ? null : <Field label={t('setup.lastDay', 'Last day at work')} type="date" value={last} width={180} focus onChange={setLast} />}
          <p aria-live="polite">{open === null ? t('setup.leave.counting', 'Looking for shifts after that day …') : open.length === 0 ? t('setup.leave.none', 'There are no shifts after that day.') : t('setup.leave.count', '{count, plural, one {# shift after that day becomes open.} other {# shifts after that day become open.}}', { count: open.length })}</p>
          <p className="srh-mut">{from === null ? t('setup.leavePlace.what', 'From now on no shifts and no clock there. The hours worked there stay.') : last >= today ? t('setup.leave.later', 'After that day: no shifts and no PIN. The hours stay, and this person can still read their own.') : t('setup.leave.now', 'From now on: no shifts and no PIN. The hours stay, and this person can still read their own.')}</p>
          {clear === null || last >= today ? null : (
            <label className="srw-check">
              <input type="checkbox" checked={clears} onChange={() => setClears(!clears)} />
              {t('setup.leave.clear', 'Clear phone, e-mail, note, 18th birthday, the days this person can’t work and the list of mails to them. This cannot be taken back.')}
            </label>
          )}
        </div>
      </DialogBody>
      <DialogFooter>
        <Btn onClick={onClose}>{t('setup.cancel', 'Cancel')}</Btn>
        <Btn main disabled={busy || open === null || last === ''} onClick={() => onLeave(last, open ?? [], clear !== null && clears && last < today)}>
          {from === null ? t('setup.notHere', 'Not here any more') : t('setup.leave.do', 'Has left')}
        </Btn>
      </DialogFooter>
    </Dialog>
  );
}

function Back({ t, crew, person, busy, onBack, onClose }: { t: AddOnTranslate; crew: Crew; person: Person; busy: boolean; onBack: (places: readonly string[]) => void; onClose: () => void }): ReactNode {
  const places = crew.places.filter((place) => person.at.some((one) => one.placeId === place.id));
  const [chosen, setChosen] = useState<readonly string[]>(places.length === 1 ? places.map((one) => one.id) : []);
  return (
    <Dialog open size="sm" onOpenChange={(still) => (still ? undefined : onClose())}>
      <DialogHeader title={t('setup.back.title', 'Where does {name} work again?', { name: person.short })} closeLabel={t('setup.close', 'Close')} />
      <DialogBody>
        <div className="srh srs-stack">
          <PickSome label={t('setup.places', 'Places')} options={places.map((one) => ({ value: one.id, label: one.name }))} value={chosen} onPick={(id, on) => setChosen((now) => (on ? [...now, id] : now.filter((one) => one !== id)))} />
          <p className="srh-mut">{t('setup.back.what', 'The hours from before are still there. The account is still theirs, where they had one; a start code for the tablet is given anew.')}</p>
        </div>
      </DialogBody>
      <DialogFooter>
        <Btn onClick={onClose}>{t('setup.cancel', 'Cancel')}</Btn>
        <Btn main disabled={busy || chosen.length === 0} onClick={() => onBack(chosen)}>
          {t('setup.back', 'Is back')}
        </Btn>
      </DialogFooter>
    </Dialog>
  );
}

/** Whose sign-in this person is. Only an account that is there already can be chosen; making one, and its role, is Adminium's. */
function Account({ t, read, crew, person }: { t: AddOnTranslate; read: CrewRead; crew: Crew; person: Person }): ReactNode {
  const [accounts, setAccounts] = useState<readonly { id: string; name: string }[] | null>(null);
  const [name, setName] = useState('');
  const [bad, setBad] = useState<string | null>(null);
  const { ports } = read;
  useEffect(() => {
    let there = true;
    ports.accounts().then((all) => there && setAccounts(all), () => there && setAccounts([]));
    return () => {
      there = false;
    };
  }, [ports]);
  useEffect(() => {
    let there = true;
    setName('');
    if (person.userId !== null) void ports.namesOf([person.userId]).then((names) => there && setName(names.get(person.userId!) ?? ''), () => undefined);
    return () => {
      there = false;
    };
  }, [ports, person.userId]);
  const taken = new Set(crew.people.map((one) => one.userId));
  const open = (accounts ?? []).filter((one) => !taken.has(one.id));
  // The address behind an account is not told here: whoever has the same full name is offered first, and two of one name are said to be two.
  const plain = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const alike = person.full === '' ? [] : open.filter((one) => plain(one.name) === plain(person.full));
  const twice = new Set(open.map((one) => plain(one.name))).size < open.length;
  const set = (userId: string | null): void => void read.run(() => ports.update('people', person.id, { user_id: userId })).then(setBad);
  return (
    <section className="srh-card pad srs-stack" data-part="account">
      <h3 className="srh-h2">{t('setup.account', 'Account')}</h3>
      {person.userId !== null ? (
        <>
          <p>{t('setup.account.has', '{name} signs in to Adminium and finds this person’s shifts and hours under “My shifts”.', { name: name === '' ? t('setup.account.somebody', 'Somebody') : name })}</p>
          <p className="srh-mut">{t('setup.account.role', 'The account also needs the role “Member of staff”, given in Adminium’s own menu, under “People”.')}</p>
          <div>
            <Btn icon="x" disabled={read.busy} onClick={() => set(null)}>
              {t('setup.account.off', 'Not this account')}
            </Btn>
          </div>
        </>
      ) : (
        <>
          <p>{t('setup.account.none', 'Without one, this person reads the week on paper and clocks in on the tablet at the place.')}</p>
          {alike.length !== 1 ? null : (
            <div>
              <Btn main icon="check" disabled={read.busy} onClick={() => set(alike[0]!.id)}>
                {t('setup.account.this', 'It is the account of {name}', { name: alike[0]!.name })}
              </Btn>
            </div>
          )}
          {!twice ? null : <p className="srh-mut">{t('setup.account.twice', 'Some accounts have the same name. Which is which stands in Adminium’s own menu, under “People”.')}</p>}
          {accounts === null ? null : open.length === 0 ? (
            <p className="srh-mut">{t('setup.account.nobody', 'Everybody who signs in here is linked already. A new account is made in Adminium’s own menu, under “People”.')}</p>
          ) : (
            <Combobox options={open.map((one) => ({ value: one.id, label: one.name }))} value={null} placeholder={t('setup.account.choose', 'Choose an account')} aria-label={t('setup.account.choose', 'Choose an account')} emptyText={t('setup.noneFound', 'Nobody by that name.')} disabled={read.busy} onValueChange={(id) => (id === null ? undefined : set(id))} />
          )}
        </>
      )}
      {bad === null ? null : (
        <small role="alert" className="srw-bad">
          {bad}
        </small>
      )}
    </section>
  );
}
