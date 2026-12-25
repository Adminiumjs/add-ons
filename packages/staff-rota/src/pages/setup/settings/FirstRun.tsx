/**
 * THE FIRST RUN: a place, people, the numbers, a tablet or not. What is typed
 * is kept with each step, so somebody can stop anywhere, close the browser,
 * and go on where they were: another day, on another computer.
 */
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';

import { useLocaleTag, useNavigate, type AddOnTranslate } from '../../shared/host.ts';
import { listComma } from '../../shared/marks.ts';
import { useSaid } from '../../shared/PageFrame.tsx';
import { SETTINGS, TABLETS, WEEK } from '../../shared/paths.ts';
import { hasTablets } from '../../shared/pin-door.ts';
import { addDays, hereZone, weekOf } from '../../../shared/time.ts';
import { Btn, Num } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { Banner, Icon, Over } from '../../week/parts.tsx';
import { hm } from '../../week/when.ts';
import { addPerson, agreedOf, yes, type Crew } from '../crew.ts';
import { hoursOf, maybeSame, shortOf } from '../names.ts';
import { Field, PickCard, PickOne } from '../parts.tsx';
import { BringList } from '../people/BringList.tsx';
import { FaceOf, SetupFrame } from '../people/frame.tsx';
import { Same } from '../people/Same.tsx';
import { useCrew, type CrewRead } from '../use-crew.ts';
import { Contact } from './Contact.tsx';
import { Council } from './Council.tsx';
import { checkedIn, checkValues, presetIn } from './numbers.ts';
import { Advice, NumbersTable, Presets } from './Numbers.tsx';
import { isZone, reach, savePlace, setContact, startsIn, stepOf, zones, type Starts, type Step } from './place.ts';

const SHOWN = ['place', 'people', 'numbers', 'tablet'] as const;

