/** One stop: where it is, what is on it, and all that was said about it. What a customer on the phone asks stands here. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { PageFrame, useSaid } from '../../shared/PageFrame.tsx';
import type { AddOnTranslate } from '../../shared/host.ts';
import { joined } from '../../shared/marks.ts';
import { roundName } from '../../shared/names.ts';
import * as acts from '../common/acts.ts';
import { AnswerBox } from '../common/AnswerBox.tsx';
import { loadStop, type OneStop } from '../common/load.ts';
import { Look } from '../common/look.tsx';
import { Btn, Chip, Dot, Done, Empty, Icon, IconBtn, isTouch, Note, Num, Over, Refused, StopChip, Text, useSize, Waiting } from '../common/parts.tsx';
import { PinBox } from '../common/PinBox.tsx';
import type { Ports } from '../common/ports.ts';
import { inDoubt, inOrder, isOver, lackOf, minutesLate, numbersOf, rides, takesBack, type Shop, type Stop } from '../common/rows.ts';
import { driverName, firstName, lackedWords, nameOf, partWords, useAmounts, useSay, type Say } from '../common/say.ts';
import { addDays, dayAt, momentIn, timeAt } from '../common/time.ts';
import { refusalOf } from '../common/ports.ts';
import { refusedWords, useBusy, useOffice } from '../common/use-office.ts';
import { usePorts } from '../common/use-ports.ts';
import { dayPath, roundPath, useGo } from '../common/where.ts';
import { counted, historyOf, saidWords } from './history.ts';

/** A picture of somebody's door is kept so long, counted from when it came in. */
const PROOF_DAYS = 90;

type Read = { follows: OneStop['follows']; one: OneStop | null };
const load = async (ports: Ports, id: string): Promise<Read> => {
  const one = await loadStop(ports, id);
  return { follows: one?.follows ?? [], one };
};

