/** What was set once and may change: the numbers and who looked at them, the tablet, how long hours stay. Each is saved as it is left. */
import { useEffect, useState, type ReactNode } from 'react';

import { useNavigate, type AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import { JOBS, MESSAGES, OLD_HOURS, PLACES, SETTINGS, TABLETS, under } from '../../shared/paths.ts';
import { hasTablets } from '../../shared/pin-door.ts';
import { useSaid } from '../../shared/PageFrame.tsx';
import { Btn } from '../../hours/parts.tsx';
import { Banner } from '../../week/parts.tsx';
import { yes } from '../crew.ts';
import { PickOne, Saved, SavingWord } from '../parts.tsx';
import { SetupFrame } from '../people/frame.tsx';
import type { Values } from '../ports.ts';
import { useCrew } from '../use-crew.ts';
import { Contact } from './Contact.tsx';
import { Council } from './Council.tsx';
import { shown, typedNumber, type NumberOf } from './numbers.ts';
import { CheckedNote, NumbersTable, Presets } from './Numbers.tsx';
import { losesAnHour } from './server-clock.ts';

const Line = ({ title, text, children, end }: { title: string; text?: string; children?: ReactNode; end?: ReactNode }): ReactNode => (
  <div className="srs-line">
    <div className="srh-grow">
      <b>{title}</b>
      {text === undefined ? null : <p className="srh-mut">{text}</p>}
      {children}
    </div>
    {end === undefined ? null : <div className="srs-end">{end}</div>}
  </div>
);
const CLOCKED: readonly NumberOf[] = [
  { column: 'forgot_after_hours', kind: 'hours', from: 0, to: 24 },
  { column: 'forgot_most_hours', kind: 'hours', from: 0, to: 24 },
  { column: 'late_out_hours', kind: 'hours', from: 0, to: 24 },
];

export function Settings({ t }: { t: AddOnTranslate }): ReactNode {
  const read = useCrew(t);
  const go = useNavigate();
  const [said] = useSaid();
  const [trouble, setTrouble] = useState<string | null>(null);
  const [door, setDoor] = useState<boolean | null>(null);
  const [october, setOctober] = useState(false);
  useEffect(() => {
    if (!read.allowed) return;
    let there = true;
    hasTablets().then((has) => there && setDoor(has), () => there && setDoor(null));
    void losesAnHour().then((loses) => there && setOctober(loses));
    return () => {
      there = false;
    };
  }, [read.allowed]);
  const { ports, run } = read;
  return (
    <SetupFrame t={t} read={read} title={t('setup.settings.title', 'Settings')} said={said} testId="staff-rota-settings">
      {(crew) => {
        const settings = crew.settings!;
        const save = (values: Values): Promise<string | null> => run(() => ports.update('settings', String(settings['id']), values));
        const loud = (values: Values): void => void save(values).then(setTrouble);
        const [names, digits, tablet] = [yes(settings['tablet_names']), String(settings['digits'] ?? 4), yes(settings['tablet'])];
        const what = [t('setup.clock.after', 'After the end of the shift'), t('setup.clock.most', 'After coming, without a shift'), t('setup.clock.late', 'A clock-out later than this is a new question')];
        const onOff = [{ value: 'yes', label: t('setup.yes', 'Yes') }, { value: 'no', label: t('setup.no', 'No') }];
        return (
          <>
            {trouble === null ? null : (
              <Banner tone="danger" icon="triangle-alert" alert>
                {trouble}
              </Banner>
            )}
            {settings['set_up'] === 'done' ? null : (
              <Banner icon="list-checks" title={t('setup.unfinished', 'Setting up is not finished.')} action={<Btn main onClick={() => void go({ to: under(SETTINGS, 'first-run') })}>{t('setup.goOn', 'Go on')}</Btn>}>
                {t('setup.unfinished.body', 'You go on where you stopped.')}
              </Banner>
            )}
            {october ? (
              <Banner tone="warn" icon="clock" title={t('setup.october.title', 'In the night the clocks go back, a stay can come out an hour short.')}>
                {t('setup.october', 'The clock of this server goes back too, and its database keeps the doubled hour once. Set the server’s own clock to UTC and it is right; the clocks of your places stay as they are. Until then, look at the hours of that night.')}
              </Banner>
            ) : null}
            <div className="srs-two uneven">
              <section className="srh-card" data-part="numbers">
                <div className="srs-stack" style={{ padding: '16px 18px', gap: 12 }}>
                  <div className="srh-row">
                    <h2 className="srh-h2 srh-grow">{t('setup.step.numbers', 'Numbers')}</h2>
                    <SavingWord t={t} saving={read.saving} />
                  </div>
                  <Presets t={t} read={read} settings={settings} />
                  <CheckedNote t={t} read={read} settings={settings} />
                </div>
                <NumbersTable t={t} read={read} settings={settings} />
              </section>
              <div className="srs-stack" style={{ gap: 16 }}>
                <section className="srh-card pad" data-part="tablet">
                  <h2 className="srh-h2" style={{ paddingBottom: 12 }}>{t('setup.step.tablet', 'Tablet')}</h2>
                  {door === false ? (
                    <Line title={t('setup.tablet.shared', 'A shared tablet at the door')} text={t('setup.tablet.notHere', 'This Adminium cannot do that yet. A newer one can; the choice is then in the settings.')} />
                  ) : (
                    <Line title={t('setup.tablet.shared', 'A shared tablet at the door')} text={t('setup.tablet.shared.what', 'Without one, only people with an account can clock in.')}>
                      <div className="srh-row" style={{ marginTop: 10 }}>
                        <PickOne label={t('setup.tablet.shared', 'A shared tablet at the door')} disabled={read.busy || door === null} options={onOff} value={tablet ? 'yes' : 'no'} onPick={(value) => loud({ tablet: value === 'yes' })} />
                        {tablet ? <Btn onClick={() => void go({ to: TABLETS })}>{t('setup.tablet.open', 'Tablets and PINs')}</Btn> : null}
                      </div>
                    </Line>
                  )}
                  {!tablet || door === false ? null : (
                    <>
                      <Line title={t('setup.first', 'First page shows')} text={t('setup.first.what', 'Without names, everybody types their staff number.')}>
                        <div style={{ marginTop: 10 }}>
                          <PickOne label={t('setup.first', 'First page shows')} disabled={read.busy} options={[{ value: 'names', label: t('setup.first.names', 'Names') }, { value: 'numbers', label: t('setup.first.numbers', 'Staff numbers') }]} value={names ? 'names' : 'numbers'} onPick={(value) => loud({ tablet_names: value === 'names' })} />
                        </div>
                        {names || crew.people.every((one) => !one.active || one.at.every((at) => !at.active || at.staffNo !== null)) ? null : (
                          <p className="srw-bad" style={{ marginTop: 8 }}>
                            {t('setup.first.missing', 'Without a staff number they cannot clock in: {names}', { names: listed(t, crew.people.filter((one) => one.active && one.at.some((at) => at.active && at.staffNo === null)).map((one) => one.short)) })}
                          </p>
                        )}
                      </Line>
                      <Line title={t('setup.whoIsIn', 'Shows who is in')} end={<PickOne label={t('setup.whoIsIn', 'Shows who is in')} disabled={read.busy} options={onOff} value={yes(settings['who_is_in']) ? 'yes' : 'no'} onPick={(value) => loud({ who_is_in: value === 'yes' })} />} />
                      <Line title={t('setup.digits', 'Digits of a PIN')} text={t('setup.digits.what', 'With another number everybody chooses a new PIN.')} end={<PickOne label={t('setup.digits', 'Digits of a PIN')} disabled={read.busy} options={['4', '6'].map((value) => ({ value, label: value }))} value={digits} onPick={(value) => loud({ digits: Number(value) })} />} />
                    </>
                  )}
                </section>
                <section className="srh-card pad" data-part="contact">
                  <h2 className="srh-h2" style={{ paddingBottom: 12 }}>{t('setup.places', 'Places')}</h2>
                  <div className="srs-stack">
                    {crew.places.map((place) => (
                      <Contact key={place.id} t={t} read={read} crew={crew} place={place} named={crew.places.length > 1} onTrouble={setTrouble} />
                    ))}
                    <div className="srh-row">
                      <Btn onClick={() => void go({ to: PLACES })}>{t('setup.places', 'Places')}</Btn>
                      <Btn onClick={() => void go({ to: JOBS })}>{t('setup.jobs', 'Jobs')}</Btn>
                    </div>
                  </div>
                </section>
                <section className="srh-card pad" data-part="messages">
                  <h2 className="srh-h2" style={{ paddingBottom: 12 }}>{t('setup.messages', 'Messages')}</h2>
                  <Line title={t('setup.messages.sent', 'Who was told what')} text={t('setup.messages.what', 'And whom no mail could reach.')} end={<Btn onClick={() => void go({ to: MESSAGES })}>{t('setup.open', 'Open')}</Btn>} />
                </section>
                <section className="srh-card pad" data-part="clock-out">
                  <h2 className="srh-h2" style={{ paddingBottom: 12 }}>{t('setup.clock', 'Ask about a missing clock-out')}</h2>
                  {CLOCKED.map((of, index) => (
                    <Line
                      key={of.column}
                      title={what[index]!}
                      end={
                        <span className="srs-cell" style={{ alignItems: 'flex-start' }}>
                          <Saved label={null} spoken={what[index]!} mono width={74} value={shown(of, settings[of.column])} check={(typed) => (typedNumber(of, typed) === null ? t('setup.badNumberHours', 'Like 8:00, at most {most}.', { most: '24:00' }) : null)} onSave={(typed) => save({ [of.column]: typedNumber(of, typed)! })} />
                          <span className="srh-mut srs-unit">{t('setup.h', 'h')}</span>
                        </span>
                      }
                    />
                  ))}
                </section>
                <section className="srh-card pad" data-part="keeping">
                  <h2 className="srh-h2" style={{ paddingBottom: 12 }}>{t('setup.keeping', 'Keeping')}</h2>
                  <Line
                    title={t('setup.keep', 'Keep hours for')}
                    text={t('setup.keep.least', 'Two years at least.')}
                    end={
                      <span className="srs-cell" style={{ alignItems: 'flex-start', maxWidth: 190 }}>
                        <Saved
                          label={null}
                          spoken={t('setup.keep.spoken', 'Keep hours for, years')}
                          mono
                          width={90}
                          value={String(settings['keep_years'] ?? 2)}
                          check={(typed) => {
                            const years = /^\d{1,2}$/.test(typed.trim()) ? Number(typed) : NaN;
                            return years < 2 ? t('setup.keep.tooFew', 'Not less than two years. An office may ask for them that long.') : years <= 30 ? null : t('setup.badRange', 'From {from} to {to}.', { from: 2, to: 30 });
                          }}
                          onSave={(typed) => save({ keep_years: Number(typed) })}
                        />
                        <span className="srs-unit">{t('setup.years', 'years')}</span>
                      </span>
                    }
                  />
                  <Line title={t('setup.old', 'Old hours')} text={t('setup.old.what', 'Nothing is removed by itself.')} end={<Btn onClick={() => void go({ to: OLD_HOURS })}>{t('setup.open', 'Open')}</Btn>} />
                </section>
                <section className="srh-card pad srs-stack" data-part="before">
                  <h2 className="srh-h2">{t('setup.before', 'Before you start')}</h2>
                  <p>{t('setup.council', 'Talk to your works council before you start.')}</p>
                  <Council t={t} years={Number(settings['keep_years'] ?? 2)} />
                </section>
              </div>
            </div>
          </>
        );
      }}
    </SetupFrame>
  );
}
