/** What a driver brings back from a door, and what is kept of it. */
import { useState, type ReactNode } from 'react';

import { Btn, Cards, Icon, Note, Toggle } from '../../vans/common/parts.tsx';
import { reasonName } from '../../vans/common/rows.ts';
import { addReason, saveReason } from '../common/acts.ts';
import type { BodyProps } from './props.ts';

export function Proof({ t, say, ports, data, busy, run, save, foot, sayIt }: BodyProps): ReactNode {
  const { settings, reasons } = data;
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const saved = (ok: boolean): void => void (ok && sayIt(t('setup.saved', 'Saved')));
  const usual = t('setup.usual', 'usual');
  const used = reasons.filter((one) => one.active);
  return (
    <>
      <div className="dvv-part">
        <h3>{t('setup.door', 'At the door')}</h3>
        <Cards
          label={t('setup.door', 'At the door')}
          name="door"
          value={settings.door}
          options={[
            { value: 'name', title: t('setup.door.name', 'The receiver’s name'), more: usual },
            { value: 'signature', title: t('setup.door.signature', 'A signature') },
            ...(settings.door === 'none' ? [{ value: 'none', title: t('setup.door.none', 'Nothing') }] : []),
          ]}
          disabled={busy}
          onPick={(value) => void save({ proof_door: value })}
        />
        <p>{settings.door === 'signature' ? t('setup.door.signature.why', 'The customer signs on the driver’s phone. It takes longer and is kept as a picture.') : t('setup.door.name.why', 'The driver types who took it: the customer, or a neighbour by name.')}</p>
      </div>
      <div className="dvv-part">
        <h3>{t('setup.left', 'Left somewhere')}</h3>
        <Cards
          label={t('setup.left', 'Left somewhere')}
          name="left"
          value={settings.left}
          options={[
            { value: 'photo', title: t('setup.left.photo', 'A photo of the parcel'), more: usual },
            { value: 'note', title: t('setup.left.note', 'A note instead') },
          ]}
          disabled={busy}
          onPick={(value) => void save({ proof_left: value })}
        />
        <p>{t('setup.left.why', 'The customer reads where it lies. The photo is for you, should somebody say it never came.')}</p>
      </div>
      <Note icon="trash-2" title={t('setup.kept', 'Photos and signatures are removed after 90 days, stops after 400.')}>
        {t('setup.kept.body', 'This is fixed, so nobody has to remember it.')}{' '}
        <button type="button" className="dvv-link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('setup.kept.more', 'What is kept, and until when')}
        </button>
      </Note>
      {open ? (
        <ul className="dvv-list">
          {[
            [t('setup.kept.phone', 'Names, addresses and phones on a driver’s phone'), t('setup.kept.phone.till', 'until the round is closed')],
            [t('setup.kept.proof', 'Photos, signatures and the mails to customers'), t('setup.kept.proof.till', '90 days')],
            [t('setup.kept.stops', 'A stop, with name, address, and who took it'), t('setup.kept.stops.till', '400 days after its round')],
            [t('setup.kept.never', 'A stop that was never delivered'), t('setup.kept.never.till', 'called off after 60 days, then as above')],
            [t('setup.kept.driver', 'Who drove, and when each stop was handed over'), t('setup.kept.driver.till', 'with the stop, 400 days')],
            [t('setup.kept.places', 'Where a driver was'), t('setup.kept.places.till', 'is never kept')],
            [t('setup.kept.faults', 'A fault of a van: what it was, its photo, who reported it'), t('setup.kept.faults.till', '400 days after it was repaired')],
            [t('setup.kept.drivers', 'A driver’s phone number'), t('setup.kept.drivers.till', 'until you remove it, as when they leave')],
            [t('setup.kept.addresses', 'The address book: pin and note, no name'), t('setup.kept.addresses.till', '2 years after it was last used')],
          ].map(([what, till]) => (
            <li key={what} className="dvv-wrap">
              <span className="dvv-grow" style={{ minWidth: 180 }}>
                {what}
              </span>
              <span className="dvv-mut">{till}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="dvv-part">
        <Toggle label={t('setup.amount', 'Show drivers what is still open')} more={t('setup.amount.why', 'The amount to collect at the door, where an order has one. Off: the phone does not show it.')} checked={settings.amount} disabled={busy} onSwitch={(on) => void save({ amount_shown: on })} />
      </div>
      <details className="dvv-part">
        <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 15, minHeight: 32 }}>
          {t('setup.reasons', 'Why something could not be delivered ({n})', { n: say.number(used.length) })}
        </summary>
        <p className="dvv-mut" style={{ marginBlock: '4px 10px' }}>
          {t('setup.reasons.why', 'The driver taps one of these at the door, and you read it under “Not finished”.')}
        </p>
        <ul className="dvv-list">
          {reasons.map((one) => (
            <li key={one.id} className={`dvv-wrap${one.active ? '' : ' off'}`}>
              <span className="dvv-grow dvv-any" style={{ minWidth: 160 }}>
                <b>{reasonName(one, say.locale)}</b>
              </span>
              <Mark label={t('setup.reasons.again', 'bring again')} on={one.again} disabled={busy || !one.active} onMark={(again) => void run(() => saveReason(ports, one.id, { again })).then(saved)} />
              <Mark label={t('setup.reasons.photo', 'with a photo')} on={one.photo} disabled={busy || !one.active} onMark={(needs_photo) => void run(() => saveReason(ports, one.id, { needs_photo })).then(saved)} />
              <input type="checkbox" role="switch" className="dvv-switch" aria-label={t('setup.reasons.use', 'In use: {name}', { name: reasonName(one, say.locale) })} checked={one.active} disabled={busy || (one.active && used.length === 1)} onChange={(event) => void run(() => saveReason(ports, one.id, { active: event.target.checked })).then(saved)} />
            </li>
          ))}
        </ul>
        <form
          className="dvv-row"
          style={{ marginTop: 10 }}
          onSubmit={(event) => {
            event.preventDefault();
            if (name.trim() === '') return;
            void run(() => addReason(ports, name, reasons)).then((ok) => {
              saved(ok);
              if (ok) setName('');
            });
          }}
        >
          <input className="dvv-in" value={name} maxLength={120} aria-label={t('setup.reasons.own', 'A reason of your own')} placeholder={t('setup.reasons.own', 'A reason of your own')} onChange={(event) => setName(event.target.value)} />
          <Btn type="submit" icon="plus" disabled={busy || name.trim() === ''}>
            {t('setup.reasons.add', 'Add')}
          </Btn>
        </form>
      </details>
      {foot()}
    </>
  );
}

const Mark = ({ label, on, disabled, onMark }: { label: string; on: boolean; disabled: boolean; onMark: (on: boolean) => void }): ReactNode => (
  <button type="button" className={`dvv-btn${on ? ' on' : ''}`} style={{ minHeight: 30, padding: '0 10px', fontSize: 12.5 }} aria-pressed={on} disabled={disabled} onClick={() => onMark(!on)}>
    {on ? <Icon name="check" size={13} /> : null}
    {label}
  </button>
);
