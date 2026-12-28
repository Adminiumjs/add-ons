/** What this phone still holds, in the order it goes; what was not taken, and why; and one word on what was just done. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { comma } from '../shared/marks.ts';
import { clockOf } from './clock.ts';
import type { QueueLine } from './kept/offline.ts';
import { CallOffice, End, Icon, N, Own, Press, Refuse, Say, Screen } from './parts.tsx';
import { to } from './paths.ts';
import { metaOf } from './round.ts';
import type { Driver } from './use-driver.ts';
import { lineWords } from './words.ts';

const waits = (line: QueueLine): boolean => line.state === 'waiting' || line.state === 'sending';
const spokenAt = (line: QueueLine): number => {
  const values = line.op.values ?? {};
  const said = values['said_at'] ?? values['on_way_said_at'] ?? values['left_said_at'] ?? values['back_said_at'];
  return Date.parse(typeof said === 'string' ? said : line.madeAt);
};

/** Lines that were not taken and are the driver's to know. "On its way" and a pin are nothing lost. */
export const notTaken = (driver: Driver): QueueLine[] => driver.phone.lines.filter((line) => line.state === 'refused' && !line.quiet && metaOf(line).why !== undefined && !(metaOf(line).why === 'over' && (line.kind === 'start' || line.kind === 'finish')));
/** The message to the office about it has gone. */
const officeKnows = (driver: Driver, line: QueueLine): boolean => driver.phone.lines.some((one) => one.kind === 'late' && metaOf(one).of === line.id && one.state === 'sent');

export function whyWords(t: AddOnTranslate, line: QueueLine, locale: string): string {
  const { why, by, at } = metaOf(line);
  if (why === 'already') return by === undefined || by === '' || at === undefined ? t('myRound.not.already', 'Something else is already written down for this stop.') : t('myRound.not.alreadyBy', 'Already entered by {name}, {time}.', { name: by, time: clockOf(Date.parse(at), locale) });
  if (why === 'moved') return t('myRound.not.moved', 'It was no longer on your round.');
  if (why === 'over') return t('myRound.not.over', 'The round had already ended.');
  return t('myRound.not.other', 'Adminium did not take it.');
}

export function NotTaken({ t, driver, lines }: { t: AddOnTranslate; driver: Driver; lines: readonly QueueLine[] }): ReactNode {
  if (lines.length === 0) return null;
  const known = lines.every((line) => officeKnows(driver, line));
  return (
    <div className="drv-say danger" role="alert">
      <Icon name="circle-x" size={23} />
      <div className="drv-grow drv-col" style={{ gap: 10 }}>
        <b>{t('myRound.not.many', '{n, plural, one {# was not taken} other {# were not taken}}', { n: lines.length })}</b>
        {lines.map((line) => (
          <div key={line.id}>
            <N>{clockOf(spokenAt(line), driver.locale)}</N> <b>{lineWords(t, line, driver.reason)}</b>
            {metaOf(line).n === undefined ? null : (
              <span>
                {comma(t)}
                {metaOf(line).n} · <Own>{metaOf(line).who}</Own>
              </span>
            )}
            <br />
            {whyWords(t, line, driver.locale)}
          </div>
        ))}
        <b>{known ? t('myRound.not.kept', 'The office knows. It sees what you entered, with the time.') : t('myRound.not.telling', 'The office is told as soon as there is a connection.')}</b>
        {known ? (
          <Press look="w" icon="check" onClick={() => void Promise.all(lines.map((line) => driver.phone.acts.remove(line.id)))}>
            {t('myRound.seen', 'Seen')}
          </Press>
        ) : null}
      </div>
    </div>
  );
}

/** Whether the phone itself runs out of room, as far as it says. */
function useNearlyFull(): boolean {
  const [full, setFull] = useState(false);
  useEffect(() => {
    void navigator.storage?.estimate?.().then(
      ({ quota, usage }) => setFull(quota !== undefined && usage !== undefined && quota - usage < 50_000_000),
      () => undefined,
    );
  }, []);
  return full;
}

