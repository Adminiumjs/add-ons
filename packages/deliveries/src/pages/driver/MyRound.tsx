/** The round: how far it is, the one stop that is next, and all the others under it. */
import { useState, type ReactNode } from 'react';

import { GuideLink } from '../shared/guide.tsx';
import { hasMap, MapView, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { colon, comma, dotted, kept } from '../shared/marks.ts';
import { roundName } from '../shared/names.ts';
import { clockOf, dayOf, todayOf } from './clock.ts';
import { DriveThere, Nobody, type StepProps } from './Stop.tsx';
import { Address, Chip, End, Icon, N, Own, Press, Say, Screen, Window } from './parts.tsx';
import { to } from './paths.ts';
import { isEnded, isOpen, nextOf, type Round, type Stop, sums } from './round.ts';
import { actWords } from './words.ts';
import type { Driver } from './use-driver.ts';

const Dot = (): ReactNode => <span aria-hidden="true"> · </span>;

export function startsWords(t: AddOnTranslate, round: Round, now: number, locale: string): string {
  const today = round.day === '' || round.day === todayOf(now);
  if (round.startsAt === null) return today ? t('myRound.ready', 'Ready') : dayOf(round.day, locale);
  const time = clockOf(round.startsAt, locale);
  return today ? t('myRound.startsAt', 'Start {time} at the depot', { time }) : t('myRound.startsOn', 'Start {day}, {time} at the depot', { day: dayOf(round.day, locale), time });
}

function StopRow({ t, driver, stop, fresh, changed, onOpen }: { t: AddOnTranslate; driver: Driver; stop: Stop; fresh?: boolean; changed?: boolean; onOpen: () => void }): ReactNode {
  return (
    <li>
      <button type="button" className="drv-bare drv-stop" onClick={onOpen}>
        <span className="drv-no">{stop.n}</span>
        <span style={{ minWidth: 0 }}>
          <span className="drv-b" style={{ display: 'block', lineHeight: 1.3 }}>
            <Own>{stop.name}</Own>
          </span>
          <span className="drv-mut drv-small">
            <Own>{stop.town}</Own>
            {stop.town !== '' && (stop.from !== null || stop.to !== null) ? <Dot /> : null}
            <Window stop={stop} locale={driver.locale} />
          </span>
          {isEnded(stop) && stop.last !== null ? (
            <span className="drv-small" style={{ display: 'block' }}>
              {actWords(t, stop, stop.last, driver.reason)}
              {comma(t)}
              <N>{clockOf(stop.last.at, driver.locale)}</N>
            </span>
          ) : null}
          {stop.recalled && !isEnded(stop) ? (
            <span style={{ display: 'block', marginTop: 5 }}>
              <Chip tone="solid" icon="octagon-x">
                {t('myRound.recalled.title', 'Do not deliver')}
              </Chip>
            </span>
          ) : fresh === true ? (
            <span style={{ display: 'block', marginTop: 5 }}>
              <Chip tone="info" icon="plus">
                {t('myRound.new', 'New')}
              </Chip>
            </span>
          ) : changed === true ? (
            <span style={{ display: 'block', marginTop: 5 }}>
              <Chip tone="info" icon="pencil">
                {t('myRound.changed', 'Changed')}
              </Chip>
            </span>
          ) : null}
        </span>
        <Icon name="chevron-right" className="drv-sub" />
      </button>
    </li>
  );
}

export function Tabs({ t, tab, onPick }: { t: AddOnTranslate; tab: 'list' | 'map'; onPick: (tab: 'list' | 'map') => void }): ReactNode {
  return (
    <div role="tablist" className="drv-tabs">
      {(['list', 'map'] as const).map((id) => (
        <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => onPick(id)}>
          <Icon name={id} size={21} />
          {id === 'list' ? t('myRound.tab.list', 'List') : t('myRound.tab.map', 'Map')}
        </button>
      ))}
    </div>
  );
}

