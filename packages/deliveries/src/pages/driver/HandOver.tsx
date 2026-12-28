/** Handing over: one press when the customer took it, one more step when somebody else did. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { money, useNavigate } from '../shared/host.ts';
import { bracketed, colon } from '../shared/marks.ts';
import { type Handed, type Lacking } from './acts.ts';
import { clockOf, windowOf } from './clock.ts';
import { Address, amountOf, Chip, Icon, Items, N, Own, Press, Screen, Typed } from './parts.tsx';
import { to } from './paths.ts';
import { blobOf } from './picture.ts';
import { type HandDraft, useSave } from './save.ts';
import { stopTitle, Was, type StepProps } from './Stop.tsx';
import { type Goods, type Stop } from './round.ts';


/** `1 of 6 is missing`, once for each thing that is not whole. */
export function LackWords({ t, goods, lack, locale }: Pick<StepProps, 't'> & { goods: Goods; lack: { amount: number; why: Lacking }; locale: string }): ReactNode {
  const amounts = { n: amountOf(lack.amount, locale), all: amountOf(goods.quantity, locale) };
  return lack.why === 'damaged' ? t('myRound.lack.damaged', '{n} of {all} damaged', amounts) : lack.why === 'notTaken' ? t('myRound.lack.notTaken', '{n} of {all} not taken', amounts) : t('myRound.lack.missing', '{n} of {all} missing', amounts);
}

function Pad({ t, onChange }: Pick<StepProps, 't'> & { onChange: (canvas: HTMLCanvasElement | null) => void }): ReactNode {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    const element = canvas.current;
    if (element === null) return undefined;
    const fit = (): void => {
      const { width, height } = element.getBoundingClientRect();
      const scale = Math.min(2, window.devicePixelRatio || 1);
      if (width === 0 || (element.width === Math.round(width * scale) && element.height === Math.round(height * scale))) return;
      // Turned round while signing: a pad of another shape is a new pad.
      [element.width, element.height] = [Math.round(width * scale), Math.round(height * scale)];
      setBegun(false);
      onChange(null);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const at = (event: React.PointerEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const box = event.currentTarget.getBoundingClientRect();
    return { x: ((event.clientX - box.left) / box.width) * event.currentTarget.width, y: ((event.clientY - box.top) / box.height) * event.currentTarget.height };
  };
  const draw = (event: React.PointerEvent<HTMLCanvasElement>, from: { x: number; y: number }): void => {
    const pen = event.currentTarget.getContext('2d');
    const next = at(event);
    last.current = next;
    if (pen === null) return;
    Object.assign(pen, { lineWidth: event.currentTarget.width / 110, lineCap: 'round', lineJoin: 'round', strokeStyle: '#17171c' });
    pen.beginPath();
    pen.moveTo(from.x, from.y);
    pen.lineTo(next.x, next.y);
    pen.stroke();
  };
  return (
    <div className="drv-sign">
      <i aria-hidden="true" />
      {begun ? null : <span aria-hidden="true">{t('myRound.sign.here', 'Sign here')}</span>}
      <canvas
        ref={canvas}
        aria-label={t('myRound.sign.here', 'Sign here')}
        role="img"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture?.(event.pointerId);
          draw(event, at(event));
          setBegun(true);
          onChange(event.currentTarget);
        }}
        onPointerMove={(event) => (last.current === null || event.buttons === 0 ? undefined : draw(event, last.current))}
        onPointerUp={() => void (last.current = null)}
        onPointerCancel={() => void (last.current = null)}
      />
    </div>
  );
}

