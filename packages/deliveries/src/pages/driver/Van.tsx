/** Before the van leaves: three things to look at, a fault to report, what goes in, and the start. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useNavigate } from '../shared/host.ts';
import * as acts from './acts.ts';
import { clockOf, dayOf, todayOf } from './clock.ts';
import { Address, Bad, CallOffice, Choices, Icon, Items, N, Own, Press, Refuse, Say, Screen, Tick, Typed, Window } from './parts.tsx';
import { to } from './paths.ts';
import { shrink } from './picture.ts';
import { startsWords } from './MyRound.tsx';
import type { StepProps } from './Stop.tsx';
import type { Van, VanFault } from './use-driver.ts';
import { toHand } from './round.ts';

/** What came of looking at the van, on this phone only. */
interface Checked {
  how: 'fine' | 'skipped';
  at: number;
}
function useChecked({ driver, round }: StepProps): [Checked | null | undefined, (how: Checked['how']) => void] {
  const { drafts } = driver.phone;
  const [checked, setChecked] = useState<Checked | null | undefined>(undefined);
  useEffect(() => {
    void drafts.read<Checked>(`van:${round.id}`).then(setChecked);
  }, [drafts, round.id]);
  return [
    checked,
    (how) => {
      const next = { how, at: Date.now() };
      setChecked(next);
      void drafts.write(`van:${round.id}`, next);
    },
  ];
}
const vanSub = (van: Van | null): string => (van === null ? '' : [van.name, van.plate].filter(Boolean).join(' · '));
const vanName = (t: StepProps['t'], van: Van | null): string => (van === null || van.name === '' ? t('myRound.van.this', 'This van') : van.name);

/** A fault this phone has written down and Adminium has not answered for yet. */
function unsentFault({ driver, round }: StepProps): { text: string; mustStop: boolean; at: number; sent: boolean } | null {
  const line = [...driver.phone.lines].reverse().find((one) => one.kind === 'fault' && one.state !== 'refused' && one.op.type === 'create' && String(one.op.values['vehicle_id']) === round.vanId);
  if (line === undefined || line.op.type !== 'create') return null;
  return { text: String(line.op.values['text']), mustStop: line.op.values['stops_use'] === true, at: Date.parse(line.madeAt), sent: line.state === 'sent' };
}
export function barOf(props: StepProps): { fault: Pick<VanFault, 'text' | 'since'> | null; told: boolean } | null {
  const { driver, round } = props;
  const van = driver.van(round.vanId);
  const said = unsentFault(props);
  const known = driver.faultsOf(round.vanId);
  // The one just written counts until its row is among those Adminium gave.
  if (said !== null && said.mustStop && !known.some((one) => one.text === said.text)) return { fault: { text: said.text, since: said.at }, told: said.sent };
  const open = known.find((one) => one.mustStop && !one.fixed);
  // The faults themselves come first: the van's own mark is worked out from them, and a page hears of that a moment later.
  if (open !== undefined) return { fault: open, told: true };
  return van?.barred === true && known.length === 0 ? { fault: null, told: true } : null;
}

