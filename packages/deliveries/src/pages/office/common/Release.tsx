/** Before a round is let out: whom it tells, and what is missing. */
import { useState, type ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { sentences } from '../../shared/marks.ts';
import { windowsFor, withoutWindow, type Window } from './acts.ts';
import { heedsOf } from './heed.ts';
import { Heeds } from './Heeds.tsx';
import { Btn, Note } from './parts.tsx';
import type { Round, Shop, Stop } from './rows.ts';
import { driverName, firstName, type Say } from './say.ts';
import type { Line } from './way.ts';

/** Why this round cannot be let out; null when it can. */
export function whyNot(t: AddOnTranslate, shop: Shop, round: Round, stops: number): string | null {
  const van = shop.vans.find((one) => one.id === round.vanId);
  if (stops === 0) return t('shared.office.release.noStop', 'Put a stop on it first.');
  if (van === undefined) return t('shared.office.release.noVan', 'Choose a van first.');
  if (van.barred) return t('shared.office.release.barred', 'This van must not drive.');
  if (!van.active) return t('shared.office.release.vanAway', 'This van is not in use.');
  if (round.driverId === null) return t('shared.office.release.noDriver', 'Choose a driver first.');
  return null;
}

/** The sentence under the button: who hears of it. Nobody is counted who has no mail address. */
export function tells(t: AddOnTranslate, shop: Shop, round: Round, stops: readonly Stop[]): string {
  const name = driverName(shop, round.driverId);
  const who = name === null ? t('shared.office.release.driver', 'The driver sees it on the phone.') : t('shared.office.release.named', '{name} sees it on the phone.', { name: firstName(name) });
  const count = stops.filter((one) => one.email !== '').length;
  if (!shop.settings.tellPlanned || count === 0) return sentences(t, who, t('shared.office.release.nobody', 'No customer is told.'));
  return sentences(t, who, t('shared.office.release.tells', '{count, plural, one {It tells the # customer with a mail address.} other {It tells the # customers with a mail address.}}', { count }));
}

export function ReleaseBox({ t, say, shop, round, line, busy, onRelease, onClose }: { t: AddOnTranslate; say: Say; shop: Shop; round: Round; line: Line; busy: boolean; onRelease: (windows: readonly Window[]) => void; onClose: () => void }): ReactNode {
  const [give, setGive] = useState(true);
  const none = withoutWindow(line).length;
  const windows = windowsFor(shop, line, say.zone);
  const beside = windows.filter((one) => one.off).length;
  const heeds = heedsOf(shop, round, line.open);
  const late = line.way.late;
  return (
    <div className="dvo-col" data-part="release">
      <p>
        <b>{t('shared.office.release.title', 'Release this round?')}</b>
        <br />
        {tells(t, shop, round, line.open)}
      </p>
      <Heeds t={t} say={say} day={round.day} heeds={heeds} />
      {none === 0 ? null : (
        <label className="dvo-row" style={{ alignItems: 'flex-start' }}>
          <input type="checkbox" className="dvo-box" checked={give && windows.length > 0} disabled={windows.length === 0} onChange={(event) => setGive(event.target.checked)} />
          <span>
            <b>{t('shared.office.release.noWindow', '{count, plural, one {# stop has no window.} other {# stops have no window.}}', { count: none })}</b>{' '}
            {windows.length === 0
              ? t('shared.office.release.noPin', 'Without a pin there is no time to go by, so the customer hears only the day.')
              : shop.law.windows.length > 0
                ? t('shared.office.release.fixed', 'Give each of them the time window the van comes in.')
              : t('shared.office.release.give', 'Give each of them {hours} hours around its time.', { hours: say.number(Math.round(shop.settings.windowMinutes / 6) / 10) })}
          </span>
        </label>
      )}
      {!give || beside === 0 ? null : (
        <Note tone="warn" icon="clock-alert">
          {t('shared.office.release.beside', '{count, plural, one {# stop is reached outside of all your windows and gets the nearest one.} other {# stops are reached outside of all your windows and get the nearest one.}}', { count: beside })}
        </Note>
      )}
      {late === 0 ? null : (
        <Note tone="warn" icon="clock-alert">
          {t('shared.office.outside', '{count, plural, one {# stop is outside its window} other {# stops are outside their window}}', { count: late })}
        </Note>
      )}
      <div className="dvo-row dvo-wrap">
        <Btn look="p" icon="send" disabled={busy} onClick={() => onRelease(give ? windows.map(({ id, from, to }) => ({ id, from, to })) : [])}>
          {heeds.length === 0 ? t('shared.office.release.now', 'Release now') : t('shared.office.release.anyway', 'Release all the same')}
        </Btn>
        <Btn onClick={onClose}>{t('shared.office.release.later', 'Not yet')}</Btn>
      </div>
    </div>
  );
}