export function HandOver(props: StepProps & { stop: Stop }): ReactNode {
  const { t, driver, round, stops, stop, step, over } = props;
  const go = useNavigate();
  const { locale, shop, phone } = driver;
  const save = useSave(props, stop);
  const [draft, setDraft] = useState<HandDraft>({ how: null, lacks: {}, note: '', shortPaid: false });
  const [name, setName] = useState('');
  const [wrong, setWrong] = useState(false);
  const [pad, setPad] = useState<{ canvas: HTMLCanvasElement | null; turn: number }>({ canvas: null, turn: 0 });
  const { drafts } = phone;
  useEffect(() => {
    void drafts.read<HandDraft>(`hand:${stop.id}`).then((found) => (found === null ? undefined : setDraft(found)));
  }, [drafts, stop.id]);
  // What was noted of the money is still true when somebody else took it than was pressed.
  const before = stop.last?.type === 'handover' && stop.last.kind !== 'left' ? stop.last : null;
  const [noted, wasShort] = [before?.note ?? '', before?.shortPaid === true];
  useEffect(() => {
    if (noted !== '' || wasShort) setDraft((had) => (had.note === '' && had.shortPaid !== true ? { ...had, note: noted, shortPaid: wasShort } : had));
  }, [noted, wasShort]);
  const keep = (next: Partial<HandDraft>): void => {
    const all = { ...draft, ...next };
    setDraft(all);
    void drafts.write(`hand:${stop.id}`, all);
  };
  const [part, ...rest] = step;
  const fix = part === 'fix' && stop.now === 'delivered';
  const path = (...more: string[]): string => to.stop(round.id, stop.id, 'hand', ...(fix ? ['fix'] : []), ...more);
  const open = (...more: string[]) => (): void => void go({ to: path(...more) });
  const which = part === 'fix' ? rest[0] : part;
  const lacks = save.lacksOf(draft);
  const lacking = lacks.filter((one) => one.amount > 0);
  const title = stopTitle(t, stop, stops);
  const frame = { t, driver, title, over };

  const nothing = fix ? null : save.nothing(lacks);
  /** Not one thing changed hands: the stop is not delivered, and says why by itself where that is known. */
  const refused = (): void => {
    const reason = nothing?.reason ?? null;
    if (reason !== null && !reason.needsPhoto) return void save.fail(reason.id, draft.note, null);
    void drafts.write(`fail:${stop.id}`, { reason: reason?.id ?? null, note: draft.note }).then(() => go({ to: to.stop(round.id, stop.id, 'fail') }));
  };
  const notAtAll = (
    <Press look="p w hh" icon={nothing?.reason != null && !nothing.reason.needsPhoto ? 'check' : 'arrow-right'} size={28} onClick={refused}>
      {nothing?.reason != null && !nothing.reason.needsPhoto ? t('myRound.nothing.save', 'Save: {reason}', { reason: nothing.reason.name }) : t('myRound.nothing.why', 'Go on: why not?')}
    </Press>
  );

  const took = (how: Handed): void => {
    const all = { ...how, note: draft.note, shortPaid: draft.shortPaid === true };
    if (shop.door === 'signature' && (how.kind === 'door' || how.kind === 'neighbour')) {
      keep({ how: all });
      void go({ to: path('sign') });
    } else void save.hand(all, { lacks });
  };

  if (which === 'neighbour' || which === 'other') {
    const done = (): void => {
      if (name.trim() === '') return setWrong(true);
      took({ kind: which === 'neighbour' ? 'neighbour' : 'door', byCustomer: false, who: name });
    };
    return (
      <Screen {...frame} sub={stop.line1} back={path()}>
        <h2 className="drv-big">{which === 'neighbour' ? t('myRound.neighbour.title', 'Which neighbour?') : t('myRound.other.title', 'Who took it?')}</h2>
        <Typed autoFocus label={t('myRound.name', 'Name')} hint={t('myRound.name.office', 'Only the office sees the name.')} maxLength={120} value={name} bad={wrong && name.trim() === '' ? t('myRound.name.missing', 'Type the name.') : null} onChange={setName} onKeyDown={(event) => (event.key === 'Enter' ? done() : undefined)} />
        <div className="drv-aside">
          <Press onClick={() => void go({ to: path() })}>{t('myRound.backStep', 'Back')}</Press>
          <Press look="p" icon="check" onClick={done}>
            {shop.door === 'signature' ? t('myRound.toSign', 'Now the signature') : t('myRound.save', 'Save')}
          </Press>
        </div>
      </Screen>
    );
  }

  if (which === 'sign' && draft.how !== null) {
    const { how } = draft;
    const sign = async (): Promise<void> => {
      if (pad.canvas === null) return setWrong(true);
      await save.hand(how, { lacks, picture: { kind: 'signature', blob: await blobOf(pad.canvas, 'image/png') } });
    };
    return (
      <Screen {...frame} back={path()}>
        <h2 className="drv-big">{t('myRound.said.took', '{name} took it', { name: how.byCustomer === true ? stop.name : (how.who ?? '') })}</h2>
        <p>{t('myRound.sign.asked', 'This shop asks for a signature.')}</p>
        <Pad key={pad.turn} t={t} onChange={(canvas) => (canvas === pad.canvas ? undefined : setPad({ ...pad, canvas }))} />
        {wrong && pad.canvas === null ? (
          <p role="alert" className="drv-danger drv-b">
            {t('myRound.sign.missing', 'Nobody has signed yet.')}
          </p>
        ) : null}
        <div className="drv-two">
          <Press icon="eraser" onClick={() => setPad({ canvas: null, turn: pad.turn + 1 })}>
            {t('myRound.sign.clear', 'Clear')}
          </Press>
          <Press look="p" icon="check" onClick={() => void sign()}>
            {t('myRound.save', 'Save')}
          </Press>
        </div>
        <Press look="q w" onClick={() => void save.hand({ ...how, noProof: 'cannot_sign' }, { lacks })}>
          {t('myRound.sign.cannot', 'They cannot sign')}
        </Press>
      </Screen>
    );
  }

  if (which === 'note') {
    return (
      <Screen
        {...frame}
        sub={stop.line1}
        back={path()}
        foot={
          <Press look="p w" icon="arrow-right" onClick={() => void go({ to: path() })}>
            {t('myRound.short.next', 'Now: who took it?')}
          </Press>
        }
      >
        {stop.open === null || !shop.amounts ? null : (
          <>
            <p className="drv-big">
              {t('myRound.open', 'Still to collect')}
              {colon(t)}
              <Own>{money(stop.open, locale, stop.currency)}</Own>
            </p>
            <Press look="w" pressed={draft.shortPaid === true} onClick={() => keep({ shortPaid: draft.shortPaid !== true })}>
              {t('shared.door.shortPaid', 'Did not pay all of it')}
            </Press>
            <p className="drv-mut drv-small">{t('myRound.money.how', 'Not enough money? Hand it over and write what was paid, or take it back with Could not deliver.')}</p>
          </>
        )}
        <Typed label={t('myRound.officeNote', 'A note for the office')} maxLength={500} value={draft.note} onChange={(note) => keep({ note })} />
      </Screen>
    );
  }

  if (which === 'short') {
    const set = (goods: Goods, amount: number, why: Lacking): void => keep({ lacks: { ...draft.lacks, [goods.id]: { amount: Math.max(0, Math.min(goods.quantity, amount)), why } } });
    return (
      <Screen
        {...frame}
        sub={stop.line1}
        back={path()}
        foot={
          nothing !== null ? (
            notAtAll
          ) : (
            <Press look="p w" icon="arrow-right" onClick={() => void go({ to: path() })}>
              {t('myRound.short.next', 'Now: who took it?')}
            </Press>
          )
        }
      >
        <h2 className="drv-big">{t('myRound.short.title', 'What is missing or damaged?')}</h2>
        <div>
          {lacks.map(({ goods, amount, why }, at) => (
            <div key={goods.id} role="group" aria-label={goods.name} className={at === 0 ? '' : 'drv-li'} style={{ padding: '12px 0' }}>
              <b>
                <Own>{goods.name}</Own>
              </b>
              {goods.unit === '' ? null : <> <Own>{bracketed(t, goods.unit)}</Own></>}
              <div className="drv-row" style={{ gap: 12, marginTop: 8 }}>
                <Press icon="minus" size={24} label={t('myRound.short.less', 'One less')} off={amount >= goods.quantity} onClick={() => set(goods, amount + 1, why)} />
                <span className="drv-big" style={{ minWidth: 34, textAlign: 'center' }} aria-live="polite">
                  <N>{amountOf(goods.quantity - amount, locale)}</N>
                </span>
                <Press icon="plus" size={24} label={t('myRound.short.more', 'One more')} off={amount <= 0} onClick={() => set(goods, amount - 1, why)} />
                <span className="drv-mut drv-small drv-grow">{t('myRound.short.of', 'handed over, of {all}', { all: amountOf(goods.quantity, locale) })}</span>
              </div>
              <div className="drv-two" style={{ marginTop: 10 }}>
                {(['damaged', 'notTaken'] as const).map((reason) => {
                  const on = amount > 0 && why === reason;
                  return (
                    <Press key={reason} look="s" pressed={on} onClick={() => (on ? set(goods, amount, 'missing') : set(goods, amount === 0 ? Math.min(1, goods.quantity) : amount, reason))}>
                      {reason === 'damaged' ? t('myRound.short.damaged', 'Damaged') : t('myRound.short.notTaken', 'Not wanted')}
                    </Press>
                  );
                })}
              </div>
              {amount === 0 ? null : (
                <p className="drv-warn drv-b" style={{ marginTop: 8 }}>
                  <LackWords t={t} goods={goods} lack={{ amount, why }} locale={locale} />
                </p>
              )}
            </div>
          ))}
        </div>
      </Screen>
    );
  }

  const customer: Handed = { kind: 'door', byCustomer: true };
  const said = fix ? stop.last : null;
  return (
    <Screen {...frame} sub={windowOf(stop.from, stop.to, locale)} back={to.stop(round.id, stop.id)} tight>
      <div className="drv-tall">
        <p className="drv-who">
          <Own>{stop.name}</Own>
        </p>
        <p className="drv-big">
          <Address stop={stop} />
        </p>
      </div>
      {stop.recalled ? (
        <div>
          <Chip tone="solid" icon="octagon-x">
            {t('myRound.recalled.title', 'Do not deliver')}
          </Chip>
          <p className="drv-small" style={{ marginTop: 6 }}>
            {t('myRound.recalled.both', 'Called back at {time}. Say who has it: the office sees both.', { time: stop.changedAt === null ? '' : clockOf(stop.changedAt, locale) })}
          </p>
        </div>
      ) : null}
      <div className="drv-down">
        {fix ? (
          <Was {...props} struck />
        ) : (
          <div className="drv-card flat" style={{ paddingBottom: 6 }}>
            <div className="drv-row base" style={{ justifyContent: 'space-between' }}>
              <h2>{t('myRound.goods.title', 'What to hand over')}</h2>
              {stop.reference === '' ? null : (
                <b style={{ fontSize: '1.125rem' }}>
                  <N>{stop.reference}</N>
                </b>
              )}
            </div>
            <Items t={t} goods={save.goods} locale={locale} />
            {lacking.map((one) => (
              <p key={one.goods.id} className="drv-row drv-warn drv-b" style={{ marginTop: 4 }}>
                <Icon name="circle-alert" size={21} />
                <span>
                  <Own>{one.goods.name}</Own>
                  {colon(t)}
                  <LackWords t={t} goods={one.goods} lack={one} locale={locale} />
                </span>
              </p>
            ))}
            {stop.open === null || !shop.amounts ? null : (
              <p className="drv-b" style={{ marginTop: 6 }}>
                {t('myRound.open', 'Still to collect')}
              {colon(t)}
              <Own>{money(stop.open, locale, stop.currency)}</Own>
              </p>
            )}
            {draft.shortPaid === true ? <p className="drv-warn drv-b">{t('shared.door.shortPaid', 'Did not pay all of it')}</p> : null}
            {draft.note === '' ? null : (
              <p className="drv-row top" style={{ marginTop: 4 }}>
                <Icon name="pencil" size={20} className="drv-mut" />
                <Own>{draft.note}</Own>
              </p>
            )}
            <div className="drv-row wrap" style={{ columnGap: 16, rowGap: 0 }}>
              {save.goods.length === 0 ? null : (
                <Press look="q" onClick={open('short')}>
                  {t('myRound.short.open', 'Something missing or damaged?')}
                </Press>
              )}
              <Press look="q" onClick={open('note')}>
                {stop.open === null || !shop.amounts ? t('myRound.officeNote', 'A note for the office') : t('myRound.money.open', 'Not enough money, or a note')}
              </Press>
            </div>
          </div>
        )}
      </div>
      {nothing !== null ? (
        <div className="drv-col">
          <h2 className="drv-huge">{t('myRound.nothing', 'Nothing is handed over.')}</h2>
          {notAtAll}
        </div>
      ) : (
      <div className="drv-col">
        <h2 className="drv-huge">{fix ? t('myRound.fix.who', 'Who took it instead?') : t('myRound.other.title', 'Who took it?')}</h2>
        {said !== null && said.byCustomer ? null : (
          <Press look="p w hh" icon="check" size={28} onClick={() => took(customer)}>
            {t('myRound.said.took', '{name} took it', { name: stop.name })}
          </Press>
        )}
        <div className="drv-two">
          <Press look="t" onClick={open('neighbour')}>
            {t('myRound.who.neighbour', 'A neighbour')}
          </Press>
          <Press look="t" onClick={open('other')}>
            {t('myRound.who.other', 'Somebody else')}
          </Press>
          <Press look="t" onClick={() => took({ kind: 'counter' })}>
            {t('myRound.who.counter', 'At the counter')}
          </Press>
          <Press look="t" onClick={() => void go({ to: to.stop(round.id, stop.id, 'left') })}>
            {t('myRound.who.left', 'Left somewhere')}
          </Press>
        </div>
        {fix ? (
          <Press
            look="q w"
            icon="undo-2"
            size={20}
            onClick={() => {
              void save.mistake().then(() => go({ to: to.stop(round.id, stop.id), replace: true }));
            }}
          >
            {t('myRound.fix.notAtAll', 'It was pressed by mistake')}
          </Press>
        ) : null}
      </div>
      )}
    </Screen>
  );
}
