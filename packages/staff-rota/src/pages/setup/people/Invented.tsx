/** The people of the sample who are still here once it was removed: said, and put away for good with one press. */
import { useState, type ReactNode } from 'react';

import { Dialog, DialogBody, DialogFooter, DialogHeader, type AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import { Btn } from '../../hours/parts.tsx';
import { Banner } from '../../week/parts.tsx';
import { usePorts } from '../../week/use-ports.ts';
import type { Crew } from '../crew.ts';
import { inventedIn, putAway } from '../sample.ts';
import type { CrewRead } from '../use-crew.ts';

export function Invented({ t, read, crew, onSaid }: { t: AddOnTranslate; read: CrewRead; crew: Crew; onSaid: (words: string) => void }): ReactNode {
  const week = usePorts();
  const [asking, setAsking] = useState(false);
  /** Those somebody says are people of theirs. */
  const [real, setReal] = useState<ReadonlySet<string>>(new Set());
  const [bad, setBad] = useState<string | null>(null);
  const invented = inventedIn(crew);
  if (invented === null) return null;
  const { people, places } = invented;
  const turn = (id: string): void => setReal((now) => new Set(now.has(id) ? [...now].filter((one) => one !== id) : [...now, id]));
  const go = async (): Promise<void> => {
    const refused = await read.run(() => putAway(read.ports, week, crew, real, read.today));
    setBad(refused);
    if (refused !== null) return;
    setAsking(false);
    setReal(new Set());
    onSaid(t('setup.sample.done', 'The sample is put away.'));
  };
  return (
    <>
      <Banner icon="info" action={<Btn onClick={() => (setBad(null), setAsking(true))}>{t('setup.sample.do', 'Put the sample away …')}</Btn>}>
        <span data-part="invented">{people.length === 0 ? t('setup.sample.places', '{names} came with the sample, and nobody works there.', { names: listed(t, places.map((one) => one.name)) }) : t('setup.sample.people', '{count, plural, one {# person here is invented and came with the sample.} other {# people here are invented and came with the sample.}}', { count: people.length })}</span>
      </Banner>
      {asking ? (
        <Dialog open size="md" onOpenChange={(still) => (still ? undefined : setAsking(false))}>
          <DialogHeader title={t('setup.sample.ask', 'Put the sample away for good?')} closeLabel={t('setup.close', 'Close')} />
          <DialogBody>
            <div className="srh srs-stack">
              <p>{t('setup.sample.first', 'Remove the sample on this add-on’s page in Adminium first, and untick “Keep the ones I changed” there: most of it goes with it. What you approved or made a pay file of stays, because approved hours are never deleted.')}</p>
              <p>{t('setup.sample.what', 'Here the rest goes out of every list of the rota, with its hours and its pay files. Nobody can give these people a shift or write to them any more. This cannot be taken back.')}</p>
              {people.length === 0 ? null : (
                <fieldset className="srs-stack" style={{ border: 0, padding: 0, margin: 0, gap: 6 }}>
                  <legend style={{ fontWeight: 600, padding: 0, marginBottom: 6 }}>{t('setup.sample.who', 'Untick whoever is a real person')}</legend>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 6 }}>
                    {people.map((one) => (
                      <label key={one.id} className="srh-row" style={{ minHeight: 32 }}>
                        <input type="checkbox" checked={!real.has(one.id)} disabled={read.busy} onChange={() => turn(one.id)} /> <bdi>{one.short}</bdi>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              {bad === null ? null : (
                <small role="alert" className="srw-bad">
                  {bad}
                </small>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Btn onClick={() => setAsking(false)}>{t('setup.cancel', 'Cancel')}</Btn>
            <Btn main disabled={read.busy} onClick={() => void go()}>
              {t('setup.sample.yes', 'Put it away')}
            </Btn>
          </DialogFooter>
        </Dialog>
      ) : null}
    </>
  );
}