export function RoundScreen(props: StepProps): ReactNode {
  const { t, driver, round, stops, seen, over, several } = props;
  const go = useNavigate();
  const [tab, setTab] = useState<'list' | 'map'>('list');
  const [showDone, setShowDone] = useState(false);
  const { locale, now, asOf } = driver;
  const van = driver.van(round.vanId);
  const count = sums(stops);
  const before = round.state === 'ready';
  const next = nextOf(stops);
  const open = (stop: Stop) => () => void go({ to: to.stop(round.id, stop.id) });
  const rest = stops.filter((stop) => !isEnded(stop) && stop !== next);
  const done = stops.filter(isEnded).reverse();
  const fresh = stops.filter((stop) => seen.isNew(stop) && !isEnded(stop));
  const title = dotted(roundName(t, round), van?.name);
  const sub = stops.length === 0 ? '' : count.ended === 0 ? t('myRound.stops', '{n, plural, one {# stop} other {# stops}}', { n: stops.length }) : t('myRound.stopsDone', '{n, plural, one {# stop} other {# stops}}, {done} done', { n: stops.length, done: count.ended });
  const pins = stops.flatMap((stop) => (isEnded(stop) || stop.place === null ? [] : [{ id: stop.id, label: `${String(stop.n)} ${kept(stop.name)}`, lat: stop.place.lat, lng: stop.place.lng, tone: stop.recalled ? 'danger' : 'accent' }]));
  const canMap = hasMap && pins.length > 0;
  const top = (
    <>
      <div role="progressbar" aria-label={sub} aria-valuemin={0} aria-valuemax={stops.length} aria-valuenow={count.ended} className="drv-bar">
        <div style={{ width: `${String(stops.length === 0 ? 0 : (count.ended / stops.length) * 100)}%` }} />
      </div>
      {canMap ? <Tabs t={t} tab={tab} onPick={setTab} /> : null}
    </>
  );
  const frame = { t, driver, title, sub, top, over, back: several ? to.home : (false as const) };

  if (tab === 'map' && canMap) {
    return (
      <Screen
        {...frame}
        foot={
          asOf !== null || next === null ? null : (
            <button type="button" className="drv-bare drv-row" style={{ minHeight: 72 }} onClick={open(next)}>
              <span className="drv-no on">{next.n}</span>
              <span className="drv-grow">
                <b>
                  <Own>{next.name}</Own>
                </b>
                <br />
                <Own>{next.line1}</Own>
                {next.from === null && next.to === null ? null : <Dot />}
                <Window stop={next} locale={locale} />
              </span>
              <Icon name="chevron-right" size={24} />
            </button>
          )
        }
      >
        {asOf !== null ? (
          <End icon="wifi-off" title={t('myRound.map.off', 'The map needs a connection.')} act={<Press icon="list" onClick={() => setTab('list')}>{t('myRound.map.toList', 'To the list')}</Press>}>
            {t('myRound.map.listWorks', 'The list works.')}
          </End>
        ) : (
          <div className="drv-map">
            <MapView pins={pins} selected={next?.id ?? null} route aria-label={t('myRound.map.label', 'Your round on the map')} listLabel={t('myRound.map.stops', 'Stops on the map')} onSelect={(id) => void go({ to: to.stop(round.id, id) })} />
          </div>
        )}
      </Screen>
    );
  }

  return (
    <Screen {...frame}>
      {fresh.length === 0 ? null : (
        <button type="button" className="drv-bare" onClick={open(fresh[0]!)}>
          <Say icon="list-plus" title={`${t('myRound.news', 'Your round has changed')}${colon(t)}`}>
            {t('myRound.news.many', '{n, plural, one {# stop is new.} other {# stops are new.}}', { n: fresh.length })} <span style={{ textDecoration: 'underline', textUnderlineOffset: 3, fontWeight: 700 }}>{t('myRound.news.show', 'Show it')}</span>
          </Say>
        </button>
      )}
      {seen.gone === 0 ? null : (
        <Say icon="list-minus" title={`${t('myRound.news', 'Your round has changed')}${colon(t)}`}>
          {t('myRound.news.goneMany', '{n, plural, one {# stop was taken off it.} other {# stops were taken off it.}}', { n: seen.gone })}{' '}
          {before ? null : t('myRound.news.goneGoods', '{n, plural, one {Its parcel is still in the van: bring it back.} other {Their parcels are still in the van: bring them back.}}', { n: seen.gone })}{' '}
          <Press look="q s" onClick={seen.settle}>
            {t('myRound.ok', 'OK')}
          </Press>
        </Say>
      )}
      {before ? (
        <div className="drv-card">
          <div className="drv-row" style={{ justifyContent: 'space-between' }}>
            <Chip tone="info" icon="clipboard-check">
              {t('myRound.ready', 'Ready')}
            </Chip>
            <span className="drv-mut">{sub}</span>
          </div>
          <p className="drv-big" style={{ margin: '10px 0 14px' }}>
            {startsWords(t, round, now, locale)}
          </p>
          {round.note === '' ? null : (
            <p style={{ margin: '-4px 0 14px' }}>
              <Own>{round.note}</Own>
            </p>
          )}
          <div className="drv-col">
            <Press look="p w" icon="clipboard-check" onClick={() => void go({ to: to.van(round.id) })}>
              {t('myRound.van.check', 'Check the van')}
            </Press>
            <Press look="w" icon="package" onClick={() => void go({ to: to.load(round.id) })}>
              {t('myRound.load.title', 'Load the van')}
            </Press>
          </div>
        </div>
      ) : next === null ? (
        <div className="drv-card next" style={{ padding: 16 }}>
          <p className="drv-big" style={{ marginBottom: 14 }}>
            {stops.length === 0 ? t('myRound.noStops', 'There is no stop on this round.') : t('myRound.allDone', 'All stops are done')}
          </p>
          <Press look="p w h" icon="flag" size={27} onClick={() => void go({ to: to.finish(round.id) })}>
            {t('myRound.finish', 'Finish round')}
          </Press>
        </div>
      ) : (
        <article className="drv-card next">
          <button type="button" className="drv-bare" style={{ padding: '12px 0' }} onClick={open(next)}>
            <span className="drv-row wrap" style={{ marginBottom: 9 }}>
              <span className="drv-no on">{next.n}</span>
              <span className="drv-head drv-b">{next.now === 'way' ? t('myRound.onYourWay', 'You are on your way') : t('myRound.next', 'Next stop')}</span>
              <Window stop={next} locale={locale} />
              <Icon name="chevron-right" className="drv-sub" />
            </span>
            <span className="drv-who" style={{ display: 'block', fontSize: '1.1875rem' }}>
              <Own>{next.name}</Own>
            </span>
            <span className="drv-big" style={{ display: 'block' }}>
              <Address stop={next} />
            </span>
            {next.note === '' ? null : (
              <span className="drv-row top" style={{ gap: 8, marginTop: 8 }}>
                <Icon name="message-square-text" size={20} className="drv-mut" />
                <span className="drv-grow drv-b">
                  <Own>{next.note}</Own>
                </span>
              </span>
            )}
            {seen.isChanged(next) ? (
              <span style={{ display: 'block', marginTop: 8 }}>
                <Chip tone="info" icon="pencil">
                  {t('myRound.changed', 'Changed')}
                </Chip>
              </span>
            ) : null}
          </button>
          {next.nobody ? (
            <Nobody t={t} />
          ) : next.now === 'way' ? (
            <div className="drv-two">
              <DriveThere {...props} stop={next} look="w s" />
              <Press look="p w s" icon="package-check" onClick={() => void go({ to: to.stop(round.id, next.id, 'hand') })}>
                {t('myRound.handOver', 'Hand over')}
              </Press>
            </div>
          ) : (
            <>
              <DriveThere {...props} stop={next} look="p w" />
              <p className="drv-mut drv-small" style={{ marginTop: 9 }}>
                {!next.hasMail || !driver.shop.tellsNext ? t('myRound.drive.opens', 'Drive there opens your map app.') : asOf !== null ? t('myRound.drive.waits', 'The message to {name} waits for a connection.', { name: next.name }) : t('myRound.drive.tells', 'Tells {name} that you are coming.', { name: next.name })}
              </p>
            </>
          )}
        </article>
      )}
      <section>
        {before || rest.length > 0 ? (
          <>
            <h2 style={{ padding: '4px 0 6px' }}>{before ? t('myRound.all', 'All stops') : next === null ? t('myRound.bringBack', 'Bring back') : t('myRound.more', '{n, plural, one {# more after that} other {# more after that}}', { n: rest.length })}</h2>
            <ul className="drv-list">
              {(before ? stops : rest).map((stop) => (
                <StopRow key={stop.id} t={t} driver={driver} stop={stop} fresh={seen.isNew(stop)} changed={seen.isChanged(stop)} onOpen={open(stop)} />
              ))}
            </ul>
          </>
        ) : null}
        {done.length === 0 ? null : (
          <>
            <button type="button" className="drv-bare drv-row drv-li drv-b" style={{ minHeight: 64 }} aria-expanded={showDone} onClick={() => setShowDone(!showDone)}>
              <span className="drv-grow">{t('myRound.done', 'Done ({n})', { n: done.length })}</span>
              <Icon name={showDone ? 'chevron-up' : 'chevron-down'} size={23} />
            </button>
            {showDone ? (
              <ul className="drv-list">
                {done.map((stop) => (
                  <StopRow key={stop.id} t={t} driver={driver} stop={stop} onOpen={open(stop)} />
                ))}
              </ul>
            ) : null}
          </>
        )}
        {!before && next !== null && stops.some(isOpen) ? (
          <div className="drv-li" style={{ paddingTop: 8 }}>
            <Press look="q s" icon="flag" size={20} onClick={() => void go({ to: to.finish(round.id) })}>
              {t('myRound.finish', 'Finish round')}
            </Press>
          </div>
        ) : null}
      </section>
      <GuideLink t={t} guide="driver" held={asOf !== null || driver.phone.offline || driver.phone.waiting > 0} />
      {/* Room under the last row for what has just been done, which lies over the page. */}
      {over === null || over === undefined ? null : <div style={{ minHeight: '8.5rem' }} />}
    </Screen>
  );
}

