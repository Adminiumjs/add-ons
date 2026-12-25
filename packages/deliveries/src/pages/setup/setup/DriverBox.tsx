/** One driver: how to reach them, when they are not there, and what has to be settled when they leave. */
import { comma, dotted } from '../../shared/marks.ts';
import { roundName } from '../../shared/names.ts';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { Btn, Check, Note, Over, Refused, Text, To } from '../../vans/common/parts.tsx';
import type { Driver, Round } from '../../vans/common/rows.ts';
import { roundPath } from '../../vans/common/where.ts';
import { inviteAgain, letGo, loadPeople, roundsWithDriver, saveDriver, typedDriver, type People } from '../common/acts.ts';
import { isSpan, offOn } from '../../../shared/days.ts';
import { Week } from './Week.tsx';
import { WayIn } from './InviteBox.tsx';
import type { StepProps } from './props.ts';

export function DriverBox({ t, say, ports, data, busy, trouble, run, sayIt, go, driver, onClose, onInvite }: StepProps & { driver: Driver; onClose: () => void; onInvite: (driver: Driver) => void }): ReactNode {
  const [typed, setTyped] = useState(typedDriver(driver));
  const [rounds, setRounds] = useState<Round[]>([]);
  const [people, setPeople] = useState<People | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [clears, setClears] = useState(true);
  const [way, setWay] = useState<{ sent: boolean; link: string | null } | null>(null);
  const [odd, setOdd] = useState(false);
  const { userId } = driver;
  useEffect(() => {
    let here = true;
    if (userId !== null) roundsWithDriver(ports, userId).then((all) => here && setRounds(all), () => undefined);
    if (data.mayInvite) loadPeople(ports).then((all) => here && setPeople(all), () => undefined);
    return () => {
      here = false;
    };
  }, [ports, userId, data.mayInvite]);
  const set = <K extends keyof typeof typed>(key: K, value: (typeof typed)[K]): void => setTyped((now) => ({ ...now, [key]: value }));
  const keeps = data.law !== null;
  const spanOdd = typed.awayFrom === '' ? typed.awayTo !== '' : !isSpan(typed.awayFrom, typed.awayTo);
  const after = { active: typed.active && !leaving, days: typed.days, awayFrom: typed.awayFrom === '' ? null : typed.awayFrom, awayTo: typed.awayTo === '' ? null : typed.awayTo };
  // What stands on a day they are not there: said before it is saved.
  const lost = rounds.filter((one) => offOn(after, one.day) !== null);
  const account = people?.people.find((one) => one.id === userId);
  const waits = account?.status === 'invited';
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (typed.name.trim() === '' || spanOdd) return setOdd(true);
    void run(() => (leaving ? letGo(ports, driver, people?.roleId ?? null, clears) : saveDriver(ports, driver.id, typed, keeps))).then((ok) => {
      if (!ok) return;
      sayIt(leaving ? t('setup.driver.left', '{name} no longer drives here.', { name: driver.name }) : t('setup.saved', 'Saved'));
      onClose();
    });
  };
  return (
    <Over title={driver.name} closeLabel={t('shared.setup.close', 'Close')} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <div className="body">
          {userId === null ? (
            <Note tone="warn" icon="user-plus" title={t('setup.driver.noAccount.title', 'No account yet.')} action={data.mayInvite ? <Btn look="p" icon="mail" onClick={() => onInvite(driver)}>{t('setup.driver.invite', 'Invite')}</Btn> : undefined}>
              {data.mayInvite ? t('setup.driver.noAccount.body', 'No round can be let out with them until then.') : t('setup.driver.noAccount.owner', 'The owner has to invite them. No round can be let out with them until then.')}
            </Note>
          ) : waits ? (
            way?.link != null ? (
              <WayIn t={t} link={way.link} name={driver.name} />
            ) : (
              <Note icon="mail" title={way === null ? t('setup.driver.waits', 'Has not signed in yet.') : t('setup.driver.again.sent', 'A new invitation is on its way.')} action={way === null ? <Btn disabled={busy} onClick={() => void run(async () => setWay(await inviteAgain(ports, userId)))}>{t('setup.driver.again', 'Invite again')}</Btn> : undefined}>
                {t('setup.driver.waits.body', 'Until then nobody sees the round on a phone.')}
              </Note>
            )
          ) : null}
          <div className="dvv-two">
            <Text label={t('setup.driver.name', 'Name')} value={typed.name} onText={(value) => set('name', value)} maxLength={120} />
            <Text label={t('setup.driver.phone', 'Phone')} hint={t('setup.driver.phoneWhy', 'Only the office sees it, to reach them on the way.')} value={typed.phone} onText={(value) => set('phone', value)} maxLength={40} inputMode="tel" dir="ltr" />
          </div>
          {keeps ? (
            <>
              <div className="dvv-field">
                <span>{t('setup.driver.days', 'Usually drives on')}</span>
                <Week t={t} say={say} value={typed.days} label={t('setup.driver.days', 'Usually drives on')} onDays={(value) => set('days', value)} />
                <span className="dvv-mut">{t('setup.driver.daysWhy', 'None chosen: any day.')}</span>
              </div>
              <div className="dvv-two">
                <Text label={t('setup.driver.awayFirst', 'Away from')} type="date" value={typed.awayFrom} onText={(value) => set('awayFrom', value)} />
                <Text label={t('setup.driver.awayLast', 'to, if you know it')} type="date" value={typed.awayTo} onText={(value) => set('awayTo', value)} />
              </div>
              <span className="dvv-mut">{t('setup.driver.awayWhy', 'Why is nobody’s to write down here. With a last day, the dates are removed once it is over.')}</span>
              {odd && spanOdd ? (
                <p role="alert" className="dvv-in-danger">
                  {t('setup.driver.awayOdd', 'The first day comes before the last one.')}
                </p>
              ) : null}
            </>
          ) : null}
          <Check label={keeps ? t('setup.driver.drives', 'Drives for us now') : t('setup.driver.drives.off', 'Drives for us now. No tick while they are away.')} checked={typed.active && !leaving} onCheck={(on) => (setLeaving(false), set('active', on))} />
          {leaving ? (
            <Note tone="warn" icon="log-out" title={t('setup.driver.leaves', '{name} no longer drives here.', { name: driver.name })}>
              {people === null ? t('setup.driver.leaves.owner', 'Their name stays on the rounds they drove. The owner still has to take their account away under Settings, People.') : t('setup.driver.leaves.body', 'Their name stays on the rounds they drove. They see no round any more. The account itself stays, and is closed under Settings, People.')}
              <Check label={t('setup.driver.leaves.clear', 'Remove their phone number, their days and when they were away')} checked={clears} onCheck={setClears} />
            </Note>
          ) : null}
          {lost.length === 0 ? null : (
            <div className="dvv-note refused" role="status">
              <div className="dvv-grow dvv-col" style={{ gap: 4 }}>
                <b>{t('setup.driver.lost', '{n, plural, one {# round then needs another driver:} other {# rounds then need another driver:}}', { n: lost.length })}</b>
                {lost.map((round) => (
                  <span key={round.id}>
                    <To to={roundPath(round.id)} go={go}>
                      <bdi>{roundName(t, round)}</bdi>
                    </To>
                    {comma(t)}
                    {dotted(say.day(round.day), round.state === 'out' ? t('setup.round.out', 'on the road now') : '')}
                  </span>
                ))}
              </div>
            </div>
          )}
          {odd && typed.name.trim() === '' ? (
            <p role="alert" className="dvv-in-danger">
              {t('setup.driver.noName', 'A name is needed.')}
            </p>
          ) : null}
          {trouble === null ? null : <Refused title={trouble} />}
        </div>
        <footer>
          {driver.active && !leaving ? (
            <Btn look="g" icon="log-out" style={{ marginInlineEnd: 'auto' }} onClick={() => setLeaving(true)}>
              {t('setup.driver.leave', 'Has left')}
            </Btn>
          ) : null}
          <Btn onClick={onClose}>{t('shared.setup.leave', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy}>
            {t('shared.setup.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