export function FirstRun({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useCrew(t);
  const [said, speak] = useSaid();
  /** A step somebody went to by hand; until then it is the one they had reached. */
  const [gone, setGone] = useState<Step | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const turned = gone !== null;
  useEffect(() => {
    // A new step begins at its heading, for the eye and for a screen reader.
    if (turned) top.current?.querySelector('h2')?.focus();
  }, [gone, turned]);
  return (
    <SetupFrame t={t} read={read} title={t('setup.firstRun.title', 'Set up the rota')} backTo={SETTINGS} said={said} testId="staff-rota-first-run">
      {(crew, width) => {
        const step = gone ?? stepOf(crew);
        const at = SHOWN.findIndex((one) => one === step);
        const names = { place: t('setup.step.place', 'Place'), people: t('setup.step.people', 'People'), numbers: t('setup.step.numbers', 'Numbers'), tablet: t('setup.step.tablet', 'Tablet') };
        const one = { t, read, crew, go: setGone, speak, low: width < 620 };
        return (
          <div ref={top} style={{ width: '100%', maxWidth: 860, marginInline: 'auto', display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', gap: 20 }}>
            {step === 'done' ? null : (
              <ol className="srs-steps" aria-label={t('setup.steps', 'Steps')}>
                {SHOWN.map((name, index) => (
                  <li key={name} className={index <= at ? 'on' : undefined} aria-current={index === at ? 'step' : undefined}>
                    <i>{index < at ? <Icon name="check" /> : index + 1}</i>
                    <span>{names[name]}</span>
                  </li>
                ))}
              </ol>
            )}
            <section className="srh-card pad" style={{ padding: 22 }} data-part={step}>
              {step === 'place' ? <PlaceStep {...one} /> : step === 'people' ? <PeopleStep {...one} /> : step === 'numbers' ? <NumbersStep {...one} /> : step === 'tablet' ? <TabletStep {...one} /> : <Done {...one} />}
            </section>
            {step === 'done' ? null : <p className="srh-mut">{t('setup.stop', 'You can stop at any time: what you have done is kept, and you go on here.')}</p>}
          </div>
        );
      }}
    </SetupFrame>
  );
}

interface StepProps {
  t: AddOnTranslate;
  read: CrewRead;
  crew: Crew;
  go: (step: Step) => void;
  speak: (words: string) => void;
  low: boolean;
}
const Head = ({ children }: { children: ReactNode }): ReactNode => (
  <h2 className="srh-h2" style={{ fontSize: 17, outline: 'none' }} tabIndex={-1}>
    {children}
  </h2>
);
const Trouble = ({ words }: { words: string | null }): ReactNode =>
  words === null ? null : (
    <Banner tone="danger" icon="triangle-alert" alert>
      {words}
    </Banner>
  );
function Go({ t, back, next, off, onNext, submit }: { t: AddOnTranslate; back?: () => void; next: string; off: boolean; onNext?: () => void; submit?: boolean }): ReactNode {
  return (
    <div className="srs-go">
      {back === undefined ? (
        <span />
      ) : (
        <Btn icon="arrow-left" onClick={back}>
          {t('setup.goBack', 'Back')}
        </Btn>
      )}
      <button type={submit === true ? 'submit' : 'button'} className="srw-btn main" disabled={off} onClick={onNext}>
        {next}
      </button>
    </div>
  );
}

function PlaceStep({ t, read, crew, go }: StepProps): ReactNode {
  const had = crew.places[0];
  const [name, setName] = useState(had?.name ?? '');
  const [zone, setZone] = useState(had?.zone ?? hereZone());
  const [starts, setStarts] = useState<Starts>(had?.starts ?? startsIn(hereZone()));
  const [jobs, setJobs] = useState(crew.jobs.map((one) => one.name).join(listComma(t)));
  const [bad, setBad] = useState<{ field: 'name' | 'zone' | 'all'; text: string } | null>(null);
  const next = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (name.trim() === '') return setBad({ field: 'name', text: t('setup.place.noName', 'Type the name of the place.') });
    if (!isZone(zone.trim())) return setBad({ field: 'zone', text: t('setup.place.badZone', 'Choose one from the list, like Europe/Berlin.') });
    const refused = await read.run(async () => {
      await savePlace(read.ports, crew, { name, zone, starts, jobs });
      await reach(read.ports, crew, 'people');
    });
    if (refused !== null) return setBad({ field: 'all', text: refused });
    go('people');
  };
  return (
    <form className="srs-stack" style={{ gap: 16 }} onSubmit={(event) => void next(event)} noValidate>
      <Head>{t('setup.place.title', 'Where do you work?')}</Head>
      <Field label={t('setup.place.name', 'Name of the place')} value={name} max={80} width={280} focus bad={bad?.field === 'name' ? bad.text : null} onChange={(value) => (setName(value), setBad(null))} />
      <div className="srs-fields">
        <Field label={t('setup.place.zone', 'Clock of')} value={zone} max={64} width={220} list="srs-zones" bad={bad?.field === 'zone' ? bad.text : null} onChange={(value) => (setZone(value), setBad(null))} />
        <datalist id="srs-zones">
          {zones().map((one) => (
            <option key={one} value={one} />
          ))}
        </datalist>
        <div className="srs-stack" style={{ gap: 5 }}>
          <b style={{ fontSize: 13 }}>{t('setup.place.starts', 'The week starts on')}</b>
          <PickOne label={t('setup.place.starts', 'The week starts on')} options={[{ value: 'mon', label: t('setup.mon', 'Monday') }, { value: 'sun', label: t('setup.sun', 'Sunday') }, { value: 'sat', label: t('setup.sat', 'Saturday') }]} value={starts} onPick={(value) => setStarts(value as Starts)} />
        </div>
      </div>
      <Field label={t('setup.place.jobs', 'What people do there')} value={jobs} placeholder={t('setup.place.jobsExample', 'Counter, kitchen')} hint={t('setup.place.jobs.hint', 'With commas between them. Leave it empty if everybody does everything.')} width={420} onChange={setJobs} />
      <p className="srh-mut">{t('setup.place.more', 'More places can follow later.')}</p>
      <Trouble words={bad?.field === 'all' ? bad.text : null} />
      <Go t={t} next={t('setup.next', 'Next')} off={read.busy} submit />
    </form>
  );
}

function PeopleStep({ t, read, crew, go, speak, low }: StepProps): ReactNode {
  const place = crew.places[0]!;
  const [way, setWay] = useState<'list' | 'type'>('type');
  const [list, setList] = useState(false);
  const [name, setName] = useState('');
  const [hours, setHours] = useState('');
  const [bad, setBad] = useState<{ field: 'name' | 'hours' | 'all'; text: string } | null>(null);
  const [turn, setTurn] = useState(0);
  const [asks, setAsks] = useState<string | null>(null);
  const people = crew.people.filter((one) => one.active);
  const mine = people.find((one) => one.userId === read.me.id);
  const same = asks === null ? undefined : crew.people.find((one) => maybeSame({ full: asks, short: shortOf(asks) }, { full: one.full, short: one.short }));

  const add = async (sure = false): Promise<void> => {
    const full = name.replace(/\s+/g, ' ').trim();
    if (!/\p{L}/u.test(full)) return setBad({ field: 'name', text: t('setup.new.noName', 'Type a name.') });
    const agreed = hoursOf(hours);
    if (agreed === false || (agreed ?? 0) > 168 * 60) return setBad({ field: 'hours', text: t('setup.badHours', 'Hours like 20:00 or 7:30.') });
    if (!sure && crew.people.some((one) => maybeSame({ full, short: shortOf(full) }, { full: one.full, short: one.short }))) return setAsks(full);
    setAsks(null);
    const short = shortOf(full, crew.people.map((one) => one.short));
    const refused = await read.run(() => addPerson(read.ports, { full, short, jobIds: [], at: [{ placeId: place.id, agreed }] }));
    if (refused !== null) return setBad({ field: 'all', text: refused });
    speak(t('setup.new.said', '{name} is on the list.', { name: short }));
    setName('');
    setHours('');
    setTurn((now) => now + 1);
  };
  /** Whoever sets this up often works there too: with their account, as the lead, and the one to ask. */
  const addMe = async (): Promise<void> => {
    const refused = await read.run(async () => {
      const made = await addPerson(read.ports, { full: read.me.name, short: shortOf(read.me.name, crew.people.map((one) => one.short)), userId: read.me.id, jobIds: [], at: [{ placeId: place.id, agreed: null, lead: true }] });
      if (place.contactId === null) await setContact(read.ports, place.id, String(made['id']));
    });
    setBad(refused === null ? null : { field: 'all', text: refused });
  };
  const next = async (): Promise<void> => {
    if (name.trim() !== '') return setBad({ field: 'name', text: t('setup.people.open', 'Add this name first, or empty the field.') });
    const refused = await read.run(() => reach(read.ports, crew, 'numbers'));
    if (refused !== null) return setBad({ field: 'all', text: refused });
    go('numbers');
  };
  return (
    <div className="srs-stack" style={{ gap: 16 }}>
      <Head>{t('setup.people.who', 'Who works here?')}</Head>
      <PickCard
        label={t('setup.people.who', 'Who works here?')}
        options={[
          { value: 'list', icon: 'file-up', title: t('setup.list', 'Bring a list'), text: t('setup.list.what', 'a table with one name in each line') },
          { value: 'type', icon: 'pencil', title: t('setup.typeThem', 'Type them in') },
        ]}
        value={way}
        onPick={(value) => {
          setWay(value as 'list' | 'type');
          if (value === 'list') setList(true);
        }}
      />
      {way !== 'type' ? (
        <div>
          <Btn icon="file-up" onClick={() => setList(true)}>
            {t('setup.list', 'Bring a list')}
          </Btn>
        </div>
      ) : same !== undefined && asks !== null ? (
        <Same
          t={t}
          crew={crew}
          person={same}
          full={asks}
          from={t('setup.same.typed', 'Typed in now')}
          more={place.name}
          busy={read.busy}
          onYes={() => {
            setAsks(null);
            setName('');
            setTurn((now) => now + 1);
          }}
          onNo={() => void add(true)}
        />
      ) : (
        <form
          className="srs-fields"
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <Field key={turn} label={t('setup.new.name', 'Name')} value={name} max={120} width={260} focus={turn > 0} bad={bad?.field === 'name' ? bad.text : null} onChange={(value) => (setName(value), setBad(null))} />
          <Field label={t('setup.new.hours', 'Agreed hours a week')} value={hours} placeholder="0:00" mono width={150} bad={bad?.field === 'hours' ? bad.text : null} onChange={(value) => (setHours(value), setBad(null))} />
          <button type="submit" className="srw-btn" style={{ marginTop: 22 }} disabled={read.busy}>
            <Icon name="plus" /> {t('setup.addOne', 'Add')}
          </button>
        </form>
      )}
      {people.length === 0 ? (
        <p className="srh-mut">{t('setup.nobody', 'Nobody here yet.')}</p>
      ) : (
        <ul className="srs-typed" aria-label={t('setup.people.title', 'People')}>
          {people.map((one) => (
            <li key={one.id} data-part="typed">
              <FaceOf crew={crew} person={one} />
              <span className="srh-grow">
                <b><bdi>{one.short}</bdi></b> {one.full === '' || one.full === one.short ? null : <span className="srh-mut"><bdi>{one.full}</bdi></span>}
              </span>
              {one.userId === read.me.id ? <span className="srh-mut">{t('setup.you', 'you')}</span> : null}
              {agreedOf(one) === null ? null : <Num>{hm(agreedOf(one)!)}</Num>}
            </li>
          ))}
        </ul>
      )}
      {mine !== undefined || read.me.name === '' ? null : (
        <div className="srh-row">
          <Btn icon="user-plus" disabled={read.busy} onClick={() => void addMe()}>
            {t('setup.meToo', 'I work here too')}
          </Btn>
          <span className="srh-mut">{t('setup.meToo.what', 'You come onto the list with your account, as the one who leads the place.')}</span>
        </div>
      )}
      {people.length === 0 ? null : <Contact t={t} read={read} crew={crew} place={place} named={false} onTrouble={(words) => setBad(words === null ? null : { field: 'all', text: words })} />}
      <Trouble words={bad?.field === 'all' ? bad.text : null} />
      {people.length === 0 ? null : <p className="srh-mut">{t('setup.people.leads', 'Who leads the place, clears up its hours and approves them, you say on that person’s own page.')}</p>}
      <p className="srh-mut">{t('setup.people.later', 'Accounts, phone numbers and who is under 18 can follow later, on each person’s own page. Whoever is under 18 has other numbers, so do not forget them.')}</p>
      <Go t={t} back={() => go('place')} next={t('setup.next', 'Next')} off={read.busy || people.length === 0} onNext={() => void next()} />
      {list ? (
        <Over low={low} title={t('setup.list', 'Bring a list')} closeLabel={t('setup.close', 'Close')} onClose={() => setList(false)}>
          <div className="srs-sheet srh">
            <header className="srw-row">
              <h2 className="srh-grow">{t('setup.list', 'Bring a list')}</h2>
              <button type="button" className="srw-icon" aria-label={t('setup.close', 'Close')} onClick={() => setList(false)}>
                <Icon name="x" />
              </button>
            </header>
            <BringList
              t={t}
              read={read}
              crew={crew}
              onDone={(count) => {
                setList(false);
                speak(t('setup.list.done', '{count, plural, one {# person is saved.} other {# people are saved.}}', { count }));
              }}
            />
          </div>
        </Over>
      ) : null}
    </div>
  );
}

function NumbersStep({ t, read, crew, go }: StepProps): ReactNode {
  const span = spanIn(useLocaleTag());
  const [bad, setBad] = useState<string | null>(null);
  const settings = crew.settings!;
  const checked = checkedIn(settings);
  const sure = checked !== null && checked.since.length === 0;
  const chosen = presetIn(settings) !== null;
  const save = (act: () => Promise<unknown>): Promise<boolean> => read.run(act).then((refused) => (setBad(refused), refused === null));
  return (
    <div className="srs-stack" style={{ gap: 16 }}>
      <Head>{t('setup.numbers.title', 'Which numbers do you keep to?')}</Head>
      <Presets t={t} read={read} settings={settings} />
      {!chosen ? (
        <p className="srh-mut">{t('setup.numbers.choose', 'Choose where to start from. For another country take “My own” and put in what applies there.')}</p>
      ) : (
        <>
          <Advice t={t} />
          <div className="srh-card" style={{ boxShadow: 'none' }}>
            <NumbersTable t={t} read={read} settings={settings} />
          </div>
          {sure ? (
            <Banner tone="pos" icon="check" title={t('setup.checked', 'Checked by {who}, {day}.', { who: read.me.id === checked.by || checked.by === null ? read.me.name : t('setup.account.somebody', 'Somebody'), day: span(checked.on, checked.on, true) })} />
          ) : (
            <label className="srw-check">
              <input type="checkbox" checked={false} disabled={read.busy} onChange={() => void save(() => read.ports.update('settings', String(settings['id']), checkValues(settings, read.today)))} />
              {t('setup.check', 'I have checked them')}
            </label>
          )}
        </>
      )}
      <Trouble words={bad} />
      <Go t={t} back={() => go('people')} next={t('setup.next', 'Next')} off={read.busy || !sure || !chosen} onNext={() => void save(() => reach(read.ports, crew, 'tablet')).then((done) => (done ? go('tablet') : undefined))} />
    </div>
  );
}

function TabletStep({ t, read, crew, go }: StepProps): ReactNode {
  /** Null until Adminium has answered whether a shared tablet can be used here. */
  const [door, setDoor] = useState<boolean | null>(null);
  const [want, setWant] = useState<'yes' | 'no' | null>(crew.settings?.['set_up'] === 'done' ? (yes(crew.settings['tablet']) ? 'yes' : 'no') : null);
  const [bad, setBad] = useState<string | null>(null);
  useEffect(() => {
    let there = true;
    hasTablets().then(
      (has) => {
        if (!there) return;
        setDoor(has);
        setWant((now) => (has ? (now ?? 'yes') : 'no'));
      },
      () => there && setDoor(false),
    );
    return () => {
      there = false;
    };
  }, []);
  const without = crew.people.filter((one) => one.active && one.userId === null).length;
  const done = (): void =>
    void read
      .run(() => reach(read.ports, crew, 'done', { tablet: want === 'yes' }))
      .then((refused) => {
        setBad(refused);
        if (refused === null) go('done');
      });
  return (
    <div className="srs-stack" style={{ gap: 16 }}>
      <Head>{t('setup.tablet.title', 'A tablet at the door?')}</Head>
      <PickCard
        label={t('setup.tablet.title', 'A tablet at the door?')}
        options={[
          { value: 'yes', icon: 'tablet', title: t('setup.tablet.yes', 'Yes, a shared tablet'), text: door === false ? t('setup.tablet.notHere', 'This Adminium cannot do that yet. A newer one can; the choice is then in the settings.') : t('setup.tablet.yes.what', 'everybody clocks in with four digits'), disabled: door !== true },
          { value: 'no', icon: 'smartphone', title: t('setup.tablet.no', 'No, only their own phones'), text: t('setup.tablet.no.what', 'people without an account cannot clock in then') },
        ]}
        value={want}
        onPick={(value) => setWant(value as 'yes' | 'no')}
      />
      {want === 'no' && without > 0 ? <p>{t('setup.tablet.without', '{count, plural, one {# person has no account yet. A lead can write down their hours, or you link an account on their page.} other {# people have no account yet. A lead can write down their hours, or you link accounts on their pages.}}', { count: without })}</p> : null}
      <Banner icon="users" title={t('setup.council', 'Talk to your works council before you start.')}>
        <Council t={t} years={Number(crew.settings?.['keep_years'] ?? 2)} />
      </Banner>
      <Trouble words={bad} />
      <Go t={t} back={() => go('numbers')} next={t('setup.done', 'Done')} off={read.busy || want === null || door === null} onNext={done} />
    </div>
  );
}

function Done({ t, read, crew, go }: StepProps): ReactNode {
  const to = useNavigate();
  const tablet = yes(crew.settings?.['tablet']);
  // The week that runs is half over, on a Sunday nearly all of it: the first one made is the next.
  const first = addDays(weekOf(read.today, crew.places[0]!.starts), 7);
  return (
    <div className="srs-stack srs-mid" style={{ gap: 14, padding: '18px 0' }}>
      <Icon name="circle-check" size={30} />
      <Head>{t('setup.all', 'Everything is set.')}</Head>
      <p>{t('setup.all.what', 'Now make the first week. Nobody sees it before you publish it.')}</p>
      <div className="srh-row" style={{ justifyContent: 'center' }}>
        <Btn main icon="calendar-days" onClick={() => void to({ to: WEEK, search: { week: first } })}>
          {t('setup.firstWeek', 'Make the first week')}
        </Btn>
        {tablet ? (
          <Btn icon="tablet" onClick={() => void to({ to: TABLETS })}>
            {t('setup.connect', 'Connect the tablet')}
          </Btn>
        ) : null}
        <Btn onClick={() => void to({ to: SETTINGS })}>{t('setup.settings.title', 'Settings')}</Btn>
      </div>
      <button type="button" className="srw-link" onClick={() => go('place')}>
        {t('setup.again', 'Go through it once more')}
      </button>
    </div>
  );
}
