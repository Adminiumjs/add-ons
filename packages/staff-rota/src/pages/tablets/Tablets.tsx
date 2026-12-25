/** The tablets at each place, connecting one and ending one, and start codes for people. A PIN itself is never on this page. */
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';

import { Dialog, DialogBody, DialogFooter, DialogHeader, useLocaleTag, useNavigate, useSearch, type AddOnTranslate } from '../shared/host.ts';
import { comma } from '../shared/marks.ts';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { CLEAR_UP, SETTINGS, TABLETS } from '../shared/paths.ts';
import { DOOR_PATH, endTablet, fineAgain, offerTablet, threes, type Code, type PinOf, type Tablet } from '../shared/pin-door.ts';
import { refusal } from '../shared/refusal.ts';
import { HoursLook } from '../hours/look.tsx';
import { Btn, Num } from '../hours/parts.tsx';
import { said } from '../hours/use-ports.ts';
import { SetupLook } from '../setup/look.tsx';
import { Chip, Field } from '../setup/parts.tsx';
import { yes } from '../setup/crew.ts';
import { Look } from '../week/look.tsx';
import { Banner, Face, Icon, useWidth } from '../week/parts.tsx';
import { clockAt } from '../week/when.ts';
import { refusalOf } from '../week/ports.ts';
import { sayIn } from '../week/say.ts';
import { dayAt } from '../../shared/time.ts';
import { NewCode, SeveralCodes } from './Codes.tsx';
import { Slips, type Slip } from './Slips.tsx';
import { useTablets } from './use-tablets.ts';

/** A tablet that is on is heard every few minutes; after this long it is off, or out of the Wi-Fi. */
const SILENT = 3 * 3_600_000;

type Asking = { kind: 'end'; tablet: Tablet } | { kind: 'code'; person: PinOf } | { kind: 'several' };

