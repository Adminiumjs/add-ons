/** Somebody new: a name, a place, what they can do, and how many hours are agreed. Nothing else is asked here. */
import { useState, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import { Btn } from '../../hours/parts.tsx';
import { Banner, Icon, Over } from '../../week/parts.tsx';
import { addPerson, addToPlace, jobsNamed, type Crew, type Person } from '../crew.ts';
import { hoursOf, maybeSame, shortOf } from '../names.ts';
import { Field, PickSome } from '../parts.tsx';
import type { CrewRead } from '../use-crew.ts';
import { Same } from './Same.tsx';

export interface NewPersonProps {
  t: AddOnTranslate;
  read: CrewRead;
  crew: Crew;
  low: boolean;
  onList: () => void;
  onClose: () => void;
  onSaid: (words: string) => void;
}

export function NewPerson({ t, read, crew, low, onList, onClose, onSaid }: NewPersonProps): ReactNode {
  const [name, setName] = useState('');
  const [places, setPlaces] = useState<readonly string[]>(crew.places.slice(0, 1).map((one) => one.id));
  const [jobs, setJobs] = useState<readonly string[]>([]);
  const [hours, setHours] = useState<Readonly<Record<string, string>>>({});
  const [job, setJob] = useState<string | null>(null);
  const [bad, setBad] = useState<{ field: 'name' | 'place' | 'hours' | 'all'; text: string } | null>(null);
  const [same, setSame] = useState<{ person: Person; more: boolean } | null>(null);
  const [turn, setTurn] = useState(0);
  const short = name.trim() === '' ? '' : shortOf(name, crew.people.map((one) => one.short));
  const several = places.length > 1;

  const save = async (more: boolean, joined?: Person | 'nobody'): Promise<void> => {
    const full = name.replace(/\s+/g, ' ').trim();
    if (!/\p{L}/u.test(full)) return setBad({ field: 'name', text: t('setup.new.noName', 'Type a name.') });
    if (places.length === 0) return setBad({ field: 'place', text: t('setup.new.noPlace', 'Choose a place.') });
    const at = places.map((placeId) => ({ placeId, agreed: hoursOf(hours[placeId] ?? '') }));
    if (at.some((one) => one.agreed === false || (one.agreed ?? 0) > 168 * 60)) return setBad({ field: 'hours', text: t('setup.badHours', 'Hours like 20:00 or 7:30.') });
    const found = joined === undefined ? crew.people.find((one) => maybeSame({ full, short: shortOf(full) }, { full: one.full, short: one.short })) : undefined;
    if (found !== undefined) return setSame({ person: found, more });
    setBad(null);
    const refused = await read.run(async () => {
      const lines = at.map((one) => ({ placeId: one.placeId, agreed: one.agreed === false ? null : one.agreed }));
      if (joined !== undefined && joined !== 'nobody') for (const line of lines) await addToPlace(read.ports, joined, line);
      else await addPerson(read.ports, { full, short, jobIds: jobs, at: lines });
    });
    setSame(null);
    if (refused !== null) return setBad({ field: 'all', text: refused });
    onSaid(t('setup.new.said', '{name} is on the list.', { name: joined !== undefined && joined !== 'nobody' ? joined.short : short }));
    if (!more) return onClose();
    // The next one works at the same place, most likely.
    setName('');
    setJobs([]);
    setHours({});
    setTurn((now) => now + 1);
  };
  const addJob = async (): Promise<void> => {
    const typed = (job ?? '').trim();
    if (typed === '') return setJob(null);
    let made: string | undefined;
    const refused = await read.run(async () => {
      made = (await jobsNamed(read.ports, crew.jobs, [typed])).get(typed.toLowerCase());
    });
    if (refused !== null) return setBad({ field: 'all', text: refused });
    if (made !== undefined) setJobs((now) => [...new Set([...now, made!])]);
    setJob(null);
  };

  const title = t('setup.new.title', 'A new person');
  return (
    <Over low={low} title={title} closeLabel={t('setup.close', 'Close')} onClose={onClose}>
      <div className="srs-sheet srh">
        <header className="srw-row">
          <h2 className="srh-grow">{title}</h2>
          <button type="button" className="srw-icon" aria-label={t('setup.close', 'Close')} onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>
        {same !== null ? (
          <Same t={t} crew={crew} person={same.person} full={name} from={t('setup.same.typed', 'Typed in now')} more={listed(t, places.map((id) => crew.places.find((one) => one.id === id)?.name ?? ''))} busy={read.busy} onYes={() => void save(same.more, same.person)} onNo={() => void save(same.more, 'nobody')} />
        ) : (
          <form
            className="srs-stack"
            style={{ gap: 18 }}
            onSubmit={(event) => {
              event.preventDefault();
              void save(false);
            }}
          >
            <div>
              <Field key={turn} label={t('setup.new.name', 'Name')} value={name} max={120} focus bad={bad?.field === 'name' ? bad.text : null} onChange={(next) => (setName(next), setBad(null))} />
              <p className="srh-mut" style={{ marginTop: 6 }}>{short === '' ? t('setup.new.everybody', 'Everybody sees the short name only.') : t('setup.new.short', 'Everybody sees {name}', { name: short })}</p>
            </div>
            <div className="srs-stack" style={{ gap: 8 }}>
              <b>{t('setup.new.place', 'Place')}</b>
              <PickSome label={t('setup.new.place', 'Place')} options={crew.places.map((one) => ({ value: one.id, label: one.name }))} value={places} onPick={(id, on) => (setPlaces((now) => (on ? [...now, id] : now.filter((one) => one !== id))), setBad(null))} />
              {bad?.field === 'place' ? <small role="alert" className="srw-bad">{bad.text}</small> : null}
            </div>
            <div className="srs-stack" style={{ gap: 8 }}>
              <b>{t('setup.new.job', 'Job')}</b>
              <div className="srh-row">
                {crew.jobs.length === 0 ? null : <PickSome label={t('setup.new.job', 'Job')} options={crew.jobs.map((one) => ({ value: one.id, label: one.name }))} value={jobs} onPick={(id, on) => setJobs((now) => (on ? [...now, id] : now.filter((one) => one !== id)))} />}
                {job === null ? (
                  <Btn icon="plus" onClick={() => setJob('')}>
                    {t('setup.new.otherJob', 'Another job')}
                  </Btn>
                ) : (
                  <Field
                    label={<span className="sr-only">{t('setup.new.jobName', 'Name of the job')}</span>}
                    placeholder={t('setup.new.jobName', 'Name of the job')}
                    value={job}
                    max={60}
                    width={170}
                    focus
                    onChange={setJob}
                    onBlur={() => void addJob()}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      event.preventDefault();
                      void addJob();
                    }}
                  />
                )}
              </div>
            </div>
            <div className="srs-fields">
              {(several ? places : places.slice(0, 1)).map((id, index) => {
                const place = crew.places.find((one) => one.id === id)?.name ?? '';
                return <Field key={id} label={several ? t('setup.new.hoursAt', 'Agreed hours a week, {place}', { place }) : t('setup.new.hours', 'Agreed hours a week')} value={hours[id] ?? ''} placeholder="0:00" mono width={several ? 170 : 150} bad={bad?.field === 'hours' && index === 0 ? bad.text : null} onChange={(next) => (setHours((now) => ({ ...now, [id]: next })), setBad(null))} />;
              })}
            </div>
            {bad?.field === 'all' ? (
              <Banner tone="danger" icon="triangle-alert" alert>
                {bad.text}
              </Banner>
            ) : null}
            <div className="srh-row">
              <button type="submit" className="srw-btn main" disabled={read.busy}>
                {t('setup.save', 'Save')}
              </button>
              <Btn disabled={read.busy} onClick={() => void save(true)}>
                {t('setup.new.next', 'Save and type the next')}
              </Btn>
            </div>
            <div className="srs-part">
              <b>{t('setup.new.many', 'Many at once')}</b>
              <Btn icon="file-up" onClick={onList}>
                {t('setup.list', 'Bring a list')}
              </Btn>
            </div>
          </form>
        )}
      </div>
    </Over>
  );
}
