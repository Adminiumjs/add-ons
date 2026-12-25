/** What drives, who drives, and whose phone they carry. */
import { useState, type ReactNode } from 'react';

import { NEW_VAN, saveVan } from '../../vans/common/acts.ts';
import { Btn, Cards, Chip, Icon, Note, Num, Over, To } from '../../vans/common/parts.tsx';
import type { Driver } from '../../vans/common/rows.ts';
import { VanBox } from '../../vans/common/VanBox.tsx';
import { vanPath } from '../../vans/common/where.ts';
import { iDrive } from '../common/acts.ts';
import { offOn } from '../../../shared/days.ts';
import { DriverBox } from './DriverBox.tsx';
import { InviteBox } from './InviteBox.tsx';
import type { BodyProps } from './props.ts';

export function VansAndDrivers(props: BodyProps): ReactNode {
  const { t, say, now, ports, data, busy, trouble, clear, run, save, go, foot, sayIt } = props;
  const [open, setOpen] = useState<{ what: 'van' | 'phones' } | { what: 'invite' | 'driver'; driver?: Driver } | null>(null);
  const { drivers, settings } = data;
  const vans = data.vans.filter((one) => one.active);
  const driving = drivers.filter((one) => one.active);
  const left = drivers.filter((one) => !one.active);
  const able = driving.some((one) => one.userId !== null);
  const mine = data.me.id !== '' && !drivers.some((one) => one.userId === data.me.id && one.active);
  const show = (what: NonNullable<typeof open>): void => {
    clear();
    setOpen(what);
  };
  const inviteButton = (first: boolean): ReactNode => (
    <Btn look={first ? 'p' : ''} icon="mail" onClick={() => show({ what: 'invite' })}>
      {t('setup.invite', 'Invite a driver')}
    </Btn>
  );
  const myself = mine ? (
    <Btn icon="user-round-check" disabled={busy} onClick={() => void run(() => iDrive(ports, data.me)).then((ok) => ok && sayIt(t('setup.me.saved', 'You are on the list of drivers.')))}>
      {t('setup.me', 'I drive myself')}
    </Btn>
  ) : null;
  const stateOf = (one: Driver): ReactNode => {
    if (one.userId === null) return <Chip tone="warn">{t('setup.driver.noAccount', 'no account yet')}</Chip>;
    const off = offOn(one, now);
    if (off === 'away') return <Chip tone="warn">{one.awayTo === null ? t('setup.driver.away', 'away') : t('setup.driver.awayTo', 'away until {day}', { day: say.day(one.awayTo) })}</Chip>;
    return <span className="dvv-mut">{one.userId === data.me.id ? t('setup.driver.you', 'that is you') : t('setup.driver.account', 'has an account')}</span>;
  };
  const row = (one: Driver): ReactNode => (
    <li key={one.id} className={one.active ? '' : 'off'}>
      <Icon name="user-round" />
      <span className="dvv-grow dvv-any">
        <b>
          <bdi>{one.name}</bdi>
        </b>
      </span>
      {one.active ? stateOf(one) : <span>{t('setup.driver.notNow', 'does not drive now')}</span>}
      <Btn look="g" onClick={() => show({ what: 'driver', driver: one })}>
        {t('setup.change', 'Change')}
        <span className="dvv-hide">
          {' '}
          <bdi>{one.name}</bdi>
        </span>
      </Btn>
    </li>
  );

  return (
    <>
      <div className="dvv-part">
        <h3>{t('setup.vans', 'Vans')}</h3>
        {vans.length === 0 ? (
          <Note tone="warn" icon="truck" title={t('setup.vans.none', 'No van yet.')} action={<Btn look="p" icon="plus" onClick={() => show({ what: 'van' })}>{t('setup.vans.new', 'New van')}</Btn>}>
            {t('setup.vans.none.body', 'A round needs a van. Its name is enough.')}
          </Note>
        ) : (
          <>
            <ul className="dvv-list">
              {vans.map((van) => (
                <li key={van.id}>
                  <Icon name="truck" />
                  <span className="dvv-grow dvv-any">
                    <To to={vanPath(van.id)} go={go}>
                      <bdi>{van.name}</bdi>
                    </To>
                  </span>
                  {van.barred ? (
                    <Chip tone="danger" icon="circle-x">
                      {t('setup.vans.mustNot', 'Must not drive')}
                    </Chip>
                  ) : null}
                  {van.plate === '' ? null : (
                    <span className="dvv-mut">
                      <Num>{van.plate}</Num>
                    </span>
                  )}
                </li>
              ))}
            </ul>
            <div>
              <Btn icon="plus" onClick={() => show({ what: 'van' })}>
                {t('setup.vans.new', 'New van')}
              </Btn>
            </div>
          </>
        )}
      </div>
      <div className="dvv-part">
        <h3>{t('setup.drivers', 'Drivers')}</h3>
        {able ? null : (
          <Note
            tone="warn"
            icon="user-plus"
            title={t('setup.drivers.none', 'No driver has an account yet.')}
            action={
              <span className="dvv-row dvv-wrap">
                {inviteButton(true)}
                {myself}
              </span>
            }
          >
            {t('setup.drivers.none.body', 'An invitation goes to their mail. Until then a round can be put together, but not let out.')}
          </Note>
        )}
        {drivers.length === 0 ? null : (
          <ul className="dvv-list">
            {driving.map(row)}
            {left.map(row)}
          </ul>
        )}
        {able ? (
          <div className="dvv-row dvv-wrap">
            {inviteButton(false)}
            {myself}
          </div>
        ) : null}
      </div>
      <div className="dvv-part">
        <h3>{t('setup.phones', 'Do your drivers use their own phones?')}</h3>
        <Cards
          label={t('setup.phones', 'Do your drivers use their own phones?')}
          name="phones"
          value={settings.ownPhones === null ? '' : settings.ownPhones ? 'yes' : 'no'}
          options={[
            { value: 'yes', title: t('setup.yes', 'Yes') },
            { value: 'no', title: t('setup.no', 'No') },
          ]}
          disabled={busy}
          onPick={(value) => void save({ own_phone_note: value === 'yes' })}
        />
        {settings.ownPhones === true ? (
          <Note tone="warn" icon="file-text" title={t('setup.phones.need', 'You need an agreement for that.')}>
            {t('setup.phones.says', 'It says what is on the phone, who pays, and what happens when it is lost.')}{' '}
            <button type="button" className="dvv-link" onClick={() => show({ what: 'phones' })}>
              {t('setup.more', 'Read more')}
            </button>
          </Note>
        ) : null}
      </div>
      {foot()}
      {open?.what === 'van' ? (
        <VanBox
          t={t}
          van={null}
          depots={data.depots}
          busy={busy}
          trouble={trouble}
          onClose={() => setOpen(null)}
          onSave={(typed) =>
            void run(() => saveVan(ports, null, { ...NEW_VAN, ...typed })).then((ok) => {
              if (!ok) return;
              setOpen(null);
              sayIt(t('setup.vans.saved', '{van} is on the list.', { van: typed.name.trim() }));
            })
          }
        />
      ) : null}
      {open?.what === 'invite' ? <InviteBox {...props} {...(open.driver === undefined ? {} : { waiting: open.driver })} onClose={() => setOpen(null)} /> : null}
      {open?.what === 'driver' && open.driver !== undefined ? <DriverBox {...props} driver={drivers.find((one) => one.id === open.driver?.id) ?? open.driver} onClose={() => setOpen(null)} onInvite={(driver) => show({ what: 'invite', driver })} /> : null}
      {open?.what === 'phones' ? (
        <Over title={t('setup.agree', 'An agreement about their own phones')} closeLabel={t('shared.setup.close', 'Close')} onClose={() => setOpen(null)}>
          <div className="body">
            <p>{t('setup.agree.lead', 'Write down, with each driver and before the first round:')}</p>
            <ul className="dvv-col" style={{ listStyle: 'disc', paddingInlineStart: 20, gap: 8 }}>
              <li>{t('setup.agree.what', 'What is on the phone: names, addresses and phone numbers of the stops of the day. They go when the round is closed.')}</li>
              <li>{t('setup.agree.photos', 'Photos of parcels are taken from inside Adminium. Where the phone keeps a copy in its own gallery, the driver deletes it the same day.')}</li>
              <li>{t('setup.agree.lock', 'The phone locks itself with a code, and nobody else in the family uses it for this.')}</li>
              <li>{t('setup.agree.pays', 'Who pays for data and calls, and what happens when it breaks on a round.')}</li>
              <li>{t('setup.agree.lost', 'A lost phone is reported at once. You then sign it out under Settings, People.')}</li>
              <li>{t('setup.agree.choice', 'Nobody has to use their own phone. Whoever does not want to gets one from you.')}</li>
            </ul>
            <p className="dvv-mut">{t('setup.agree.law', 'What else belongs in it differs from country to country. Your chamber or trade association often has a sample.')}</p>
          </div>
          <footer>
            <Btn look="p" onClick={() => setOpen(null)}>
              {t('setup.agree.done', 'Understood')}
            </Btn>
          </footer>
        </Over>
      ) : null}
    </>
  );
}