export function Tablets({ t }: { t: AddOnTranslate }): ReactNode {
  const go = useNavigate();
  const search = useSearch({ strict: false });
  const locale = useLocaleTag();
  const say = sayIn(t, locale);
  const [spoken, speak] = useSaid();
  const [measure, width] = useWidth();
  const [offered, setOffered] = useState<(Code & { id: string }) | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [slips, setSlips] = useState<readonly Slip[] | null>(null);
  const [fine, setFine] = useState<{ id: string; at: number; counted: number; left: number } | null>(null);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const asked = typeof search['place'] === 'string' || typeof search['place'] === 'number' ? String(search['place']) : null;
  const read = useTablets(asked, offered !== null);
  const { setUp, reload } = read;
  const place = setUp?.places.find((one) => one.id === asked) ?? setUp?.places[0];
  const planner = setUp?.reader.planner === true;

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), offered === null ? 30_000 : 1_000);
    return () => clearInterval(timer);
  }, [offered]);
  const paired = offered === null ? undefined : read.tablets?.tablets.find((one) => one.id === offered.id && one.state !== 'waiting');
  const placeName = place?.name ?? '';
  useEffect(() => {
    if (paired !== undefined) speak(t('tablets.connected', 'Done. The tablet belongs to {place}.', { place: placeName }));
  }, [paired?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = t('tablets.title', 'Tablets');
  const frame = { t, title, width: 'wide' as const, status: spoken, testId: 'staff-rota-tablets' };
  if (read.error !== null) return <PageFrame {...frame} error={read.error} onRetry={() => void reload()} />;
  if (setUp === null) return <PageFrame {...frame} loading />;
  if (place === undefined) return planner ? <PageFrame {...frame}><Look /><HoursLook /><Banner icon="store" action={<Btn main onClick={() => void go({ to: `${SETTINGS}/first-run` })}>{t('tablets.setUp', 'Set up the rota')}</Btn>}>{t('tablets.noPlace', 'There is no place yet, and a tablet belongs to one.')}</Banner></PageFrame> : <PageFrame {...frame} refused />;
  if (!read.noDoor && read.tablets === null) return <PageFrame {...frame} loading />;

  const moment = (at: number): string => say.moment(place.zone, at, dayAt(place.zone, at) ?? '');
  const today = dayAt(place.zone, now);
  /** Today only the time, else the day too. */
  const lately = (at: number): string => (dayAt(place.zone, at) === today ? clockAt(place.zone, at) : moment(at));
  const wrong = (caught: unknown): string => refusal(t, refusalOf(caught)).message;
  const act = async (what: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setTrouble(null);
    try {
      await what();
    } catch (caught) {
      setTrouble(wrong(caught));
    }
    await reload();
    setBusy(false);
  };
  const tablets = (read.tablets?.tablets ?? []).filter((one) => one.placeId === place.id);
  const listed = tablets.filter((one) => one.id !== offered?.id || one.state !== 'waiting');
  const people = [...read.pins].sort((a, b) => a.name.localeCompare(b.name));
  const digits = Number(setUp.settings['digits'] ?? 4);
  const names = yes(setUp.settings['tablet_names']);
  const left = offered === null ? 0 : Math.max(0, Math.floor((offered.until - now) / 1000));
  const me = setUp.members.find((one) => one.userId === read.userId)?.name;

  const offer = (event: FormEvent): void => {
    event.preventDefault();
    const label = (naming ?? '').trim();
    if (label === '') return;
    void act(async () => {
      setOffered(await said(() => offerTablet(place.id, label)));
      setNaming(null);
      setNow(Date.now());
    });
  };
  const chip = (one: PinOf): ReactNode =>
    one.state === 'set' ? (
      <Chip icon="check" tone="pos">{t('tablets.pin.set', 'PIN set')}</Chip>
    ) : one.state === 'locked' ? (
      <Chip icon="lock" tone="warn">{t('tablets.pin.locked', 'locked until {time}', { time: lately(one.lockedUntil ?? now) })}</Chip>
    ) : one.state === 'stopped' ? (
      <Chip icon="lock" tone="warn">{t('tablets.pin.stopped', 'locked until a new start code')}</Chip>
    ) : one.state === 'code' ? (
      <Chip icon="key-round">{t('tablets.pin.code', 'start code until {time}', { time: lately(one.codeUntil ?? now) })}</Chip>
    ) : (
      <Chip icon="circle-dashed">{t('tablets.pin.none', 'no PIN yet')}</Chip>
    );
  const from = (one: PinOf): string => (one.lastCode === null ? '' : one.lastCode.by === null ? t('tablets.codeOn', 'start code, {day}', { day: say.day(dayAt(place.zone, one.lastCode.at) ?? '') }) : t('tablets.codeBy', 'start code from {who}, {day}', { who: one.lastCode.by, day: say.day(dayAt(place.zone, one.lastCode.at) ?? '') }));
  const connect = (main: boolean): ReactNode => (
    <Btn main={main} icon="plus" disabled={busy || offered !== null || naming !== null} onClick={() => setNaming(tablets.length === 0 ? t('tablets.label.first', 'Tablet') : t('tablets.label.next', 'Tablet {number}', { number: tablets.length + 1 }))}>
      {t('tablets.connect', 'Connect a tablet')}
    </Btn>
  );

  return (
    <PageFrame {...frame}>
      <Look />
      <HoursLook />
      <SetupLook />
      <div className={`srh srs${width < 620 ? ' small' : width < 1000 ? ' mid' : ''}`} ref={measure}>
        <div className="srh-head">
          <h2>{title}</h2>
          {setUp.places.length > 1 ? (
            <select className="srw-in" style={{ width: 'auto', maxWidth: 220, fontWeight: 600 }} aria-label={t('tablets.place', 'Place')} value={place.id} disabled={offered !== null} onChange={(event) => (setNaming(null), void go({ to: TABLETS, search: { place: event.target.value } }))}>
              {setUp.places.map((one) => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="srs-cell" style={{ fontSize: 17 }}>
              <Icon name="store" size={17} /> <bdi>{place.name}</bdi>
            </span>
          )}
        </div>
        {trouble === null ? null : (
          <Banner tone="danger" icon="triangle-alert" alert>
            {trouble}
          </Banner>
        )}
        {read.noDoor ? (
          <section className="srh-card pad srs-stack srs-mid" style={{ padding: '30px 18px' }} data-part="no-door">
            <Icon name="tablet" size={28} />
            <h3 className="srh-h2">{t('tablets.noDoor', 'A shared tablet is not possible here yet.')}</h3>
            <p className="srh-mut">{t('tablets.noDoor.what', 'It needs a newer Adminium. Until then people clock in on their own phones, and a lead writes down the hours of whoever has no account.')}</p>
          </section>
        ) : (
          <>
            {yes(setUp.settings['tablet']) ? null : (
              <Banner tone="warn" icon="tablet" title={t('tablets.off', 'The shared tablet is switched off.')} {...(planner ? { action: <Btn onClick={() => void go({ to: SETTINGS })}>{t('tablets.settings', 'Settings')}</Btn> } : {})}>
                {planner ? t('tablets.off.planner', 'Nobody can clock in on it until you switch it on in the settings.') : t('tablets.off.lead', 'Nobody can clock in on it until a planner switches it on.')}
              </Banner>
            )}
            <section className="srh-card" data-part="tablets">
              {listed.length === 0 ? (
                offered !== null || naming !== null ? null : (
                  <div className="srs-stack srs-mid" style={{ padding: '30px 18px' }}>
                    <Icon name="tablet" size={28} />
                    <h3 className="srh-h2">{t('tablets.none', 'No tablet here yet.')}</h3>
                    <p className="srh-mut">{t('tablets.none.what', 'Any tablet or old phone with a browser will do.')}</p>
                    {connect(true)}
                  </div>
                )
              ) : (
                listed.map((one, index) => {
                  const silent = one.state !== 'waiting' && one.heardAt !== null && now - one.heardAt > SILENT;
                  const waits = read.waiting.get(one.id) ?? 0;
                  return (
                    <div key={one.id} data-part="tablet" style={index === 0 ? undefined : { borderTop: '1px solid var(--border-strong)' }}>
                      <div className="srh-row" style={{ gap: 14, padding: '16px 18px' }}>
                        <Icon name="tablet" size={24} />
                        <div className="srh-grow" style={{ minWidth: 160 }}>
                          <b>
                            <bdi>{place.name}</bdi>{comma(t)}<bdi>{one.label}</bdi>
                          </b>
                          <p className="srh-mut">{one.state === 'waiting' ? t('tablets.waiting', 'Its six digits were not typed yet.') : silent ? null : one.heardAt === null ? null : t('tablets.heard', 'last heard {time}', { time: lately(one.heardAt) })}</p>
                        </div>
                        <Btn disabled={busy} onClick={() => (one.state === 'waiting' ? void act(() => said(() => endTablet(one.id))) : setAsking({ kind: 'end', tablet: one }))}>
                          {one.state === 'waiting' ? t('tablets.cancel', 'Cancel') : t('tablets.end', 'Disconnect')}
                        </Btn>
                        {index === 0 ? connect(false) : null}
                      </div>
                      {one.state === 'alike' ? (
                        <div style={{ padding: '0 18px 16px' }}>
                          <Banner tone="warn" icon="triangle-alert" title={one.since === null ? t('tablets.alike', 'Many PINs did not fit within an hour.') : t('tablets.alike.since', 'Many PINs did not fit within an hour, {moment}.', { moment: moment(one.since) })}>
                            {t('tablets.alike.what', 'Everybody can go on clocking in, but the tablet tells nobody any more whether a PIN was right.')}
                            {waits === 0 ? null : <p style={{ marginTop: 4 }}>{t('tablets.alike.waits', '{count, plural, one {# tap waits since then.} other {# taps wait since then.}}', { count: waits })}</p>}
                            <div className="srh-row" style={{ marginTop: 10, gap: '8px 14px' }}>
                              <Btn
                                main
                                icon="check"
                                disabled={busy}
                                onClick={() =>
                                  void act(async () => {
                                    const out = await said(() => fineAgain(one.id));
                                    setFine({ id: one.id, at: Date.now(), ...out });
                                    speak(t('tablets.fine.said', 'Fine again.'));
                                  })
                                }
                              >
                                {t('tablets.fine.do', 'It is fine again')}
                              </Btn>
                              <span>{t('tablets.fine.then', 'The right ones then count with their own time. The others wait on “To clear up”.')}</span>
                            </div>
                          </Banner>
                        </div>
                      ) : fine?.id === one.id ? (
                        <div style={{ padding: '0 18px 16px' }}>
                          <Banner tone="pos" icon="check" title={me === undefined ? t('tablets.fine', 'Fine again, {time}.', { time: lately(fine.at) }) : t('tablets.fine.by', 'Fine again, says {who}, {time}.', { who: me, time: lately(fine.at) })} {...(fine.left === 0 ? {} : { action: <Btn icon="list-checks" onClick={() => void go({ to: CLEAR_UP })}>{t('tablets.toClear', '{count} to clear up', { count: fine.left })}</Btn> })}>
                            {t('tablets.fine.counted', '{count, plural, =0 {No tap had to be counted later.} one {# tap counts now with its own time.} other {# taps count now with their own time.}}', { count: fine.counted })}
                          </Banner>
                        </div>
                      ) : silent ? (
                        <div style={{ padding: '0 18px 16px' }}>
                          <Banner tone="warn" icon="wifi-off" title={t('tablets.silent', 'Not heard since {time}.', { time: lately(one.heardAt!) })}>
                            {t('tablets.silent.what', 'Is it on, and near the Wi-Fi? Taps made there are kept and come later.')}
                          </Banner>
                        </div>
                      ) : waits > 0 ? (
                        <div style={{ padding: '0 18px 16px' }}>
                          <Banner icon="list-checks" action={<Btn onClick={() => void go({ to: CLEAR_UP })}>{t('tablets.look', 'Look at them')}</Btn>}>
                            {t('tablets.waits', '{count, plural, one {# tap from here waits for a yes.} other {# taps from here wait for a yes.}}', { count: waits })}
                          </Banner>
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </section>
            {naming === null ? null : (
              <form className="srh-card pad srs-fields" data-part="naming" onSubmit={offer}>
                <Field label={t('tablets.label', 'Where does it stand?')} value={naming} max={64} width={280} focus hint={t('tablets.label.hint', 'So that you can tell two of them apart.')} onChange={setNaming} />
                <div className="srh-row" style={{ marginTop: 22 }}>
                  <button type="submit" className="srw-btn main" disabled={busy || naming.trim() === ''}>
                    {t('tablets.next', 'Next')}
                  </button>
                  <Btn onClick={() => setNaming(null)}>{t('tablets.cancel', 'Cancel')}</Btn>
                </div>
              </form>
            )}
            {offered === null ? null : paired !== undefined ? (
              <Banner tone="pos" icon="check" title={t('tablets.connected', 'Done. The tablet belongs to {place}.', { place: place.name })} action={<Btn onClick={() => setOffered(null)}>{t('tablets.ok', 'All right')}</Btn>}>
                {people.some((one) => one.state === 'none') ? t('tablets.connected.next', 'Now everybody needs a start code to choose a PIN with.') : null}
              </Banner>
            ) : left === 0 ? (
              <Banner tone="warn" icon="clock" title={t('tablets.over', 'These digits are over.')} action={<Btn onClick={() => (setOffered(null), void reload())}>{t('tablets.ok', 'All right')}</Btn>}>
                {t('tablets.over.what', 'They work for ten minutes. Connect the tablet once more to get new ones.')}
              </Banner>
            ) : (
              <section className="srh-card pad srs-connect" data-part="connect">
                <div style={{ textAlign: 'center' }}>
                  <div className="srs-digits" dir="ltr">
                    {threes(offered.code)}
                  </div>
                  <p className="srh-mut">{t('tablets.more', 'for {time} more', { time: `${String(Math.floor(left / 60))}:${String(left % 60).padStart(2, '0')}` })}</p>
                </div>
                <ol>
                  <li>
                    {t('tablets.step.open', 'Open this address on the tablet:')}{' '}
                    <b className="srw-n" dir="ltr" style={{ overflowWrap: 'anywhere' }}>
                      {`${window.location.host}${DOOR_PATH}`}
                    </b>
                  </li>
                  <li>{t('tablets.step.type', 'Type these six digits there.')}</li>
                  <li>{t('tablets.step.done', 'Then it belongs to {place}, and this page says so.', { place: place.name })}</li>
                </ol>
                <Btn
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      await said(() => endTablet(offered.id));
                      setOffered(null);
                    })
                  }
                >
                  {t('tablets.cancel', 'Cancel')}
                </Btn>
              </section>
            )}
            {listed.length === 0 && offered === null ? null : (
              <section className="srh-card" data-part="pins">
                <div className="srh-row" style={{ padding: '14px 18px', gap: 12 }}>
                  <h3 className="srh-h2">{t('tablets.pins', 'PINs')}</h3>
                  <span className="srh-mut srh-grow">{t('tablets.never', 'You never see a PIN.')}</span>
                  {people.length === 0 ? null : (
                    <Btn icon="printer" onClick={() => setAsking({ kind: 'several' })}>
                      {t('tablets.several', 'Slips for several …')}
                    </Btn>
                  )}
                </div>
                {people.length === 0 ? (
                  <p className="srh-mut" style={{ padding: '0 18px 16px' }}>
                    {names ? t('tablets.nobody', 'Nobody works here yet.') : t('tablets.nobody.numbers', 'Nobody here can use it yet: the tablet asks for staff numbers, and nobody has one.')}
                  </p>
                ) : width < 760 ? (
                  people.map((one, index) => (
                    <div key={one.memberId} className="srh-person" data-part="pin" style={{ borderTop: '1px solid var(--border-strong)' }}>
                      <div className="srh-row">
                        <Face name={one.name} index={index} />
                        <b className="srh-grow"><bdi>{one.name}</bdi></b>
                        {chip(one)}
                      </div>
                      <div className="srh-row">
                        <span className="srh-mut srh-grow">{from(one)}</span>
                        <Btn icon="key-round" onClick={() => setAsking({ kind: 'code', person: one })}>
                          {t('tablets.new', 'New start code')}
                        </Btn>
                      </div>
                    </div>
                  ))
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th scope="col">{t('tablets.name', 'Name')}</th>
                        <th scope="col">{t('tablets.pin', 'PIN')}</th>
                        <th scope="col">{t('tablets.last', 'Last start code')}</th>
                        <th scope="col">
                          <span className="sr-only">{t('tablets.new', 'New start code')}</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {people.map((one, index) => (
                        <tr key={one.memberId} data-part="pin">
                          <th scope="row">
                            <span className="srh-row" style={{ flexWrap: 'nowrap', gap: 10 }}>
                              <Face name={one.name} index={index} /> <b><bdi>{one.name}</bdi></b>
                            </span>
                          </th>
                          <td>{chip(one)}</td>
                          <td>{from(one)}</td>
                          <td className="srh-end">
                            <Btn icon="key-round" onClick={() => setAsking({ kind: 'code', person: one })}>
                              {t('tablets.new', 'New start code')}
                            </Btn>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            )}
          </>
        )}
      </div>
      {asking === null ? null : asking.kind === 'code' ? (
        <NewCode t={t} when={moment} wrong={wrong} person={asking.person} onMade={() => void reload()} onPrint={setSlips} onClose={() => setAsking(null)} />
      ) : asking.kind === 'several' ? (
        <SeveralCodes t={t} when={moment} wrong={wrong} people={people} onMade={() => void reload()} onPrint={setSlips} onClose={() => setAsking(null)} />
      ) : (
        <Dialog open size="sm" onOpenChange={(still) => (still ? undefined : setAsking(null))}>
          <DialogHeader title={t('tablets.end.title', 'Disconnect “{label}”?', { label: asking.tablet.label })} closeLabel={t('tablets.close', 'Close')} />
          <DialogBody>
            <div className="srh srs-stack" data-part="end">
              <p>{t('tablets.end.what', 'From that moment it opens nothing. If it is lost or stolen, do it now.')}</p>
              <p>{t('tablets.end.taps', 'Taps it has not sent yet do not come any more: ask the people who worked today. Taps it has sent and that wait stay on “To clear up”, and none counts by itself.')}</p>
              {asking.tablet.heardAt === null ? null : (
                <p className="srh-mut">
                  {t('tablets.end.heard', 'Last heard')} <Num>{lately(asking.tablet.heardAt)}</Num>
                </p>
              )}
            </div>
          </DialogBody>
          <DialogFooter>
            <Btn onClick={() => setAsking(null)}>{t('tablets.cancel', 'Cancel')}</Btn>
            <Btn
              main
              disabled={busy}
              onClick={() => {
                const { tablet } = asking;
                setAsking(null);
                void act(async () => {
                  await said(() => endTablet(tablet.id));
                  speak(t('tablets.end.said', 'Disconnected.'));
                });
              }}
            >
              {t('tablets.end', 'Disconnect')}
            </Btn>
          </DialogFooter>
        </Dialog>
      )}
      {slips === null ? null : <Slips t={t} slips={slips} digits={digits} onDone={() => setSlips(null)} />}
    </PageFrame>
  );
}
