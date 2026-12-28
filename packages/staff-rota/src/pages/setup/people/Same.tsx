/** "Is this the same Mia?" Two rows side by side, and a yes from somebody who knows: nobody is joined with another by a machine. */
import type { ReactNode } from 'react';

import { useLocaleTag, type AddOnTranslate } from '../../shared/host.ts';
import { listed } from '../../shared/marks.ts';
import { Btn } from '../../hours/parts.tsx';
import { spanIn } from '../../hours/say.ts';
import { here, jobsOf, type Crew, type Person } from '../crew.ts';

export interface SameProps {
  t: AddOnTranslate;
  crew: Crew;
  person: Person;
  /** The name that came now, where from, and what came with it. */
  full: string;
  from: string;
  more: string;
  busy: boolean;
  onYes: () => void;
  onNo: () => void;
}
export function Same({ t, crew, person, full, from, more, busy, onYes, onNo }: SameProps): ReactNode {
  const span = spanIn(useLocaleTag());
  const places = here(person).map((one) => crew.places.find((place) => place.id === one.placeId)?.name ?? '').filter((one) => one !== '');
  const trained = jobsOf(person);
  const jobs = crew.jobs.filter((one) => trained.has(one.id)).map((one) => one.name);
  const known = person.since === null ? t('setup.same.known', 'Here already') : t('setup.same.since', 'Here since {day}', { day: span(person.since, person.since, true) });
  return (
    <section className="srs-stack" data-part="same">
      <h3 className="srh-h2">{t('setup.same.title', 'Is this the same {name}?', { name: person.short.split(' ')[0] ?? person.short })}</h3>
      <div className="srs-same">
        {[
          [from, full, more],
          [known, person.full === '' ? person.short : person.full, person.active ? [listed(t, places), listed(t, jobs)].filter((one) => one !== '').join(' · ') : t('setup.left.word', 'Has left')],
        ].map(([where, name, what]) => (
          <div key={where}>
            <p className="srh-mut">{where}</p>
            <b style={{ fontSize: 15 }}><bdi>{name}</bdi></b>
            <p>{what}</p>
          </div>
        ))}
      </div>
      <p>{t('setup.same.what', 'Yes joins the two. Shifts and hours stay as they are.')}</p>
      <div className="srh-row">
        <Btn main icon="check" disabled={busy} onClick={onYes}>
          {t('setup.same.yes', 'Yes, the same')}
        </Btn>
        <Btn disabled={busy} onClick={onNo}>
          {t('setup.same.no', 'No, two people')}
        </Btn>
      </div>
    </section>
  );
}
