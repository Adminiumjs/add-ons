/** Me: who my lead is, my PIN for the tablet at the door, and what is kept about me and who reads it. */
import { useEffect, useState, type ReactNode } from 'react';

import { api, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { listed, stop } from '../shared/marks.ts';
import { ME, under } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { useWhere } from '../shared/where.ts';
import { clockAt, hm } from '../week/when.ts';
import { pressesIn } from './clock.ts';
import { firstName, Icon, initials, Notice, Press, Screen } from './frame.tsx';
import { membershipIds, phoneZone, zoneIn } from './mine.ts';
import { Mails } from './Mails.tsx';
import { hasPins, SetPin } from './Pin.tsx';
import { ask } from './questions.ts';
import { useRows } from './rows.ts';
import { kindWord } from './Today.tsx';
import { useMe } from './use-me.ts';

export function AboutMe({ t }: { t: AddOnTranslate }): ReactNode {
  const [, inner = ''] = useWhere();
  const read = useMe(t);
  const { me, say, placeName, phone } = read;
  const go = useNavigate();
  const details = useRows('details', me === null || me.mine.length === 0 ? null : ask.details(membershipIds(me)));
  const trained = useRows('trained', me === null || me.mine.length === 0 ? null : ask.trained(membershipIds(me)));
  const jobs = useRows('jobs', trained.rows.length === 0 ? null : ask.jobs());
  const people = useRows('people', me === null || me.mine.length === 0 ? null : ask.people());
  const settings = useRows('settings', me === null || me.mine.length === 0 ? null : ask.settings());
  const mails = useRows('mails', me === null || me.mine.length === 0 ? null : ask.mails(me.mine[0]!.personId));
  const [pin, setPin] = useState<{ set: boolean; digits: number } | null>(null);
  const [said, tell] = useSaid();
  const works = me !== null && me.mine.length > 0;
  useEffect(() => {
    if (!works) return;
    let on = true;
    // An Adminium without tablets that ask for a PIN answers that there is no such thing, and nothing is offered.
    void hasPins(api).then((found) => (on ? setPin(found) : undefined));
    return () => {
      on = false;
    };
  }, [works]);

  if (inner === 'pin' && pin !== null) return <SetPin t={t} read={read} digits={pin.digits} back={under(ME, 'about')} onSet={() => setPin({ ...pin, set: true })} />;

  const agreed = details.rows.reduce<number | null>((sum, row) => (row['hours_week'] == null || row['hours_week'] === '' ? sum : (sum ?? 0) + Math.round(Number(row['hours_week']) * 60)), null);
  const jobNames = [...new Set(trained.rows.flatMap((row) => jobs.rows.filter((job) => String(job['id']) === String(row['job_id'])).map((job) => String(job['name']))))];
  const places = me === null ? [] : [...new Set(me.mine.map((one) => placeName(one.placeId)))].filter((one) => one !== '');
  /** Whom to ask at each of their places: nobody named, or it is they themselves, and nothing is said. */
  const contacts = (me?.mine ?? []).flatMap((one) => {
    const found = people.rows.find((row) => row['active'] === true && String(row['id']) === String(read.contactOf(one.placeId)) && String(row['id']) !== one.personId);
    return found === undefined ? [] : [{ place: placeName(one.placeId), name: firstName(String(found['short_name'])) }];
  });
  const years = Number(settings.rows[0]?.['keep_years'] ?? 0);
  const zone = me === null ? phoneZone() : zoneIn(me);
  const unsent = pressesIn(phone.lines).filter((one) => one.state === 'waiting');
  const other = phone.lines.filter((line) => line.kind !== 'tap' && line.state !== 'sent' && line.state !== 'refused').length;

  const line = (icon: string, title: string, body: string): ReactNode => (
    <li key={title} className="srm-row top" style={{ gap: 12, padding: '11px 14px' }}>
      <span className="srm-mut" style={{ marginTop: 3, display: 'inline-flex' }}><Icon name={icon} size={21} /></span>
      <span className="srm-grow">
        <b>{title}</b>
        <span style={{ display: 'block' }}>{body}</span>
      </span>
    </li>
  );

  return (
    <Screen t={t} title={t('me.about.title', 'Me')} read={read} said={said}>
      {me === null ? null : (
        <div className="srm-row" style={{ gap: 14 }}>
          <span className="srm-face" aria-hidden="true" style={{ width: 56, height: 56, fontSize: '1.1875rem' }}>{initials(me.name)}</span>
          <div className="srm-grow">
            <div className="srm-next"><bdi>{me.name}</bdi></div>
            <p>{[say.list(places), say.list(jobNames)].filter((one) => one !== '').join(' · ')}</p>
            {contacts.map((one) => (
              <p key={one.place}>{places.length > 1 ? t('me.about.leadAt', 'Your lead at {place}: {name}', one) : t('me.about.lead', 'Your lead: {name}', { name: one.name })}</p>
            ))}
          </div>
        </div>
      )}
      {unsent.length + other === 0 ? null : (
        <section className="srm-card" style={{ borderColor: 'var(--warn)' }}>
          <div className="srm-tight">
            <Notice tone="warn" icon="cloud-upload" title={unsent.length > 0 ? t('me.unsent', '{count, plural, one {One tap is not sent yet.} other {# taps are not sent yet.}}', { count: unsent.length }) : t('me.about.unsent', 'Something you wrote is not sent yet.')}>
              {unsent.length === 0 ? null : `${listed(t, unsent.map((one) => `${kindWord(t, one.kind)} ${clockAt(zone, one.at)}`))}${stop(t)} `}
              {t('me.about.stay', 'Stay signed in on this phone until it is sent: signing out throws it away.')}
            </Notice>
            <Press icon="send" onClick={() => void phone.queue.send().then(() => (phone.queue.busy() ? tell(t('me.about.still', 'Still no connection.')) : tell(t('me.wrong.sent', 'Sent.'))))}>{t('me.sendNow', 'Send it now')}</Press>
            {said === '' ? null : <p className="srm-b">{said}</p>}
          </div>
        </section>
      )}
      {pin === null ? null : <Press icon="key-round" onClick={() => void go({ to: under(ME, 'about', 'pin') })}>{pin.set ? t('me.pin.other', 'Set another PIN') : t('me.pin.title', 'Set my PIN')}</Press>}
      {mails.rows[0] === undefined || mails.asOf !== null ? null : <Mails t={t} row={mails.rows[0]} onKept={mails.refetch} />}
      <section className="srm-card list">
        <h2 style={{ padding: 14 }}>{t('me.kept', 'What is kept about you')}</h2>
        <ul className="srm-lines" style={{ borderTop: '1px solid var(--border-strong)' }}>
          {line('user-round', t('me.kept.name', 'Your name, places and jobs'), agreed === null ? t('me.kept.nameOnly', 'and, where somebody wrote them down, the hours you agreed') : t('me.kept.hours', 'and the hours you agreed: {hours} a week', { hours: hm(agreed) }))}
          {line('calendar-days', t('me.kept.shifts', 'Your shifts'), t('me.kept.cannot', 'and the days you are away or can’t work. Never a reason.'))}
          {line('clock', t('me.kept.clock', 'When you clocked in and out'), t('me.kept.changes', 'and every change, with who and why. No place, no picture.'))}
          {line('phone', t('me.kept.contact', 'Where somebody wrote it down'), t('me.kept.contactBody', 'your phone number, e-mail address, staff and payroll numbers, the day you turn 18, and a note'))}
          {years > 0 ? line('history', t('me.kept.years', '{count, plural, one {At least # year} other {At least # years}}', { count: years }), t('me.kept.yearsBody', 'is how long your employer keeps your hours, as a record.')) : null}
        </ul>
      </section>
      <section className="srm-card list">
        <h2 style={{ padding: 14 }}>{t('me.reads', 'Who can read it')}</h2>
        <ul className="srm-lines" style={{ borderTop: '1px solid var(--border-strong)' }}>
          {line('users', t('me.reads.lead', 'Your lead and who plans the weeks'), t('me.reads.all', 'all of the above'))}
          {line('euro', t('me.reads.pay', 'Who does the pay'), t('me.reads.payBody', 'your full name, your payroll number, and your hours once they are approved'))}
          {line('settings', t('me.reads.admin', 'Who looks after Adminium here'), t('me.reads.all', 'all of the above'))}
          {line('eye', t('me.reads.others', 'Your colleagues'), t('me.reads.othersBody', 'your name, job, start and end of a shift'))}
        </ul>
      </section>
    </Screen>
  );
}
