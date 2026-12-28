/** The people, the places they work at and what they can do. What only planners read stands on each person's own page. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useNavigate, useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import { useSaid } from '../../shared/PageFrame.tsx';
import { PEOPLE, SETTINGS, under } from '../../shared/paths.ts';
import { Btn, Num } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { Banner, Icon, Over } from '../../week/parts.tsx';
import { hm } from '../../week/when.ts';
import { agreedOf, close, here, jobsOf, overdue, under18Until, yes, type Crew, type Person } from '../crew.ts';
import { plain } from '../names.ts';
import { Chip } from '../parts.tsx';
import { useCrew } from '../use-crew.ts';
import { BringList } from './BringList.tsx';
import { FaceOf, SetupFrame } from './frame.tsx';
import { Invented } from './Invented.tsx';
import { NewPerson } from './NewPerson.tsx';

const MANY = 15;

export function People({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useCrew(t);
  const go = useNavigate();
  const span = spanIn(useLocaleTag());
  const [said, speak] = useSaid();
  const [sheet, setSheet] = useState<'new' | 'list' | null>(null);
  const [asked, setAsked] = useState('');
  const [gone, setGone] = useState(false);
  const [closed, setClosed] = useState<readonly string[]>([]);
  const [waiting, setWaiting] = useState(0);
  const closing = useRef(false);
  const { crew, ports, run, today } = read;

  // Whose last day is over has no place and no PIN here any more. Nothing else would do it: no clock runs here.
  useEffect(() => {
    if (crew === null || closing.current) return;
    const late = overdue(crew, today);
    if (late.length === 0) return;
    closing.current = true;
    void run(async () => {
      for (const one of late) await close(ports, one);
    }).then((refused) => {
      if (refused === null) setClosed((now) => [...now, ...late.map((one) => one.short)]);
    });
  }, [crew, today, ports, run]);
  useEffect(() => {
    if (!read.allowed) return;
    let there = true;
    ports.list('away', [{ column: 'member_id', op: 'empty' }, { column: 'state', op: 'eq', value: 'active' }]).then(
      (rows) => there && setWaiting(new Set(rows.map((row) => `${String(row['person_table'])} ${String(row['person_row'])} ${String(row['who'])}`)).size),
      () => undefined,
    );
    return () => {
      there = false;
    };
  }, [ports, read.allowed]);

  const nameOf = (all: Crew, person: Person): ReactNode => {
    const leads = here(person).filter((one) => one.lead).map((one) => all.places.find((place) => place.id === one.placeId)?.name ?? '').filter((one) => one !== '');
    return (
      <span className="srh-name">
        <a
          href={under(PEOPLE, person.id)}
          onClick={(event) => {
            event.preventDefault();
            void go({ to: under(PEOPLE, person.id) });
          }}
        >
          <FaceOf crew={all} person={person} />
          <b style={{ textDecoration: 'underline', textUnderlineOffset: 3 }}><bdi>{person.short}</bdi></b>
          {leads.length === 0 ? null : <span className="srh-mut" style={{ fontWeight: 400 }}>{t('setup.leads', 'leads {place}', { place: listed(t, leads) })}</span>}
        </a>
      </span>
    );
  };
  // Without a shared tablet and without an account nobody can clock in: then it does not say "tablet".
  const tablet = yes(crew?.settings?.['tablet']);
  const with_ = (person: Person): ReactNode => (person.userId !== null ? <Chip icon="user-round">{t('setup.account', 'Account')}</Chip> : tablet ? <Chip icon="tablet">{t('setup.tabletOnly', 'Tablet only')}</Chip> : <Chip icon="circle-dashed" tone="warn">{t('setup.nothing', 'Cannot yet')}</Chip>);

  return (
    <SetupFrame t={t} read={read} title={t('setup.people.title', 'People')} said={said} testId="staff-rota-people">
      {(all, width) => {
        const shown = all.people.filter((one) => (gone ? !one.active : one.active)).filter((one) => asked.trim() === '' || plain(`${one.short} ${one.full}`).includes(plain(asked)));
        const [working, left] = [all.people.filter((one) => one.active).length, all.people.filter((one) => !one.active).length];
        const day = (one: string): string => span(one, one, true);
        const placesOf = (one: Person): string => listed(t, here(one).map((at) => all.places.find((place) => place.id === at.placeId)?.name ?? ''));
        const jobs = (one: Person): string => listed(t, all.jobs.filter((job) => jobsOf(one).has(job.id)).map((job) => job.name));
        const age = (one: Person): string => {
          const until = under18Until(one, today);
          return until === null ? '' : t('setup.until', 'until {day}', { day: day(until) });
        };
        const agreed = (one: Person): ReactNode => {
          const minutes = agreedOf(one);
          return minutes === null ? null : <Num>{hm(minutes)}</Num>;
        };
        return (
          <>
            {closed.length === 0 ? null : <Banner icon="log-out">{t('setup.closed', 'The last day is over for {names}. They have no place and no PIN here any more; their hours stay, and they can still read them.', { names: listed(t, closed) })}</Banner>}
            <Invented t={t} read={read} crew={all} onSaid={speak} />
            {waiting === 0 ? null : (
              <Banner icon="circle-question-mark" action={<Btn onClick={() => void go({ to: under(PEOPLE, 'away') })}>{t('setup.who', 'Say who it is')}</Btn>}>
                {t('setup.waiting', '{count, plural, one {Somebody is away whom nobody here is linked to yet.} other {# people are away whom nobody here is linked to yet.}}', { count: waiting })}
              </Banner>
            )}
            {all.places.length === 0 ? (
              <section className="srh-card pad srs-stack srs-mid" style={{ padding: '30px 18px' }}>
                <h2 className="srh-h2">{t('setup.noPlace', 'There is no place yet.')}</h2>
                <p className="srh-mut">{t('setup.noPlace.body', 'People work at a place: begin with that.')}</p>
                <Btn main onClick={() => void go({ to: under(SETTINGS, 'first-run') })}>
                  {t('setup.start', 'Set up the rota')}
                </Btn>
              </section>
            ) : all.people.length === 0 ? (
              <section className="srh-card pad srs-stack srs-mid" style={{ padding: '30px 18px' }} data-part="nobody">
                <Icon name="users" size={28} />
                <h2 className="srh-h2">{t('setup.nobody', 'Nobody here yet.')}</h2>
                <p className="srh-mut">{t('setup.nobody.body', 'Bring a list, or type the first one.')}</p>
                <div className="srh-row">
                  <Btn main icon="file-up" onClick={() => setSheet('list')}>
                    {t('setup.list', 'Bring a list')}
                  </Btn>
                  <Btn icon="pencil" onClick={() => setSheet('new')}>
                    {t('setup.type', 'Type one in')}
                  </Btn>
                </div>
              </section>
            ) : (
              <>
                <div className="srh-head">
                  <h2>{gone ? t('setup.countLeft', '{count, plural, one {# person has left} other {# people have left}}', { count: left }) : t('setup.count', '{count, plural, one {# person} other {# people}}', { count: working })}</h2>
                  <span className="srh-grow" />
                  {all.people.length <= MANY ? null : <input className="srw-in srh-search" type="search" value={asked} placeholder={t('setup.find', 'Find somebody')} aria-label={t('setup.find', 'Find somebody')} onChange={(event) => setAsked(event.target.value)} />}
                  {left === 0 ? null : <Btn onClick={() => setGone((now) => !now)}>{gone ? t('setup.showHere', 'Who works here') : t('setup.showLeft', 'Who has left ({count})', { count: left })}</Btn>}
                  <Btn main icon="user-plus" onClick={() => setSheet('new')}>
                    {t('setup.add', 'Add people')}
                  </Btn>
                </div>
                <section className="srh-card" aria-label={t('setup.people.title', 'People')}>
                  {shown.length === 0 ? (
                    <p className="srh-mut" style={{ padding: 18 }}>
                      {t('setup.noneFound', 'Nobody by that name.')}
                    </p>
                  ) : width < 760 ? (
                    shown.map((one) => (
                      <div key={one.id} className="srh-person" data-part="person">
                        <div className="srh-row">
                          <span className="srh-grow"><bdi>{nameOf(all, one)}</bdi></span>
                          {one.active ? with_(one) : null}
                        </div>
                        <p className="srh-mut">{[placesOf(one), jobs(one)].filter((part) => part !== '').join(' · ')}</p>
                        <p>
                          {agreedOf(one) === null ? null : (
                            <>
                              {t('setup.aWeek', 'Agreed a week')} {agreed(one)}
                            </>
                          )}
                          {agreedOf(one) === null || (age(one) === '' && one.leftOn === null) ? null : ' · '}
                          {age(one) === '' ? null : t('setup.under18.line', 'Under 18 {until}', { until: age(one) })}
                          {age(one) === '' || one.leftOn === null ? null : ' · '}
                          {one.leftOn === null ? null : t('setup.left.on', 'Has left, {day}', { day: day(one.leftOn) })}
                        </p>
                      </div>
                    ))
                  ) : (
                    <table>
                      <thead>
                        <tr>
                          <th scope="col">{t('setup.new.name', 'Name')}</th>
                          {gone ? <th scope="col">{t('setup.lastDay', 'Last day at work')}</th> : (
                            <>
                              <th scope="col">{t('setup.places', 'Places')}</th>
                              <th scope="col">{t('setup.jobs', 'Jobs')}</th>
                              <th scope="col" className="srh-end">{t('setup.hours', 'Agreed hours')}</th>
                              <th scope="col">{t('setup.under18', 'Under 18')}</th>
                              <th scope="col">{t('setup.with', 'Clocks in with')}</th>
                            </>
                          )}
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((one) => (
                          <tr key={one.id} data-part="person">
                            <th scope="row"><bdi>{nameOf(all, one)}</bdi></th>
                            {gone ? <td>{one.leftOn === null ? '' : day(one.leftOn)}</td> : (
                              <>
                                <td>{placesOf(one)}</td>
                                <td>{jobs(one)}</td>
                                <td className="srh-end">{agreed(one)}</td>
                                <td>{age(one)}</td>
                                <td>{one.leftOn === null ? with_(one) : <Chip icon="log-out">{t('setup.lastOn', 'Last day {day}', { day: day(one.leftOn) })}</Chip>}</td>
                              </>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </section>
              </>
            )}
            {sheet === 'new' ? <NewPerson t={t} read={read} crew={all} low={width < 620} onList={() => setSheet('list')} onClose={() => setSheet(null)} onSaid={speak} /> : null}
            {sheet === 'list' ? (
              <Over low={width < 620} title={t('setup.list', 'Bring a list')} closeLabel={t('setup.close', 'Close')} onClose={() => setSheet(null)}>
                <div className="srs-sheet srh">
                  <header className="srw-row">
                    <h2 className="srh-grow">{t('setup.list', 'Bring a list')}</h2>
                    <button type="button" className="srw-icon" aria-label={t('setup.close', 'Close')} onClick={() => setSheet(null)}>
                      <Icon name="x" />
                    </button>
                  </header>
                  <BringList
                    t={t}
                    read={read}
                    crew={all}
                    onDone={(count) => {
                      setSheet(null);
                      speak(t('setup.list.done', '{count, plural, one {# person is saved.} other {# people are saved.}}', { count }));
                    }}
                  />
                </div>
              </Over>
            ) : null}
          </>
        );
      }}
    </SetupFrame>
  );
}
