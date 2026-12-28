/** The one name staff read on their phone when they have a question. */
import { useId, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { here, type Crew, type CrewPlace } from '../crew.ts';
import type { CrewRead } from '../use-crew.ts';
import { setContact } from './place.ts';

export function Contact({ t, read, crew, place, named, onTrouble }: { t: AddOnTranslate; read: CrewRead; crew: Crew; place: CrewPlace; named: boolean; onTrouble: (words: string | null) => void }): ReactNode {
  const [field, hint] = [useId(), useId()];
  const people = crew.people.filter((one) => one.active && here(one).some((at) => at.placeId === place.id));
  const chosen = people.find((one) => one.id === place.contactId)?.id ?? '';
  // The save waits its turn, and by then the field shows what is kept again: what was chosen is taken now.
  const choose = (id: string): void => void read.run(() => setContact(read.ports, place.id, id === '' ? null : id)).then(onTrouble);
  return (
    <div className="srs-field" style={{ width: 280 }}>
      <label htmlFor={field}>{named ? t('setup.contact.at', 'Whom staff ask, {place}', { place: place.name }) : t('setup.contact', 'Whom staff ask')}</label>
      <select id={field} aria-describedby={hint} className="srw-in" value={chosen} disabled={read.busy || people.length === 0} onChange={(event) => choose(event.target.value)}>
        <option value="">{t('setup.contact.none', '“Your lead”, without a name')}</option>
        {people.map((one) => (
          <option key={one.id} value={one.id}>
            {one.short}
          </option>
        ))}
      </select>
      <small id={hint}>{t('setup.contact.hint', 'Staff read this name on their phone when they have a question.')}</small>
    </div>
  );
}
