/** The end of the round: how it went, what comes back in the van, and then nothing but the numbers. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { bracketed, dotted } from '../shared/marks.ts';
import { roundName } from '../shared/names.ts';
import * as acts from './acts.ts';
import { clockOf } from './clock.ts';
import { amountOf, Icon, Own, Press, Refuse, Screen } from './parts.tsx';
import { to } from './paths.ts';
import { comesBack, isOpen, type ComesBack, type Round, sums } from './round.ts';
import type { StepProps } from './Stop.tsx';
import type { Driver } from './use-driver.ts';
import { NotTaken, notTaken } from './Waiting.tsx';

const Sum = ({ icon, tone, n, children }: { icon: string; tone: string; n: number; children: ReactNode }): ReactNode => (
  <div className="drv-row" style={{ gap: 11, fontSize: '1.25rem' }}>
    <Icon name={icon} size={25} className={tone} />
    <span>
      <b>{n}</b> {children}
    </span>
  </div>
);
function Sums({ t, delivered, failed, recalled = 0, checked = 0, open = 0 }: { t: AddOnTranslate; delivered: number; failed: number; recalled?: number; checked?: number; open?: number }): ReactNode {
  return (
    <div className="drv-col" style={{ gap: 8 }}>
      <Sum icon="circle-check" tone="drv-pos" n={delivered}>
        {t('myRound.sum.delivered', 'delivered')}
      </Sum>
      <Sum icon="circle-x" tone="drv-danger" n={failed}>
        {t('myRound.sum.failed', 'not delivered')}
      </Sum>
      {recalled === 0 ? null : (
        <Sum icon="undo-2" tone="drv-warn" n={recalled}>
          {t('myRound.sum.recalled', 'called back')}
        </Sum>
      )}
      {checked === 0 ? null : (
        <Sum icon="circle-question-mark" tone="drv-warn" n={checked}>
          {t('myRound.sum.checked', 'being checked by the office')}
        </Sum>
      )}
      {open === 0 ? null : (
        <Sum icon="circle-dashed" tone="drv-mut" n={open}>
          {t('myRound.sum.open', 'still open')}
        </Sum>
      )}
    </div>
  );
}

export function FinishRound(props: StepProps): ReactNode {
  const { t, driver, round, stops, over } = props;
  const go = useNavigate();
  const [there, setThere] = useState<readonly string[]>([]);
  const { drafts } = driver.phone;
  const busy = useRef(false);
  useEffect(() => {
    void drafts.read<string[]>(`back:${round.id}`).then((found) => (found === null ? undefined : setThere(found)));
  }, [drafts, round.id]);
  const count = sums(stops);
  const open = stops.filter(isOpen);
  const van = driver.van(round.vanId);
  const why = (one: ComesBack): string =>
    one.because === 'recalled' ? t('myRound.back.recalled', 'Called back by the shop') : one.because === 'damaged' ? t('myRound.back.damaged', 'Damaged, not handed over') : one.because === 'notTaken' ? t('myRound.back.notTaken', 'Not taken by the customer') : (driver.reason(one.stop.last?.reasonId ?? null)?.name ?? t('myRound.said.failed', 'Could not deliver'));
  const finish = (): void => {
    if (busy.current) return;
    busy.current = true;
    void driver.phone.say(acts.finishRound(round, Date.now())).then(() => go({ to: to.round(round.id), replace: true }));
  };
  const back = comesBack(stops);
  return (
    <Screen
      t={t}
      driver={driver}
      title={dotted(roundName(t, round), van?.name)}
      sub={t('myRound.stops', '{n, plural, one {# stop} other {# stops}}', { n: stops.length })}
      back={to.round(round.id)}
      over={over}
      foot={
        <Press look={open.length > 0 ? 'w h' : 'p w h'} icon="flag" size={27} off={open.length > 0} onClick={finish}>
          {t('myRound.finish', 'Finish round')}
        </Press>
      }
    >
      {open.length === 0 ? null : (
        <Refuse title={t('myRound.finish.open', '{n, plural, one {# stop is still open.} other {# stops are still open.}}', { n: open.length })}>
          {t('myRound.finish.how', 'Hand them over or say why not.')}
          <div className="drv-col" style={{ marginTop: 10 }}>
            {open.slice(0, 8).map((stop) => (
              <button key={stop.id} type="button" className="drv-btn w" style={{ justifyContent: 'flex-start', textAlign: 'start' }} onClick={() => void go({ to: to.stop(round.id, stop.id) })}>
                <span>
                  {stop.n} <Own>{stop.name}</Own>
                </span>
              </button>
            ))}
          </div>
          <p style={{ marginTop: 10 }}>{t('myRound.finish.early', 'If you must stop early, call the office: it can end the round with a reason.')}</p>
        </Refuse>
      )}
      <NotTaken t={t} driver={driver} lines={notTaken(driver)} />
      <Sums t={t} {...count} />
      {back.length === 0 ? null : (
        <section>
          <h2 style={{ fontSize: '1.1875rem', marginBottom: 8 }}>{t('myRound.back.title', 'These come back with you')}</h2>
          <ul className="drv-card flat" style={{ padding: '0 14px' }}>
            {back.map((one, at) => {
              const key = `${one.stop.id}:${one.because}`;
              const on = there.includes(key);
              return (
                <li key={key} className={at === 0 ? '' : 'drv-li'}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    className="drv-bare drv-row"
                    style={{ gap: 12, minHeight: 72, padding: '10px 0' }}
                    onClick={() => {
                      const next = on ? there.filter((had) => had !== key) : [...there, key];
                      setThere(next);
                      void drafts.write(`back:${round.id}`, next);
                    }}
                  >
                    <span className="drv-grow">
                      <b style={{ fontSize: '1.125rem' }}>
                        {one.goods.map((goods, line) => (
                          <span key={line} style={{ display: 'block' }}>
                            {amountOf(goods.quantity, driver.locale)} × <Own>{goods.name}</Own>
                            {goods.unit === '' ? null : <> <Own>{bracketed(t, goods.unit)}</Own></>}
                          </span>
                        ))}
                      </b>
                      <span className="drv-mut drv-small" style={{ display: 'block' }}>
                        {one.stop.n} · <Own>{one.stop.name}</Own> · {why(one)}
                      </span>
                    </span>
                    <span className="drv-box" style={{ width: 30, height: 30 }}>
                      {on ? <Icon name="check" size={20} /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </Screen>
  );
}

/** The round is over. No name and no address any more, only how many. */
export function Finished({ t, driver, round, over }: { t: AddOnTranslate; driver: Driver; round: Round; over: ReactNode }): ReactNode {
  const go = useNavigate();
  const { phone, locale } = driver;
  const left = phone.waiting;
  const stops = driver.stopsOf(round.id);
  const own = sums(stops);
  const van = driver.van(round.vanId);
  const refused = notTaken(driver);
  return (
    <Screen
      t={t}
      driver={driver}
      title={dotted(roundName(t, round), van?.name)}
      {...(stops.length > 1 ? { sub: t('myRound.stops', '{n, plural, one {# stop} other {# stops}}', { n: stops.length }) } : {})}
      back={false}
      over={over}
      foot={
        left === 0 ? null : (
          <Press look="w" icon="list" onClick={() => void go({ to: to.waiting })}>
            {t('myRound.end.see', 'See what waits')}
          </Press>
        )
      }
    >
      <div className="drv-row top" style={{ gap: 12 }}>
        <Icon name={left === 0 ? 'circle-check' : 'smartphone'} size={34} className={left === 0 ? 'drv-pos' : 'drv-warn'} />
        <div>
          <h2 className="drv-huge">{round.backAt === null ? t('myRound.end', 'Finished') : t('myRound.end.at', 'Finished {time}', { time: clockOf(round.backAt, locale) })}</h2>
          <p style={{ marginTop: 6 }}>{left === 0 ? t('myRound.end.sent', 'Everything is sent. You can put the phone away.') : t('myRound.end.waits', '{n, plural, one {# thing is still being sent.} other {# things are still being sent.}} Keep the phone on.', { n: left })}</p>
        </div>
      </div>
      <NotTaken t={t} driver={driver} lines={refused} />
      {stops.length > 0 ? <Sums t={t} {...own} /> : <Sums t={t} delivered={round.delivered} failed={round.failed} checked={round.checked} />}
      {left > 0 ? null : <p className="drv-mut drv-small">{t('myRound.end.gone', 'The addresses are gone from this phone.')}</p>}
    </Screen>
  );
}