/** Several rounds on one day: which one? */
export function Rounds({ t, driver, rounds }: { t: AddOnTranslate; driver: Driver; rounds: readonly Round[] }): ReactNode {
  const go = useNavigate();
  return (
    <Screen t={t} driver={driver} title={t('myRound.rounds', 'My rounds')} sub={t('myRound.rounds.n', '{n, plural, one {# round} other {# rounds}}', { n: rounds.length })} back={false}>
      {rounds.map((round) => {
        const stops = driver.stopsOf(round.id);
        const [next, count] = [nextOf(stops), sums(stops)];
        const out = round.state === 'out';
        return (
          <button key={round.id} type="button" className="drv-bare drv-card" style={{ padding: '18px 16px' }} onClick={() => void go({ to: to.round(round.id) })}>
            <span className="drv-row">
              <span className="drv-big drv-grow">
                <Own>{roundName(t, round)}</Own>
              </span>
              <Chip tone="info" icon={out ? 'truck' : 'clipboard-check'}>
                {out ? t('myRound.out', 'On the road') : t('myRound.ready', 'Ready')}
              </Chip>
            </span>
            <span className="drv-row" style={{ marginTop: 6 }}>
              <span className="drv-grow">
                {dotted(driver.van(round.vanId)?.name, out ? t('myRound.stopsDone', '{n, plural, one {# stop} other {# stops}}, {done} done', { n: stops.length, done: count.ended }) : t('myRound.stops', '{n, plural, one {# stop} other {# stops}}', { n: stops.length }))}
                <br />
                <span className="drv-mut">{out ? (next === null ? t('myRound.allDone', 'All stops are done') : t('myRound.nextIs', 'Next: {name}', { name: next.name })) : startsWords(t, round, driver.now, driver.locale)}</span>
              </span>
              <Icon name="chevron-right" size={24} className="drv-sub" />
            </span>
          </button>
        );
      })}
      <GuideLink t={t} guide="driver" held={driver.asOf !== null || driver.phone.offline || driver.phone.waiting > 0} />
    </Screen>
  );
}