export function CheckVan(props: StepProps): ReactNode {
  const { t, driver, round, over } = props;
  const go = useNavigate();
  const { locale, now } = driver;
  const van = driver.van(round.vanId);
  const [ticks, setTicks] = useState<readonly string[]>([]);
  const [, say] = useChecked(props);
  const bar = barOf(props);
  const wasBarred = useRef(false);
  if (bar !== null) wasBarred.current = true;
  const frame = { t, driver, title: t('myRound.van.check', 'Check the van'), sub: vanSub(van), back: to.round(round.id), over };
  const on = (how: Checked['how']): void => {
    say(how);
    void go({ to: to.start(round.id) });
  };
  const known = driver.faultsOf(round.vanId);
  const since = (at: number | null): string => (at === null ? '' : todayOf(at) === todayOf(now) ? clockOf(at, locale) : dayOf(todayOf(at), locale));

  if (bar !== null) {
    return (
      <Screen
        {...frame}
        foot={
          <>
            <CallOffice t={t} driver={driver} look={bar.told ? 'w' : 'p w'} />
            <Press look="w" icon="truck" off onClick={() => undefined}>
              {t('myRound.start', 'Start round')}
            </Press>
          </>
        }
      >
        <Refuse title={t('myRound.van.barred', '{van} must not drive.', { van: vanName(t, van) })}>
          {bar.fault === null ? null : (
            <>
              <br />
              <Own>{bar.fault.text}</Own>
              {bar.fault.since === null ? null : <> · {since(bar.fault.since)}</>}
            </>
          )}
        </Refuse>
        <div>
          <h2 className="drv-big">{bar.told ? t('myRound.van.told', 'The office has been told') : t('myRound.van.untold', 'The office does not know yet')}</h2>
          <p style={{ marginTop: 8 }}>{bar.told ? t('myRound.van.wait', 'Wait for the answer. It comes to this page.') : t('myRound.van.callNow', 'There is no connection. Please call the office now.')}</p>
        </div>
      </Screen>
    );
  }
  const answered = wasBarred.current ? known.find((one) => one.mustStop && one.fixed) : undefined;
  const open = known.filter((one) => !one.fixed).slice(0, 4);
  const rows = [
    { id: 'lights', icon: 'lightbulb', label: t('myRound.van.lights', 'Lights') },
    { id: 'tyres', icon: 'circle-dot', label: t('myRound.van.tyres', 'Tyres') },
    { id: 'load', icon: 'package-check', label: t('myRound.van.load', 'Load is tied down') },
  ];
  return (
    <Screen
      {...frame}
      foot={
        <>
          <Press look="p w h" icon="check-check" size={28} onClick={() => on('fine')}>
            {t('myRound.van.fine', 'All fine')}
          </Press>
          <div className="drv-two">
            <Press look="s" icon="wrench" size={20} off={van === null} onClick={() => void go({ to: to.fault(round.id) })}>
              {t('myRound.fault.title', 'Report a fault')}
            </Press>
            <Press onClick={() => on('skipped')}>{t('myRound.van.skip', 'Skip')}</Press>
          </div>
        </>
      }
    >
      {answered === undefined ? null : (
        <Say icon="message-square-text" title={answered.answerBy === '' ? t('myRound.van.mayAgain', 'The van may drive again.') : t('myRound.van.mayAgainBy', '{name}: the van may drive again.', { name: answered.answerBy })}>
          <Own>{answered.answer}</Own>
        </Say>
      )}
      <h2 className="drv-big">{t('myRound.van.three', 'Three things to look at')}</h2>
      <div className="drv-col">
        {rows.map((row) => (
          <Tick key={row.id} icon={row.icon} on={ticks.includes(row.id)} onChange={(is) => setTicks(is ? [...ticks, row.id] : ticks.filter((one) => one !== row.id))}>
            {row.label}
          </Tick>
        ))}
      </div>
      {open.map((one) => (
        <Say key={one.id} tone="warn" icon="wrench" title={t('myRound.van.known', 'Known: {fault}.', { fault: one.text })}>
          {one.since === null ? null : `${t('myRound.van.since', 'Since {when}.', { when: since(one.since) })} `}
          {t('myRound.van.may', 'The van may drive.')}
        </Say>
      ))}
    </Screen>
  );
}