export function Waiting({ t, driver, over }: { t: AddOnTranslate; driver: Driver; over: ReactNode }): ReactNode {
  const go = useNavigate();
  const full = useNearlyFull();
  const { phone, locale } = driver;
  const refused = notTaken(driver);
  const mine = phone.lines.filter((line) => !line.quiet && line.state !== 'refused');
  // Those just sent stay on the list while others go, so that one sees them go.
  const [since] = useState(() => Date.now());
  const shown = [...mine.filter((line) => waits(line) || (line.sentAt !== null && Date.parse(line.sentAt) >= since)), ...phone.photos.filter((line) => waits(line))];
  const n = phone.waiting;
  const sending = driver.asOf === null && n > 0;
  const sent = [...phone.lines, ...phone.photos].map((line) => (line.state === 'sent' && line.sentAt !== null ? Date.parse(line.sentAt) : 0));
  const last = Math.max(0, ...sent);
  const frame = { t, driver, title: t('myRound.wait.title', 'Waiting to be sent'), quiet: true, over };
  const back = (
    <Press icon="arrow-left" onClick={() => void go({ to: to.home })}>
      {t('myRound.back', 'Back to my round')}
    </Press>
  );
  if (n === 0 && refused.length === 0) {
    return (
      <Screen {...frame}>
        <End icon="check-check" title={t('myRound.wait.none', 'All sent')} act={back}>
          {last === 0 ? t('myRound.wait.nothing', 'Nothing waits on this phone.') : t('myRound.wait.last', 'Last at {time}', { time: clockOf(last, locale) })}
        </End>
      </Screen>
    );
  }
  return (
    <Screen {...frame}>
      <NotTaken t={t} driver={driver} lines={refused} />
      {n === 0 ? back : (
        <>
          <div>
            <h2 className="drv-big">{sending ? t('myRound.wait.sending', 'Sending, one after the other') : t('myRound.off.many', '{n, plural, one {# thing waits on this phone.} other {# things wait on this phone.}}', { n })}</h2>
            <p style={{ marginTop: 8 }}>{sending ? t('myRound.wait.open', '{n, plural, one {# of {all} is sent.} other {# of {all} are sent.}} Keep this page open if you can.', { n: shown.filter((line) => line.state === 'sent').length, all: shown.length }) : t('myRound.wait.lost', 'Nothing is lost. They are sent by themselves as soon as there is a connection.')}</p>
          </div>
          {phone.acts.kept() === 'memory' ? <Say tone="warn" icon="triangle-alert" title={t('myRound.wait.memory', 'This browser keeps nothing.')}>{t('myRound.wait.memoryHow', 'Leave this page open until all is sent.')}</Say> : null}
          {full ? (
            <Say tone="warn" icon="triangle-alert" title={t('myRound.wait.full', 'This phone is almost full.')}>
              {t('myRound.wait.fullHow', 'Delete some pictures of your own before the next photo. What waits here stays.')}
            </Say>
          ) : null}
          <ol className="drv-card" style={{ padding: '2px 14px' }}>
            {shown.map((line, at) => {
              const { n: number, who, bytes } = metaOf(line);
              const photo = line.kind === 'picture';
              const state = line.state === 'sent' ? 'sent' : line.state === 'sending' && !phone.offline ? 'sending' : 'waiting';
              return (
                <li key={line.id} className={at === 0 ? '' : 'drv-li'} style={{ display: 'grid', gridTemplateColumns: 'minmax(3.4rem,auto) minmax(0,1fr)', gap: 10, padding: '13px 0' }}>
                  <b>
                    <N>{clockOf(spokenAt(line), locale)}</N>
                  </b>
                  <div>
                    <b>{photo ? (line.op.values?.['kind'] === 'signature' ? t('myRound.wait.signature', 'Signature') : t('myRound.wait.photo', 'Photo, {size} MB', { size: new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(Math.max(0.1, (bytes ?? 0) / 1_000_000)) })) : lineWords(t, line, driver.reason)}</b>
                    {number === undefined ? null : (
                      <>
                        <br />
                        <span className="drv-mut">
                          {number} · <Own>{who}</Own>
                        </span>
                      </>
                    )}
                    {state === 'waiting' ? null : (
                      <div className={`drv-row drv-b ${state === 'sent' ? 'drv-pos' : 'drv-info'}`} style={{ gap: 7, marginTop: 4 }}>
                        <Icon name={state === 'sent' ? 'check' : 'loader-circle'} size={20} {...(state === 'sent' ? {} : { className: 'drv-spin' })} />
                        {state === 'sent' ? t('myRound.wait.sent', 'Sent') : t('myRound.wait.now', 'Sending …')}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
          <div className="drv-row" style={{ justifyContent: 'space-between' }}>
            <p className="drv-mut drv-small">{t('myRound.wait.order', 'They are sent in this order, photos last.')}</p>
            <Press look="q s" onClick={phone.tryNow}>
              {t('myRound.wait.try', 'Try now')}
            </Press>
          </div>
        </>
      )}
    </Screen>
  );
}

/** The phone's store was emptied while things waited in it. */
export function StoreEmptied({ t, driver, at, onSeen }: { t: AddOnTranslate; driver: Driver; at: number; onSeen: () => void }): ReactNode {
  return (
    <Screen
      t={t}
      driver={driver}
      title={t('myRound.title', 'My round')}
      back={false}
      foot={
        <>
          <CallOffice t={t} driver={driver} look="p w" />
          <Press look="w" onClick={onSeen}>
            {t('myRound.seen', 'Seen')}
          </Press>
        </>
      }
    >
      <Refuse title={t('myRound.wait.emptied', 'Nothing is kept on this phone now.')}>{t('myRound.wait.emptiedHow', 'The phone has emptied its store. Tell the office what you handed over since {time}.', { time: clockOf(at, driver.locale) })}</Refuse>
    </Screen>
  );
}

/** What has just been done, and where it stands. Saved: Adminium has it. Kept: only this phone has it. */
export function Result({ t, driver, lineId, stop, onCorrect, onClose }: { t: AddOnTranslate; driver: Driver; lineId: string; stop: string | null; onCorrect: (stopId: string) => void; onClose: () => void }): ReactNode {
  const line = driver.phone.lines.find((one) => one.id === lineId);
  // Ten seconds to correct it; after that it makes room for the list, and the stop under "Done" does the same. What was not taken stays.
  const close = useRef(onClose);
  close.current = onClose;
  const settled = line?.state === 'sent' || (line !== undefined && line.state !== 'refused' && driver.phone.offline);
  useEffect(() => {
    if (!settled) return undefined;
    const timer = setTimeout(() => close.current(), 10_000);
    return () => clearTimeout(timer);
  }, [lineId, settled]);
  if (line === undefined) return null;
  const again = line.kind === 'try' && driver.reason(metaOf(line).reason ?? null)?.again === true;
  const state = line.state === 'refused' ? 'not' : line.state === 'sent' ? 'sent' : driver.phone.offline ? 'kept' : 'sending';
  const photo = driver.phone.photos.some((one) => metaOf(one).act === lineId && waits(one));
  const tone = state === 'sent' ? 'pos' : state === 'not' ? 'danger' : state === 'kept' ? 'warn' : 'info';
  return (
    <div className={`drv drv-result ${state === 'sent' ? '' : state === 'not' ? 'not' : 'kept'}`} role="status">
      <div className="drv-row top" style={{ gap: 12 }}>
        <Icon name={state === 'sent' ? 'circle-check' : state === 'not' ? 'circle-x' : 'smartphone'} size={27} className={`drv-${tone}`} />
        <div className="drv-grow">
          <b>
            {lineWords(t, line, driver.reason)}
            {comma(t)}
            <N>{clockOf(spokenAt(line), driver.locale)}</N>
          </b>
          <br />
          <b className={`drv-${tone}`}>{state === 'sent' ? t('myRound.result.saved', 'Saved') : state === 'not' ? whyWords(t, line, driver.locale) : state === 'kept' ? t('myRound.result.kept', 'Kept on this phone, not sent yet') : t('myRound.wait.now', 'Sending …')}</b>
          {again && state !== 'not' ? <p>{t('myRound.fail.again', 'It will be put on another day.')}</p> : null}
          {photo && state === 'sent' ? <p className="drv-small">{t('myRound.result.photo', 'The photo follows by itself.')}</p> : null}
        </div>
        <button type="button" className="drv-btn q" style={{ minHeight: 48, padding: 10 }} aria-label={t('myRound.close', 'Close')} onClick={onClose}>
          <Icon name="x" size={22} />
        </button>
      </div>
      {state === 'not' || stop === null ? (
        <div style={{ height: 6 }} />
      ) : (
        <Press look="q w" icon="undo-2" size={20} onClick={() => onCorrect(stop)}>
          {t('myRound.correct', 'Wrong? Correct it')}
        </Press>
      )}
    </div>
  );
}
