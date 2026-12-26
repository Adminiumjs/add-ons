/** A new driver: by mail, or somebody who signs in here already. */
import { joined } from '../../shared/marks.ts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { Btn, Icon, Note, Over, Pick, Refused, Text } from '../../vans/common/parts.tsx';
import type { Driver } from '../../vans/common/rows.ts';
import { invite, letDriveToo, loadPeople, nameDriver, type Invited, type People } from '../common/acts.ts';
import type { StepProps } from './props.ts';

const isMail = (text: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());

/** The way in, to be handed over by whoever invited: shown once, never kept. */
export function WayIn({ t, link, name }: { t: StepProps['t']; link: string; name: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  const whole = `${window.location.origin}${link}`;
  return (
    <div className="dvv-col">
      <Note tone="warn" icon="mail-x" title={t('setup.link', 'No mail went out.')}>
        {t('setup.link.body', 'Give {name} this address yourself. Whoever opens it first sets the password, so hand it to nobody else.', { name })}
      </Note>
      <div className="dvv-row">
        <input className="dvv-in dvv-n" readOnly value={whole} aria-label={t('setup.link.label', 'Address to sign in for the first time')} onFocus={(event) => event.target.select()} />
        <Btn
          icon={copied ? 'check' : 'copy'}
          onClick={() =>
            void navigator.clipboard?.writeText(whole).then(
              () => setCopied(true),
              () => undefined,
            )
          }
        >
          {copied ? t('setup.link.copied', 'Copied') : t('setup.link.copy', 'Copy')}
        </Btn>
      </div>
    </div>
  );
}

export function InviteBox({ t, ports, data, busy, trouble, run, sayIt, waiting, onClose }: StepProps & { waiting?: Driver; onClose: () => void }): ReactNode {
  const [people, setPeople] = useState<People | null | undefined>(data.mayInvite ? undefined : null);
  const [way, setWay] = useState<'mail' | 'here'>('mail');
  const [typed, setTyped] = useState({ name: waiting?.name ?? '', email: '', phone: waiting?.phone ?? '' });
  const [who, setWho] = useState('');
  const [missing, setMissing] = useState(false);
  const [done, setDone] = useState<Invited | null>(null);
  useEffect(() => {
    if (!data.mayInvite) return;
    let here = true;
    loadPeople(ports).then((all) => here && setPeople(all), () => here && setPeople(null));
    return () => {
      here = false;
    };
  }, [ports, data.mayInvite]);
  const set = (key: keyof typeof typed) => (value: string) => setTyped((now) => ({ ...now, [key]: value }));
  const on = new Set(data.drivers.filter((one) => one.active && one.userId !== null).map((one) => one.userId));
  const could = (people?.people ?? []).filter((one) => !on.has(one.id) && one.id !== data.me.id && one.status !== 'suspended');
  const taken = way === 'mail' ? people?.people.find((one) => one.email.toLowerCase() === typed.email.trim().toLowerCase()) : undefined;
  const title = t('setup.invite', 'Invite a driver');
  const close = t('shared.setup.close', 'Close');

  if (done !== null)
    return (
      <Over title={title} closeLabel={close} onClose={onClose}>
        <div className="body">
          {done.link === null ? (
            <Note tone="pos" icon="mail-check" title={t('setup.sent', 'The invitation is on its way to {name}.', { name: done.driver.name })}>
              {t('setup.sent.body', 'They set a password and find their round under “My round”. You can give them one now already.')}
            </Note>
          ) : (
            <WayIn t={t} link={done.link} name={done.driver.name} />
          )}
        </div>
        <footer>
          <Btn look="p" onClick={onClose}>
            {t('setup.sent.done', 'Good')}
          </Btn>
        </footer>
      </Over>
    );

  if (people === null)
    return (
      <Over title={title} closeLabel={close} onClose={onClose}>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.name.trim() === '') return setMissing(true);
            void run(() => nameDriver(ports, typed.name, typed.phone)).then((ok) => {
              if (!ok) return;
              sayIt(t('setup.named', '{name} is on the list. The owner still has to invite them.', { name: typed.name.trim() }));
              onClose();
            });
          }}
        >
          <div className="body">
            <Note icon="lock" title={t('setup.askOwner', 'Only the owner can invite people.')}>
              {t('setup.askOwner.body', 'Write the name down here. The owner then presses “Invite” beside it on this page.')}
            </Note>
            {waiting !== undefined ? null : (
              <div className="dvv-two">
                <Text label={t('setup.driver.name', 'Name')} value={typed.name} onText={set('name')} maxLength={120} autoFocus />
                <Text label={t('setup.driver.phone', 'Phone')} value={typed.phone} onText={set('phone')} maxLength={40} inputMode="tel" dir="ltr" />
              </div>
            )}
            {trouble === null ? null : <Refused title={trouble} />}
          </div>
          <footer>
            <Btn onClick={onClose}>{t('shared.setup.leave', 'Go back')}</Btn>
            {waiting !== undefined ? null : (
              <Btn look="p" type="submit" icon="check" disabled={busy || typed.name.trim() === ''}>
                {t('shared.setup.save', 'Save')}
              </Btn>
            )}
          </footer>
        </form>
      </Over>
    );

  const send = (event: FormEvent): void => {
    event.preventDefault();
    if (people === undefined) return;
    const chosen = way === 'here' ? could.find((one) => one.id === who) : taken;
    if (way === 'here' ? chosen === undefined : typed.name.trim() === '' || !isMail(typed.email)) return setMissing(true);
    let out: Invited | null = null;
    void run(async () => {
      if (chosen !== undefined) await letDriveToo(ports, people.roleId, chosen, typed.phone, waiting);
      else out = await invite(ports, people.roleId, typed, waiting);
    }).then((ok) => {
      if (!ok) return;
      if (out !== null) return setDone(out);
      sayIt(t('setup.driver.added', '{name} can drive from now on.', { name: chosen?.name ?? '' }));
      onClose();
    });
  };
  return (
    <Over title={title} closeLabel={close} onClose={onClose}>
      <form onSubmit={send} noValidate>
        <div className="body">
          {could.length === 0 ? null : (
            <fieldset className="dvv-either" aria-label={t('setup.way', 'Who is it?')}>
              <label className={way === 'mail' ? 'on' : ''}>
                <input type="radio" name="way" checked={way === 'mail'} onChange={() => setWay('mail')} />
                <Icon name="mail" size={16} />
                {t('setup.way.mail', 'Somebody new')}
              </label>
              <label className={way === 'here' ? 'on' : ''}>
                <input type="radio" name="way" checked={way === 'here'} onChange={() => setWay('here')} />
                <Icon name="users" size={16} />
                {t('setup.way.here', 'Signs in here already')}
              </label>
            </fieldset>
          )}
          {way === 'mail' ? (
            <div className="dvv-two">
              <Text label={t('setup.driver.name', 'Name')} value={typed.name} onText={set('name')} maxLength={120} autoFocus />
              <Text label={t('setup.driver.email', 'Mail address')} type="email" value={typed.email} onText={set('email')} maxLength={254} inputMode="email" dir="ltr" />
              <Text wide label={t('setup.driver.phoneIf', 'Phone, if you like')} hint={t('setup.driver.phoneWhy', 'Only the office sees it, to reach them on the way.')} value={typed.phone} onText={set('phone')} maxLength={40} inputMode="tel" dir="ltr" />
            </div>
          ) : (
            <div className="dvv-two">
              <label className="dvv-field">
                <span>{t('setup.way.who', 'Who?')}</span>
                <Pick label={t('setup.way.who', 'Who?')} value={who} options={[{ value: '', label: t('setup.way.choose', 'Choose') }, ...could.map((one) => ({ value: one.id, label: joined(t, one.name, one.email === one.name ? '' : one.email) }))]} onPick={setWho} />
              </label>
              <Text label={t('setup.driver.phoneIf', 'Phone, if you like')} value={typed.phone} onText={set('phone')} maxLength={40} inputMode="tel" dir="ltr" />
            </div>
          )}
          <p className="dvv-mut">{way === 'mail' ? t('setup.invite.sees', 'A driver sees their own round and nothing else: names, addresses and phones of its stops, until it is closed.') : t('setup.invite.keeps', 'They keep what they may do here today, and also see the round that is theirs.')}</p>
          {taken === undefined ? null : (
            <Note icon="user-check" title={t('setup.taken', '{name} signs in here already.', { name: taken.name })}>
              {t('setup.taken.body', 'They get the driver’s role as well. No new invitation goes out.')}
            </Note>
          )}
          {missing && (way === 'here' ? who === '' : typed.name.trim() === '' || !isMail(typed.email)) ? (
            <p role="alert" className="dvv-in-danger">
              {way === 'here' ? t('setup.way.missing', 'Choose somebody from the list.') : t('setup.invite.missing', 'A name and a whole mail address are needed.')}
            </p>
          ) : null}
          {trouble === null ? null : <Refused title={trouble} />}
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.setup.leave', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon={way === 'mail' && taken === undefined ? 'mail' : 'check'} disabled={busy || people === undefined}>
            {way === 'mail' && taken === undefined ? t('setup.invite.send', 'Send the invitation') : t('setup.invite.add', 'Let them drive')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