export function ReportFault(props: StepProps): ReactNode {
  const { t, driver, round, over } = props;
  const go = useNavigate();
  const van = driver.van(round.vanId);
  const [text, setText] = useState('');
  const [may, setMay] = useState<'may' | 'not' | null>(null);
  const [asked, setAsked] = useState(false);
  const [photo, setPhoto] = useState<Blob | null | 'bad'>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const busy = useRef(false);
  const report = async (): Promise<void> => {
    setAsked(true);
    if (text.trim() === '' || may === null || van === null || busy.current) return;
    busy.current = true;
    const held = photo instanceof Blob ? await driver.phone.hold('vehicle_faults', 'photo', photo) : null;
    await driver.phone.say(acts.faultOf(round.id, { vanId: van.id, text, mustStop: may === 'not', photo: held }, t('myRound.fault.said', 'Fault: {text}', { text: text.trim() })));
    void go({ to: to.van(round.id), replace: true });
  };
  return (
    <Screen
      t={t}
      driver={driver}
      title={t('myRound.fault.title', 'Report a fault')}
      sub={vanSub(van)}
      back={to.van(round.id)}
      over={over}
      foot={
        <>
          <p className="drv-mut drv-small">{driver.asOf === null ? t('myRound.fault.atOnce', 'The office is told at once.') : t('myRound.fault.later', 'The office is told as soon as there is a connection.')}</p>
          <Press look="p w" icon="send" onClick={() => void report()}>
            {t('myRound.fault.send', 'Report it')}
          </Press>
        </>
      }
    >
      <Typed label={t('myRound.fault.what', 'What is wrong?')} maxLength={500} value={text} bad={asked && text.trim() === '' ? t('myRound.fault.empty', 'Say what is wrong.') : null} onChange={setText} />
      <Press look="w" icon={photo instanceof Blob ? 'check' : 'camera'} onClick={() => input.current?.click()}>
        {photo instanceof Blob ? t('myRound.fault.photoThere', 'Photo added. Take another') : t('myRound.fault.photo', 'Add a photo')}
      </Press>
      {photo === 'bad' ? <Bad>{t('myRound.photo.bad', 'This picture cannot be read. Take it again.')}</Bad> : null}
      <input ref={input} type="file" accept="image/*" capture="environment" hidden aria-label={t('myRound.fault.photo', 'Add a photo')} onChange={(event) => {
        const file = event.target.files?.[0];
        if (file !== undefined) void shrink(file).then(setPhoto, () => setPhoto('bad'));
        event.target.value = '';
      }} />
      <div className="drv-col" style={{ gap: 10 }}>
        <b style={{ fontSize: '1.1875rem' }}>{t('myRound.fault.may', 'May the van drive?')}</b>
        <Choices label={t('myRound.fault.may', 'May the van drive?')} value={may} options={[{ value: 'may', label: t('myRound.fault.mayDrive', 'It may drive') }, { value: 'not', label: t('myRound.fault.mustNot', 'It must not drive') }]} onPick={setMay} />
        {asked && may === null ? <Bad>{t('myRound.fault.sayWhether', 'Say whether the van may drive.')}</Bad> : null}
      </div>
    </Screen>
  );
}

/** What goes in the van, the last stop first, so that the first one stands at the door of it. */
export function LoadVan(props: StepProps): ReactNode {
  const { t, driver, round, stops, over } = props;
  const go = useNavigate();
  const { drafts } = driver.phone;
  const [loaded, setLoaded] = useState<readonly string[]>([]);
  useEffect(() => {
    void drafts.read<string[]>(`load:${round.id}`).then((found) => (found === null ? undefined : setLoaded(found)));
  }, [drafts, round.id]);
  const list = stops.filter((stop) => !stop.recalled).reverse();
  const count = list.filter((stop) => loaded.includes(stop.id)).length;
  const mark = (id: string, on: boolean): void => {
    const next = on ? [...loaded, id] : loaded.filter((one) => one !== id);
    setLoaded(next);
    void drafts.write(`load:${round.id}`, next);
  };
  return (
    <Screen
      t={t}
      driver={driver}
      title={t('myRound.load.title', 'Load the van')}
      sub={t('myRound.load.count', '{n} of {all} are in', { n: count, all: list.length })}
      back={to.round(round.id)}
      over={over}
      foot={
        <Press look="p w" icon="arrow-right" onClick={() => void go({ to: to.van(round.id) })}>
          {t('myRound.van.check', 'Check the van')}
        </Press>
      }
    >
      <p>{t('myRound.load.order', 'The last stop goes in first. Then the first one stands at the door.')}</p>
      <div className="drv-col">
        {list.map((stop) => (
          <Tick key={stop.id} on={loaded.includes(stop.id)} onChange={(on) => mark(stop.id, on)}>
            <span className="drv-row top" style={{ gap: 12 }}>
              <span className="drv-no">{stop.n}</span>
              <span className="drv-grow" style={{ fontSize: '1.0625rem' }}>
                <Own>{stop.name}</Own>
                {stop.reference === '' ? null : (
                  <>
                    {' · '}
                    <N>{stop.reference}</N>
                  </>
                )}
                <span style={{ fontWeight: 400 }}>
                  <Items goods={toHand(stop)} locale={driver.locale} />
                </span>
              </span>
            </span>
          </Tick>
        ))}
      </div>
    </Screen>
  );
}

