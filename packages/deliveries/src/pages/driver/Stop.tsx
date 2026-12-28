/** One stop: whose it is, where, what the shop wrote about it, and the two things to do. */
import { useEffect, useState, type ReactNode } from 'react';

import { money, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import * as acts from './acts.ts';
import { clockOf, windowOf } from './clock.ts';
import type { QueueLine } from './kept/offline.ts';
import { colon } from '../shared/marks.ts';
import { pressedToo } from '../shared/names.ts';
import { dial, wayTo } from './maps.ts';
import { Address, Chip, DoNotDeliver, Items, N, Own, Press, Say, Screen, Typed, Way } from './parts.tsx';
import { to } from './paths.ts';
import { isEnded, lastNumber, toHand, type Round, type Stop } from './round.ts';
import type { Driver } from './use-driver.ts';
import type { Seen } from './use-seen.ts';
import { actWords } from './words.ts';

/** What every step of a round is given. */
export interface StepProps {
  t: AddOnTranslate;
  driver: Driver;
  round: Round;
  stops: readonly Stop[];
  seen: Seen;
  /** More than one round today: the arrow leads to all of them. */
  several: boolean;
  /** What lies over the page: what has just been done, or a stop called back. */
  over: ReactNode;
  /** The steps of the address after the stop. */
  step: readonly string[];
  /** Said: back to the round, with a word on where it stands. */
  finished: (line: QueueLine, stop: Stop | null) => void;
}

export const stopTitle = (t: AddOnTranslate, stop: Stop, stops: readonly Stop[]): string => t('myRound.stopOf', 'Stop {n} of {all}', { n: stop.n, all: lastNumber(stops) });

/** Opens the phone's own map, and says the van is on its way. Both only because it was pressed. */
export function DriveThere({ t, driver, round, stop, look }: Pick<StepProps, 't' | 'driver' | 'round'> & { stop: Stop; look: string }): ReactNode {
  return (
    <Way
      href={wayTo({ ...stop, place: stop.pinWrong ? null : stop.place })}
      icon="navigation"
      look={look}
      onClick={() => {
        if (stop.now === 'open' && !stop.recalled && round.state === 'out') void driver.phone.say(acts.driveThere(stop, Date.now()));
      }}
    >
      {stop.now === 'failed' ? t('myRound.drive.again', 'Try again now') : t('myRound.drive', 'Drive there')}
    </Way>
  );
}

/** Where the name and the address would stand, once somebody had them removed. */
export const Nobody = ({ t }: Pick<StepProps, 't'>): ReactNode => (
  <Say icon="eraser" title={t('myRound.nobody', 'No name and no address')}>
    {t('myRound.nobody.how', 'They were removed, or the shop never sent them. Ask the office what to do with this stop.')}
  </Say>
);

/** What was said about a stop, and when. */
export function Was({ t, driver, stop, struck }: Pick<StepProps, 't' | 'driver'> & { stop: Stop; struck?: boolean }): ReactNode {
  if (stop.last === null) return null;
  const words = actWords(t, stop, stop.last, driver.reason);
  const mine = stop.last.byName === '' || stop.last.lineId !== null;
  const time = clockOf(stop.last.at, driver.locale);
  return (
    <div className="drv-note">
      <span className="drv-mut drv-small">{mine ? t('myRound.was.you', 'You said at {time}', { time }) : t('myRound.was.who', '{name}, {time}', { name: stop.last.byName, time })}</span>
      <p className="drv-b">{struck === true ? <s>{words}</s> : words}</p>
      {pressedToo(t, stop.last).map((one) => (
        <p key={one}>{one}</p>
      ))}
      {stop.last.note === '' ? null : (
        <p>
          <Own>{stop.last.note}</Own>
        </p>
      )}
      {struck === true ? (
        <p className="drv-mut drv-small" style={{ marginTop: 4 }}>
          {t('myRound.was.stays', 'It stays in the office’s list, struck through.')}
        </p>
      ) : null}
    </div>
  );
}

export function StopScreen(props: StepProps & { stop: Stop }): ReactNode {
  const { t, driver, round, stops, stop, seen, over } = props;
  const go = useNavigate();
  const { locale, asOf, shop } = driver;
  const home = (): void => void go({ to: to.round(round.id) });
  const { look } = seen;
  const [ended, called] = [isEnded(stop), stop.recalled];
  // Read by opening it. One called back while it was open has its own "Seen".
  const reads = !called || seen.knowsRecall(stop) || over === null || over === undefined;
  useEffect(() => {
    if (reads) look(stop);
  });
  const phone = dial(stop.phone);
  const at = stop.changedAt === null ? '' : clockOf(stop.changedAt, locale);
  const changed = seen.isChanged(stop);
  const goods = called && !ended ? stop.goods : toHand(stop);
  const both = called && stop.now === 'delivered';
  const failed = stop.now === 'failed';
  const way = stop.now === 'way';
  const out = round.state === 'out';

  const two = (
    <div className={stop.nobody ? undefined : 'drv-two'}>
      {stop.nobody ? null : <DriveThere {...props} look={way ? 's' : 'p s'} />}
      <Press look={stop.nobody ? 'q w' : way ? 'p s' : 's'} icon="package-check" onClick={() => void go({ to: to.stop(round.id, stop.id, 'hand') })}>
        {t('myRound.handOver', 'Hand over')}
      </Press>
    </div>
  );
  const correct = (
    <Press look="q w" icon="undo-2" size={20} onClick={() => void go({ to: to.stop(round.id, stop.id, failed ? 'fail' : 'hand', 'fix') })}>
      {t('myRound.correct', 'Wrong? Correct it')}
    </Press>
  );
  let foot: ReactNode;
  if (!out) {
    foot =
      round.state === 'ready' ? (
        <Press look="p w" icon="truck" onClick={() => void go({ to: to.start(round.id) })}>
          {t('myRound.start', 'Start round')}
        </Press>
      ) : null;
  } else if (stop.now === 'delivered') {
    foot = (
      <>
        <Press look="p w" icon="arrow-left" onClick={home}>
          {t('myRound.back', 'Back to my round')}
        </Press>
        {correct}
      </>
    );
  } else if (failed) {
    foot = (
      <>
        {stop.recalled || stop.nobody ? null : (
          <p className="drv-mut drv-small">{stop.hasMail && driver.shop.tellsNext ? t('myRound.drive.noNew', 'Opens your map app. {name} gets no new message.', { name: stop.name }) : t('myRound.drive.opens', 'Drive there opens your map app.')}</p>
        )}
        {stop.recalled ? null : two}
        {correct}
      </>
    );
  } else if (called) {
    foot = (
      <Press look="q w" onClick={() => void go({ to: to.stop(round.id, stop.id, 'hand') })}>
        {t('myRound.recalled.already', 'It was already handed over')}
      </Press>
    );
  } else {
    foot = (
      <>
        {way || stop.nobody ? null : (
          <p className="drv-mut drv-small">{!stop.hasMail || !driver.shop.tellsNext ? t('myRound.drive.opens', 'Drive there opens your map app.') : asOf !== null ? t('myRound.drive.waits', 'The message to {name} waits for a connection.', { name: stop.name }) : t('myRound.drive.tellsThere', 'Drive there tells {name} you are coming.', { name: stop.name })}</p>
        )}
        {two}
        <Press look="q w" onClick={() => void go({ to: to.stop(round.id, stop.id, 'fail') })}>
          {t('myRound.fail', 'Could not deliver')}
        </Press>
      </>
    );
  }

  return (
    <Screen t={t} driver={driver} title={stopTitle(t, stop, stops)} {...(stop.from === null && stop.to === null ? {} : { sub: windowOf(stop.from, stop.to, locale) })} back={to.round(round.id)} top={called && !ended ? <DoNotDeliver t={t} at={at} /> : null} foot={foot} over={over} tight>
      {both ? (
        <Say icon="info" title={t('myRound.both.title', 'You handed this over at {time}.', { time: clockOf(stop.last?.at ?? 0, locale) })}>
          {t('myRound.both.body', 'The shop called it back at {time}, too late. Nothing to do for you: the office sees both.', { time: at })}
        </Say>
      ) : null}
      {changed && !called ? (
        <Say icon="pencil" title={t('myRound.changedAt', 'The shop changed this at {time}.', { time: at })}>
          {t('myRound.changed.read', 'Read the address and the note again.')}
        </Say>
      ) : null}
      <div>
        <p className="drv-who">
          <Own>{stop.name}</Own>
        </p>
        <p className="drv-huge" style={{ marginTop: 2 }}>
          <Address stop={stop} whole />
        </p>
      </div>
      {failed ? (
        <div className="drv-row top drv-b drv-danger" style={{ gap: 9 }}>
          <N>{clockOf(stop.last?.at ?? 0, locale)}</N>
          <span>{stop.last === null ? t('myRound.said.failed', 'Could not deliver') : actWords(t, stop, stop.last, driver.reason)}</span>
        </div>
      ) : null}
      {stop.now === 'delivered' && !both ? <Was {...props} /> : null}
      {way && stop.onWayAt !== null ? (
        <div>
          <Chip tone="info" icon="navigation">
            {t('myRound.waySince', 'On its way since {time}', { time: clockOf(stop.onWayAt, locale) })}
          </Chip>
        </div>
      ) : null}
      {stop.open === null || !shop.amounts || called ? null : (
        <p style={{ fontSize: '1.375rem', fontWeight: 800, lineHeight: 1.3 }}>
          {t('myRound.open', 'Still to collect')}
          {colon(t)}
          <Own>{money(stop.open, locale, stop.currency)}</Own>
        </p>
      )}
      {stop.note === '' ? null : (
        <div className="drv-note">
          <span className="drv-mut drv-small">{t('myRound.note', 'Note')}</span>
          <p className="drv-b">
            <Own>{stop.note}</Own>
          </p>
        </div>
      )}
      {ended || called ? null : stop.nobody ? (
        <Nobody t={t} />
      ) : stop.pinWrong ? (
        <Say icon="map-pin-off">{t('myRound.pin.marked', 'You marked the pin as wrong. The address goes to your map app as text.')}</Say>
      ) : stop.place === null ? (
        <Say icon="map-pin">{t('myRound.pin.none', 'No pin. The address goes to your map app as text.')}</Say>
      ) : null}
      {goods.length === 0 && stop.reference === '' ? null : (
        <section>
          <div className="drv-row base" style={{ justifyContent: 'space-between', marginBottom: 3 }}>
            <h2>{called && !ended ? t('myRound.goods.inVan', 'In the van for this stop') : stop.now === 'delivered' ? t('myRound.goods.was', 'What you handed over') : t('myRound.goods.title', 'What to hand over')}</h2>
            {stop.reference === '' ? null : (
              <b style={{ fontSize: '1.125rem' }}>
                <N>{stop.reference}</N>
              </b>
            )}
          </div>
          <Items t={t} goods={goods} locale={locale} />
        </section>
      )}
      {ended || called ? null : (
        <div className="drv-row wrap" style={{ gap: 12, marginInline: -8 }}>
          {phone === null ? null : (
            <Way href={phone} icon="phone" look="q s">
              {t('myRound.call', 'Call')}
            </Way>
          )}
          {stop.pinWrong ? (
            <Press look="q s" icon="pencil" size={20} onClick={() => void go({ to: to.stop(round.id, stop.id, 'pin') })}>
              {t('myRound.pin.where', 'Say where it is')}
            </Press>
          ) : stop.place === null ? null : (
            <Press look="q s" icon="map-pin-off" size={20} onClick={() => void driver.phone.say(acts.pinIsWrong(stop, ''))}>
              {t('myRound.pin.wrong', 'This pin is wrong')}
            </Press>
          )}
        </div>
      )}
    </Screen>
  );
}

/** Where the door really is, in the driver's own words, for whoever puts the pin right. */
export function PinNote(props: StepProps & { stop: Stop }): ReactNode {
  const { t, driver, round, stop, over } = props;
  const go = useNavigate();
  const [where, setWhere] = useState('');
  const save = (): void => {
    void driver.phone.say(acts.pinIsWrong(stop, where));
    void go({ to: to.stop(round.id, stop.id), replace: true });
  };
  return (
    <Screen
      t={t}
      driver={driver}
      title={t('myRound.pin.wrong', 'This pin is wrong')}
      sub={stop.line1}
      back={to.stop(round.id, stop.id)}
      over={over}
      foot={
        <Press look="p w" icon="check" off={where.trim() === ''} onClick={save}>
          {t('myRound.save', 'Save')}
        </Press>
      }
    >
      <Typed big autoFocus label={t('myRound.pin.really', 'Where is it really?')} hint={t('myRound.pin.office', 'The office reads it and moves the pin.')} maxLength={300} value={where} onChange={setWhere} onKeyDown={(event) => (event.key === 'Enter' && where.trim() !== '' ? save() : undefined)} />
    </Screen>
  );
}