export function StopScreen({ t, id }: { t: AddOnTranslate; id: string }): ReactNode {
  const say = useSay();
  const go = useGo();
  const ports = usePorts();
  const amounts = useAmounts();
  const [said, tell] = useSaid();
  const [box, size] = useSize();
  const read = useOffice(ports, id, (at) => load(at, id));
  const { shop, data } = read;
  const { busy, trouble, clear, run } = useBusy(t, read);
  const [open, setOpen] = useState<'answer' | 'address' | 'window' | 'pin' | 'forget' | 'cancel' | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [link, setLink] = useState<string | null>(null);
  const [noLink, setNoLink] = useState('');

  const one = data?.one ?? null;
  const stop = one?.stop ?? null;
  const line = one === null ? [] : one.beside.filter(rides).sort(inOrder);
  const number = one?.round == null || stop === null ? undefined : numbersOf(one.round, line).get(stop.id);
  const title = stop === null ? t('stop.title', 'Stop') : number === undefined ? nameOf(t, stop) : t('stop.titled', 'Stop {number}, {name}', { number: say.number(number), name: nameOf(t, stop) });
  const back = one?.round == null ? dayPath() : roundPath(one.round.id);
  const frame = { t, title, status: said, width: 'wide' as const, testId: 'deliveries-stop', backTo: back };
  if (read.error !== null) return <PageFrame {...frame} error={read.error} onRetry={read.retry} />;
  if (data !== null && stop === null) {
    return (
      <PageFrame {...frame}>
        <div className="dvo">
          <Look />
          <section className="dvo-card">
            <Empty icon="map-pin-off" title={t('stop.gone', 'This stop is not there any more.')}>
              {t('stop.gone.body', 'Stops are removed 400 days after they end.')}
            </Empty>
          </section>
        </div>
      </PageFrame>
    );
  }
  if (one === null || stop === null || shop === null) {
    return (
      <PageFrame {...frame}>
        <div ref={box} className="dvo">
          <Look />
          <Waiting label={t('shared.loading', 'Loading')} lines={9} />
        </div>
      </PageFrame>
    );
  }

  const { round } = one;
  const today = dayAt(say.zone, Date.now());
  const history = historyOf(t, say, shop, one);
  const last = counted(one.said);
  const over = isOver(stop);
  const doubted = inDoubt(stop);
  const ended = over || stop.state === 'withdrawn' || stop.state === 'cancelled';
  const driver = round === null ? null : driverName(shop, round.driverId);
  const window = stop.from === null || stop.to === null ? null : say.span(stop.from, stop.to);
  const day = stop.runDay ?? stop.againOn ?? stop.wantedDay;
  const headline =
    over && last !== null
      ? joined(t, stop.part === null ? '' : partWords(t, stop.part), saidWords(t, shop, last, stop.name, say.locale), dayAt(say.zone, last.saidAt) === today ? say.time(last.saidAt) : say.moment(last.saidAt))
      : doubted
        ? t('stop.inDoubt', 'The driver took “handed over” back. Until you say what happened it is not delivered, for the customer either.')
        : ended
          ? ''
        : day === null
          ? t('stop.noDay', 'It has no day yet.')
          : window === null
            ? t('stop.for', 'For {day}', { day: say.day(day) })
            : t('stop.forWindow', 'For {day}, {window}', { day: say.day(day), window });
  const proofs = last === null ? [] : one.proofs.filter((proof) => proof.of === `${last.what} ${last.id}`);
  const anonymous = stop.emptied || (stop.name === '' && stop.line1 === '' && stop.phone === '' && stop.email === '');

  const act = (what: () => Promise<unknown>, words: string): void => {
    setOpen(null);
    void run(async () => {
      await what();
      setDone(words);
      tell(words);
    });
  };
  const copy = (): void =>
    void run(async () => {
      setNoLink('');
      const made = await ports.link(stop.id).catch((caught: unknown) => setNoLink(refusedWords(t, refusalOf(caught))));
      if (made === undefined) return;
      try {
        await navigator.clipboard.writeText(made);
        setDone(t('stop.copied', 'The link is copied.'));
        tell(t('stop.copied', 'The link is copied.'));
      } catch {
        // No clipboard here: the link stands on the page, to be copied by hand.
      }
      setLink(made);
    });
  const row = (label: string, value: ReactNode, action?: ReactNode): ReactNode => (
    <div>
      <dt>{label}</dt>
      <dd className="dvo-any">
        {value}
        {action}
      </dd>
    </div>
  );
  const edit = (label: string, what: 'window' | 'pin'): ReactNode => (
    <button type="button" className="dvo-link" style={{ marginInlineStart: 10 }} disabled={busy} onClick={() => setOpen(what)}>
      {label}
    </button>
  );
  return (
    <PageFrame {...frame}>
      <div ref={box} className={`dvo dvo-${size}${isTouch() ? ' dvo-touch' : ''}`}>
        <Look />
        <div className="dvo-row dvo-wrap">
          <StopChip t={t} state={stop.state} recalled={stop.recalled} />
          <b className="dvo-grow">{headline}</b>
          {stop.state === 'on_way' || (stop.state === 'planned' && round !== null && round.state !== 'planning' && round.state !== 'ready') || (stop.state === 'waiting' && stop.leftRunId !== null) ? (
            <Btn icon="clipboard-check" disabled={busy} onClick={() => setOpen('answer')}>
              {t('stop.enter', 'Enter what happened')}
            </Btn>
          ) : null}
          {stop.restOpen ? (
            <>
              {one.items.some((item) => lackOf(item) > 0) ? (
                <Btn look="p" icon="package" disabled={busy} onClick={() => act(() => acts.bringRest(ports, stop, one.items), t('shared.office.rest.made', 'What lacked is a stop of its own, and waits for a round.'))}>
                  {t('shared.office.rest.bring', 'Bring the rest')}
                </Btn>
              ) : null}
              <Btn icon="check" disabled={busy} onClick={() => act(() => acts.settleRest(ports, stop), t('shared.office.rest.settled', 'Nothing more is brought.'))}>
                {t('shared.office.rest.none', 'Bring nothing more')}
              </Btn>
            </>
          ) : null}
          {doubted ? (
            <>
              <Btn look="p" icon="check" disabled={busy} onClick={() => act(() => acts.wasDelivered(ports, stop), t('stop.saved', 'It is entered.'))}>
                {t('shared.office.was', 'It was delivered')}
              </Btn>
              <Btn icon="clipboard-check" disabled={busy} onClick={() => setOpen('answer')}>
                {t('stop.enter', 'Enter what happened')}
              </Btn>
            </>
          ) : null}
          {round?.state === 'out' && !over && !doubted && !stop.recalled && stop.state !== 'withdrawn' ? (
            <Btn icon="undo-2" disabled={busy} onClick={() => act(() => acts.callBack(ports, [stop], Date.now()), driver === null ? t('stop.calledBack', 'It is called back.') : t('shared.office.doNot', '{name} sees “Do not deliver” as soon as there is a signal.', { name: firstName(driver) }))}>
              {t('stop.callBack', 'Do not deliver it')}
            </Btn>
          ) : null}
          {acts.mayComeOff(stop, round) && stop.state === 'planned' ? (
            <Btn icon="undo-2" disabled={busy} onClick={() => act(() => acts.takeStopsOff(ports, [stop]), t('stop.off', 'It is off its round, and waits again.'))}>
              {t('stop.takeOff', 'Take it off its round')}
            </Btn>
          ) : null}
          {stop.state === 'waiting' ? (
            <>
              <Btn look="p" icon="columns-2" onClick={() => go(dayPath(day ?? undefined))}>
                {t('stop.toDay', 'Put it on a round')}
              </Btn>
              {stop.sourceTable === null ? (
                <Btn icon="ban" disabled={busy} onClick={() => setOpen('cancel')}>
                  {t('stop.cancel', 'Cancel this stop')}
                </Btn>
              ) : null}
            </>
          ) : null}
        </div>
        {trouble === null ? null : (
          <Refused title={trouble.title} action={<IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={clear} />}>
            {trouble.body}
          </Refused>
        )}
        {done === null ? null : (
          <Done action={<IconBtn icon="x" look="g" label={t('shared.office.close', 'Close')} onClick={() => setDone(null)} />}>
            <b>{done}</b>
          </Done>
        )}
        {stop.needsLook ? (
          <Note tone="warn" icon="circle-alert" title={t('stop.look', 'Something of this order could not be read.')}>
            {t('stop.look.body', 'Compare the address and the amount with the order before it goes out.')}
          </Note>
        ) : null}
        {stop.pinWrong && !over ? (
          <Note
            tone="warn"
            icon="map-pin-off"
            title={t('stop.pinWrong', 'The driver says the pin is wrong.')}
            action={
              <Btn icon="map-pin" disabled={busy} onClick={() => setOpen('pin')}>
                {t('stop.setPin', 'Set the pin')}
              </Btn>
            }
          >
            <bdi>{stop.pinNote}</bdi>
          </Note>
        ) : null}
        <div className={`dvo-stopgrid${size === 'mid' ? ' mid' : ''}`}>
          <div className="dvo-col" style={{ gap: 16 }}>
            <section className="dvo-card" style={{ padding: '18px 20px' }} aria-label={t('stop.who', 'Who and where')}>
              <p className="dvo-big dvo-any">
                <bdi>{nameOf(t, stop)}</bdi>
              </p>
              <p className="dvo-any" style={{ fontSize: 15, margin: '2px 0 12px' }}>
                {[stop.line1, stop.line2].filter((words) => words !== '').map((words) => (
                  <span key={words} style={{ display: 'block' }}>
                    <bdi>{words}</bdi>
                  </span>
                ))}
                <bdi>{[stop.postcode, stop.town].filter((words) => words !== '').join(' ')}</bdi>
              </p>
              {anonymous ? null : stop.sourceTable !== null ? (
                <p className="dvo-row dvo-mut" style={{ gap: 8, alignItems: 'flex-start', marginBottom: 12 }}>
                  <Icon name="lock" size={15} />
                  <span>{t('stop.locked', 'The address belongs to the order. Change it there, and it changes here.')}</span>
                </p>
              ) : ended ? null : (
                <p style={{ marginBottom: 12 }}>
                  <Btn icon="pencil" disabled={busy} onClick={() => setOpen('address')}>
                    {t('stop.changeAddress', 'Change the address')}
                  </Btn>
                </p>
              )}
              <dl className="dvo-facts">
                {row(
                  t('stop.window', 'Window'),
                  <>
                    {joined(t, day === null ? t('stop.window.noDay', 'no day yet') : say.day(day), window ?? (day === null ? '' : t('shared.office.noWindow', 'no window')))}
                    {minutesLate(stop) > 0 ? <> <Chip tone="warn" icon="clock">{t('shared.office.comesLate', 'About {count} min late', { count: minutesLate(stop) })}</Chip></> : null}
                  </>,
                  ended ? null : edit(t('stop.change', 'Change'), 'window'),
                )}
                {row(
                  t('stop.round', 'Round'),
                  round === null ? (
                    t('shared.office.stop.waiting', 'Not on a round yet')
                  ) : (
                    <>
                      <a
                        href={roundPath(round.id)}
                        onClick={(event) => {
                          event.preventDefault();
                          go(roundPath(round.id));
                        }}
                      >
                        <bdi>{roundName(t, round)}</bdi>
                      </a>
                      {number === undefined ? null : (
                        <>
                          <Dot />
                          {t('stop.place', 'Stop {number} of {all}', { number: say.number(number), all: say.number(Math.max(number, line.length)) })}
                        </>
                      )}
                    </>
                  ),
                )}
                {row(
                  t('stop.goods', 'Goods'),
                  one.items.length === 0
                    ? stop.parcels === null
                      ? '–'
                      : t('stop.parcels', '{count, plural, one {# parcel} other {# parcels}}', { count: stop.parcels })
                    : one.items.map((item) => (
                        <span key={item.id} style={{ display: 'block', ...(item.gone ? { textDecoration: 'line-through' } : {}) }}>
                          <Num>{say.number(Number(item.quantity))}</Num> {item.unit === '' ? '×' : <bdi>{item.unit}</bdi>} <bdi>{item.name}</bdi>
                          {lackedWords(t, item) === '' ? null : <span className="dvo-in-warn"> {lackedWords(t, item)}</span>}
                        </span>
                      )),
                )}
                {stop.open === null || Number(stop.open) === 0
                  ? null
                  : row(
                      t('stop.open', 'Still to collect'),
                      <>
                        <b>{amounts.of(stop)}</b>
                        <span className="dvo-mut" style={{ display: 'block' }}>
                          {shop.settings.amountShown ? t('stop.open.seen', 'The driver sees it') : t('stop.open.unseen', 'The driver does not see it')}
                        </span>
                      </>,
                    )}
                {row(t('stop.from', 'Comes from'), stop.sourceTable === null ? t('stop.from.typed', 'Typed in: {reference}', { reference: stop.reference }) : t('stop.from.order', 'order {reference}', { reference: stop.reference }))}
                {row(
                  t('stop.phone', 'Phone'),
                  stop.phone === '' ? '–' : (
                    <a href={`tel:${stop.phone.replace(/[^\d+]/g, '')}`}>
                      <bdi dir="ltr">{stop.phone}</bdi>
                    </a>
                  ),
                )}
                {row(t('stop.mail', 'Mail'), stop.email === '' ? t('stop.mail.none', 'None. No messages go out.') : <bdi dir="ltr">{stop.email}</bdi>)}
                {row(t('stop.pin', 'Pin'), stop.place === null ? t('stop.pin.none', 'None yet') : stop.place.by === 'town' ? t('stop.pin.town', 'Only the town') : t('stop.pin.set', 'Set'), ended ? null : edit(stop.place === null ? t('stop.setPin', 'Set the pin') : t('stop.change', 'Change'), 'pin'))}
                {stop.note === '' ? null : row(t('stop.note', 'Note'), <bdi>{stop.note}</bdi>)}
              </dl>
            </section>
            {anonymous ? null : (
              <button type="button" className="dvo-link dvo-row dvo-in-danger" style={{ minHeight: 36, gap: 8, alignSelf: 'flex-start', textDecoration: 'none', color: 'var(--danger)' }} disabled={busy} onClick={() => setOpen('forget')}>
                <Icon name="eraser" />
                <span>{t('stop.forget', 'Remove this person’s details')}</span>
              </button>
            )}
          </div>
          <div className="dvo-col" style={{ gap: 16 }}>
            {anonymous || stop.state === 'cancelled' ? null : (
              <section className="dvo-card" style={{ padding: '18px 20px' }}>
                <h2 className="dvo-h" style={{ marginBottom: 10 }}>
                  {t('stop.page', 'The customer’s page')}
                </h2>
                <div className="dvo-row dvo-wrap">
                  <Btn look="p" icon="copy" disabled={busy} onClick={copy}>
                    {t('stop.copy', 'Copy the link')}
                  </Btn>
                  {stop.email === '' || stop.releasedAt === null || ended || !shop.settings.tellPlanned ? null : (
                    <Btn icon="send" disabled={busy} onClick={() => act(() => acts.tellAgain(ports, stop, Date.now()), t('stop.toldAgain', 'The mail with the day and the link goes out again.'))}>
                      {t('stop.tellAgain', 'Send the link again')}
                    </Btn>
                  )}
                </div>
                {noLink === '' ? null : (
                  <p role="alert" className="dvo-in-warn" style={{ marginTop: 10 }}>
                    <b>{t('stop.noLink', 'There is no link.')}</b> {noLink}
                  </p>
                )}
                {link === null ? null : <input className="dvo-in dvo-n" style={{ marginTop: 10 }} readOnly value={link} aria-label={t('stop.link', 'The link')} onFocus={(event) => event.target.select()} />}
              </section>
            )}
            <section className="dvo-card" style={{ padding: '18px 20px 8px' }}>
              <div className="dvo-row" style={{ paddingBottom: 12 }}>
                <h2 className="dvo-h dvo-grow">{t('stop.happened', 'What happened')}</h2>
                <span className="dvo-mut">{t('stop.newest', 'newest first')}</span>
              </div>
              <ol>
                {history.map((event, at) => {
                  const on = dayAt(say.zone, event.at);
                  const shownDay = at === 0 ? on !== today : on !== dayAt(say.zone, history[at - 1]!.at);
                  return (
                    <li key={event.key} className="dvo-event" data-event={event.key}>
                      <span>
                        <Num strong>{say.time(event.at)}</Num>
                        {shownDay ? <span className="dvo-mut dvo-small" style={{ display: 'block' }}>{say.day(on)}</span> : null}
                      </span>
                      <span className={event.tone === 'neutral' ? 'dvo-sub' : `dvo-in-${event.tone}`} style={{ marginTop: 1 }}>
                        <Icon name={event.icon} size={18} />
                      </span>
                      <div className="dvo-any">
                        <span style={event.strong ? { fontWeight: 700, fontSize: 15 } : { fontWeight: 500 }}>{event.gone ? <s>{event.words}</s> : event.words}</span>
                        {event.sub === '' ? null : (
                          <span className="dvo-mut" style={{ display: 'block' }}>
                            {event.sub}
                          </span>
                        )}
                        {event.strong && !anonymous ? (
                          <div style={{ marginTop: 9 }}>
                            <Btn icon="pencil" disabled={busy} onClick={() => setOpen('answer')}>
                              {stop.state === 'failed' ? t('stop.correct.failed', 'Correct what was said') : t('stop.correct', 'Correct the hand-over')}
                            </Btn>
                          </div>
                        ) : null}
                        {event.late?.open === true && !(doubted && takesBack(event.late)) ? (
                          <div className="dvo-row dvo-wrap" style={{ marginTop: 9 }}>
                            {event.late.kind === 'handover' || (event.late.kind === 'try' && over && !takesBack(event.late) && acts.reasonIn(shop, event.late) !== null) ? (
                              <Btn disabled={busy} onClick={() => act(() => acts.believe(ports, shop, event.late!, stop, true), t('stop.countedInstead', 'This one counts now.'))}>
                                {over ? t('stop.countInstead', 'Count this one instead') : t('stop.count', 'Count it')}
                              </Btn>
                            ) : null}
                            <Btn disabled={busy} onClick={() => act(() => acts.seen(ports, event.late!), t('stop.leftAsIs', 'It stays as it is.'))}>
                              {t('stop.leave', 'Do not count it')}
                            </Btn>
                          </div>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
            {last === null || !over ? null : <ProofCard t={t} say={say} stop={stop} shop={shop} last={last} proofs={proofs} />}
          </div>
        </div>
        {open === 'answer' ? (
          <AnswerBox
            t={t}
            say={say}
            shop={shop}
            stop={stop}
            title={over ? t('stop.correct.title', 'Correct what was said') : t('stop.enter', 'Enter what happened')}
            day={last === null || !over ? (round?.day !== undefined && round.day <= today ? round.day : today) : dayAt(say.zone, last.saidAt)}
            at={last === null || !over ? Date.now() : last.saidAt}
            busy={busy}
            onClose={() => setOpen(null)}
            {...(doubted ? { first: 'failed' as const, reason: one.lates.find((late) => late.open && takesBack(late))?.reasonId ?? null } : {})}
            onSave={(given, when) => act(() => (doubted ? acts.answerDoubt(ports, stop, given, when) : acts.answer(ports, stop, one.said, given, when)), t('stop.saved', 'It is entered.'))}
          />
        ) : null}
        {open === 'pin' ? <PinBox t={t} shop={shop} round={round} stop={stop} busy={busy} onClose={() => setOpen(null)} onSave={(where) => act(() => acts.setPin(ports, stop, where), t('stop.pinSaved', 'The pin is kept.'))} /> : null}
        {open === 'address' ? <AddressBox t={t} stop={stop} busy={busy} onClose={() => setOpen(null)} onSave={(next) => act(() => acts.changeAddress(ports, stop, next, Date.now()), t('stop.addressSaved', 'The address is changed.'))} /> : null}
        {open === 'window' ? (
          <WindowBox
            t={t}
            say={say}
            stop={stop}
            day={day ?? addDays(today, 1)}
            fixed={round !== null}
            told={stop.releasedAt !== null && stop.email !== '' && shop.settings.tellPlanned}
            busy={busy}
            onClose={() => setOpen(null)}
            onSave={(next, from, to) =>
              act(async () => {
                if (next !== day) await acts.giveDay(ports, [stop], next, say.zone);
                await acts.changeWindow(ports, stop, from, to, Date.now());
              }, t('stop.windowSaved', 'The window is changed.'))
            }
          />
        ) : null}
        {open === 'forget' || open === 'cancel' ? (
          <Over title={open === 'forget' ? t('stop.forget.title', 'Remove these details?') : t('stop.cancel.title', 'Cancel this stop?')} closeLabel={t('shared.office.close', 'Close')} onClose={() => setOpen(null)}>
            <div className="body">
              <p>
                {open === 'forget'
                  ? stop.sourceTable === null
                    ? t('stop.forget.body', 'Name, address, phone, mail, notes, pictures and signatures of this stop go for good, and what the address book says of this door. What was delivered, and when, stays. This cannot be undone.')
                    : t('stop.forget.bodyOrder', 'Name, address, phone, mail, notes, pictures and signatures of this stop go for good, and what the address book says of this door. What was delivered, and when, stays. The order keeps its own copy. This cannot be undone.')
                  : stop.toldAt !== null && !stop.toldOff && stop.email !== '' && shop.settings.tellPlanned
                    ? t('stop.cancel.told', 'It leaves the list. Its customer was told a day, and gets a mail that nobody comes.')
                    : t('stop.cancel.body', 'It leaves the list. Nobody is told.')}
              </p>
              {open === 'forget' && !ended ? <p className="dvo-in-warn">{t('stop.forget.open', 'It is not delivered yet: without an address nobody can bring it.')}</p> : null}
            </div>
            <footer>
              <Btn onClick={() => setOpen(null)}>{t('shared.office.cancel', 'Go back')}</Btn>
              {open === 'forget' ? (
                <Btn look="d" icon="eraser" disabled={busy} onClick={() => act(() => acts.forget(ports, stop, one), t('stop.forgotten', 'The details are removed.'))}>
                  {t('stop.forget.now', 'Remove them')}
                </Btn>
              ) : (
                <Btn look="d" icon="ban" disabled={busy} onClick={() => act(() => acts.cancelStop(ports, stop), t('stop.cancelled', 'It is cancelled.'))}>
                  {t('stop.cancel', 'Cancel this stop')}
                </Btn>
              )}
            </footer>
          </Over>
        ) : null}
      </div>
    </PageFrame>
  );
}

function ProofCard({ t, say, stop, shop, last, proofs }: { t: AddOnTranslate; say: Say; stop: Stop; shop: Shop; last: NonNullable<ReturnType<typeof counted>>; proofs: OneStop['proofs'] }): ReactNode {
  const name = last.byCustomer ? stop.name : last.toName;
  const wanted = last.kind === 'left' || (last.kind === 'door' && shop.settings.proofDoor === 'signature');
  const letGo = addDays(dayAt(say.zone, last.receivedAt), PROOF_DAYS);
  if (last.what === 'try' && proofs.length === 0) return null;
  return (
    <section className="dvo-card" style={{ padding: '18px 20px' }}>
      <h2 className="dvo-h" style={{ marginBottom: 10 }}>
        {t('stop.proof', 'Proof')}
      </h2>
      {name === '' || last.what === 'try' ? null : (
        <p>
          {t('stop.proof.name', 'The name of the person who took it.')} <b className="dvo-any"><bdi>{name}</bdi></b>
        </p>
      )}
      {proofs.map((proof) => (
        <figure key={proof.id} style={{ margin: '10px 0 0' }}>
          <Picture file={proof.file} label={proof.kind === 'signature' ? t('stop.proof.signature', 'Signature') : t('stop.proof.photo', 'Photo')} gone={t('stop.proof.unread', 'The picture could not be loaded.')} />
          <figcaption style={{ marginTop: 9 }}>
            {proof.kind === 'signature' ? t('stop.proof.signatureOf', 'Signature of {time}, taken by {name}', { time: say.time(proof.saidAt), name: last.byName }) : t('stop.proof.photoOf', 'Photo of {time}, by {name}', { time: say.time(proof.saidAt), name: last.byName })}
            <span className="dvo-mut" style={{ display: 'block' }}>
              {t('stop.proof.until', 'Will be removed on {day}', { day: say.day(addDays(dayAt(say.zone, proof.receivedAt), PROOF_DAYS)) })}
            </span>
          </figcaption>
        </figure>
      ))}
      {proofs.length > 0 ? null : (
        <p className="dvo-mut">
          {last.byOffice
            ? t('stop.proof.office', 'The office entered this. There is no picture.')
            : !wanted
              ? t('stop.proof.nameOnly', 'This shop asks for a name at the door, not for a signature.')
              : letGo < dayAt(say.zone, Date.now())
                ? t('stop.proof.removed', 'Pictures and signatures are removed after {days} days.', { days: say.number(PROOF_DAYS) })
                : t('stop.proof.none', 'No picture came with it. It may still wait on the driver’s phone.')}
        </p>
      )}
    </section>
  );
}
/** Read with the session of whoever looks: the address alone opens nothing. */
function Picture({ file, label, gone }: { file: string; label: string; gone: string }): ReactNode {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [file]);
  if (file === '' || failed) return <p className="dvo-mut">{gone}</p>;
  return <img src={`/api/v1/files/${encodeURIComponent(file)}/content`} alt={label} onError={() => setFailed(true)} style={{ display: 'block', maxWidth: 'min(100%, 420px)', maxHeight: 420, borderRadius: 10, background: 'var(--surface-3)' }} />;
}

type Next = Parameters<typeof acts.changeAddress>[2];
function AddressBox({ t, stop, busy, onSave, onClose }: { t: AddOnTranslate; stop: Stop; busy: boolean; onSave: (next: Next) => void; onClose: () => void }): ReactNode {
  const [next, setNext] = useState<Next>({ name: stop.name, line1: stop.line1, line2: stop.line2, postcode: stop.postcode, town: stop.town, phone: stop.phone, email: stop.email, note: stop.note });
  const set = (key: keyof Next) => (value: string) => setNext((now) => ({ ...now, [key]: value }));
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (next.line1.trim() !== '') onSave(next);
  };
  return (
    <Over title={t('stop.changeAddress', 'Change the address')} closeLabel={t('shared.office.close', 'Close')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          <div className="dvo-two">
            <Text label={t('stop.name', 'Name')} value={next.name} onText={set('name')} maxLength={120} wide autoFocus />
            <Text label={t('stop.street', 'Street and number')} value={next.line1} onText={set('line1')} maxLength={200} wide />
            <Text label={t('stop.line2', 'Floor, entrance, company')} value={next.line2} onText={set('line2')} maxLength={200} wide />
            <Text label={t('stop.postcode', 'Postcode')} value={next.postcode} onText={set('postcode')} maxLength={20} dir="ltr" />
            <Text label={t('stop.town', 'Town')} value={next.town} onText={set('town')} maxLength={120} />
            <Text label={t('stop.phone', 'Phone')} value={next.phone} onText={set('phone')} maxLength={40} inputMode="tel" dir="ltr" />
            <Text label={t('stop.mail', 'Mail')} value={next.email} onText={set('email')} maxLength={254} inputMode="email" dir="ltr" />
            <Text label={t('stop.note.driver', 'Note for the driver')} value={next.note} onText={set('note')} maxLength={500} wide area />
          </div>
          <p className="dvo-mut">{t('stop.address.hint', 'Another street or town needs a new pin. If the round is let out, the driver sees that it changed.')}</p>
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.office.cancel', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy || next.line1.trim() === ''}>
            {t('shared.office.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}

function WindowBox({ t, say, stop, day, fixed, told, busy, onSave, onClose }: { t: AddOnTranslate; say: Say; stop: Stop; day: string; fixed: boolean; told: boolean; busy: boolean; onSave: (day: string, from: number | null, to: number | null) => void; onClose: () => void }): ReactNode {
  const [on, setOn] = useState(day);
  const [from, setFrom] = useState(stop.from === null ? '' : timeAt(say.zone, stop.from));
  const [to, setTo] = useState(stop.to === null ? '' : timeAt(say.zone, stop.to));
  const none = from === '' && to === '';
  const ready = none || (from !== '' && to !== '' && from < to);
  const save = (event: FormEvent): void => {
    event.preventDefault();
    if (ready) onSave(on, none ? null : momentIn(say.zone, on, from), none ? null : momentIn(say.zone, on, to));
  };
  return (
    <Over title={t('stop.window.title', 'Day and window')} closeLabel={t('shared.office.close', 'Close')} onClose={onClose}>
      <form onSubmit={save}>
        <div className="body">
          {fixed ? <p className="dvo-mut">{t('stop.window.fixed', 'The day is the day of its round: {day}.', { day: say.day(day) })}</p> : <Text label={t('stop.window.day', 'Day')} value={on} onText={setOn} type="date" />}
          <div className="dvo-two">
            <Text label={t('stop.window.from', 'From')} value={from} onText={setFrom} type="time" autoFocus />
            <Text label={t('stop.window.to', 'To')} value={to} onText={setTo} type="time" />
          </div>
          {told ? <p>{t('stop.window.told', 'The customer knows the old one, and gets a mail with the new one.')}</p> : null}
        </div>
        <footer>
          <Btn onClick={onClose}>{t('shared.office.cancel', 'Go back')}</Btn>
          <Btn look="p" type="submit" icon="check" disabled={busy || !ready || on === ''}>
            {t('shared.office.save', 'Save')}
          </Btn>
        </footer>
      </form>
    </Over>
  );
}