export function StartRound(props: StepProps): ReactNode {
  const { t, driver, round, stops, over, finished } = props;
  const go = useNavigate();
  const { locale, now, asOf } = driver;
  const [checked] = useChecked(props);
  const busy = useRef(false);
  const van = driver.van(round.vanId);
  const bar = barOf(props);
  const other = driver.rounds.find((one) => one.id !== round.id && one.state === 'out');
  const first = stops.find((stop) => !stop.recalled);
  const mails = driver.shop.tellsLeft ? stops.filter((stop) => stop.hasMail && !stop.recalled).length : 0;
  const amount = stops.length === 1 ? t('myRound.oneStop', '1 stop') : t('myRound.stops', '{n} stops', { n: stops.length });
  const frame = { t, driver, title: t('myRound.start', 'Start round'), sub: [round.name, van?.name].filter(Boolean).join(' · '), back: to.round(round.id), over };
  const start = (): void => {
    if (busy.current) return;
    busy.current = true;
    void driver.phone.say(acts.startRound(round, Date.now(), t('myRound.said.start', 'Round started'))).then((line) => finished(line, null));
  };
  const off = (
    <Press look="w" icon="truck" off onClick={() => undefined}>
      {t('myRound.start', 'Start round')}
    </Press>
  );

  if (other !== undefined) {
    const left = driver.stopsOf(other.id).filter((stop) => stop.now === 'open' || stop.now === 'way').length;
    return (
      <Screen
        {...frame}
        foot={
          <>
            <Press look="p w" icon="arrow-right" onClick={() => void go({ to: to.round(other.id) })}>
              {t('myRound.start.goTo', 'Go to {round}', { round: other.name })}
            </Press>
            {off}
          </>
        }
      >
        <Refuse title={t('myRound.start.first', 'Finish {round} first.', { round: other.name })}>{left === 0 ? null : left === 1 ? t('myRound.start.openOne', '1 stop is still open there.') : t('myRound.start.open', '{n} stops are still open there.', { n: left })}</Refuse>
        <div>
          <h2 className="drv-count">{amount}</h2>
          <p style={{ marginTop: 4 }}>{startsWords(t, round, now, locale)}</p>
        </div>
      </Screen>
    );
  }
  return (
    <Screen
      {...frame}
      foot={
        bar !== null ? (
          <>
            <p>{t('myRound.start.which', 'The office says which van you take.')}</p>
            <CallOffice t={t} driver={driver} look="p w" />
            {off}
          </>
        ) : (
          <>
            {mails === 0 ? null : <p style={{ lineHeight: 1.35 }}>{asOf !== null ? t('myRound.start.mailsLater', 'Customers with a mail address ({n}) get the message once there is a connection.', { n: mails }) : t('myRound.start.mails', 'Customers with a mail address ({n}) get the message that you have left.', { n: mails })}</p>}
            <Press look="p w h" icon="truck" size={28} off={stops.length === 0} onClick={start}>
              {t('myRound.start', 'Start round')}
            </Press>
          </>
        )
      }
    >
      {bar === null ? null : (
        <Refuse title={t('myRound.van.barred', '{van} must not drive.', { van: vanName(t, van) })}>
          <br />
          <Own>{bar.fault?.text ?? ''}</Own>
          <br />
          {bar.told ? t('myRound.office.knows', 'The office knows.') : null}
        </Refuse>
      )}
      <h2 className="drv-count">{amount}</h2>
      {first === undefined ? null : (
        <article className="drv-card" style={{ paddingBottom: 16 }}>
          <div className="drv-row wrap" style={{ marginBottom: 9 }}>
            <span className="drv-no">{first.n}</span>
            <b className="drv-head">{t('myRound.first', 'First')}</b>
            <Window stop={first} locale={locale} />
          </div>
          <p className="drv-b" style={{ fontSize: '1.1875rem', lineHeight: 1.3 }}>
            <Own>{first.name}</Own>
          </p>
          <p className="drv-big">
            <Address stop={first} whole />
          </p>
        </article>
      )}
      {bar !== null || checked === undefined ? null : checked?.how === 'fine' ? (
        <p className="drv-row" style={{ gap: 9 }}>
          <Icon name="circle-check" size={23} className="drv-pos" />
          <span>{t('myRound.van.checked', 'Van checked, {time}. All fine.', { time: clockOf(checked.at, locale) })}</span>
        </p>
      ) : (
        <p className="drv-row wrap" style={{ gap: 9 }}>
          <Icon name="circle-minus" size={23} className="drv-mut" />
          <span>{t('myRound.van.unchecked', 'The van was not checked.')}</span>
          <Press look="q s" onClick={() => void go({ to: to.van(round.id) })}>
            {t('myRound.van.checkIt', 'Check it')}
          </Press>
        </p>
      )}
    </Screen>
  );
}
