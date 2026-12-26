/** Swaps, open shifts people asked for, and shifts somebody wants to give away: what each would mean for the day, and one press for the answer. */
import { useState, type ReactNode } from 'react';

import type { Warning } from '../../rules/index.ts';
import { HOUR } from '../../shared/time.ts';
import { EmptyState, useLocaleTag, useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { colon, comma, listed, quoted } from '../shared/marks.ts';
import { NoPlace } from '../shared/NoPlace.tsx';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { WEEK } from '../shared/paths.ts';
import { refusal } from '../shared/refusal.ts';
import { firstName, initials } from '../me/frame.tsx';
import type { Request } from '../me/mine.ts';
import { useNow } from '../me/use-me.ts';
import { Meanwhile } from '../week/acts.ts';
import type { SetUp, Shift } from '../week/data.ts';
import { Icon } from '../week/parts.tsx';
import { refusalOf } from '../week/ports.ts';
import { sayIn, span, warningText, type Say } from '../week/say.ts';
import { clockAt, hm } from '../week/when.ts';
import { Answered, approve, finish, Gone, offer, refuse } from './acts.ts';
import { cardsOf, dayOf, exchange, hoursWith, itemsIn, noticeOf, wouldBreak, type Item, type Loaded } from './data.ts';
import { Look } from './look.tsx';
import { useRequestPorts, useRequests } from './use-requests.ts';

/** A first shift that begins this soon is said on the card. */
const SOON = 3 * HOUR;
/** Of those who could have a shift, as many as fit a glance. The week shows everybody. */
const SHOWN = 4;

/** What was just answered: its card stays where it was, and says what became of it. */
interface Told {
  items: readonly Item[];
  /** Null while it is being saved. */
  yes: boolean | null;
  text: string;
  at: number;
}

export function Requests({ t }: { t: AddOnTranslate }): ReactNode {
  const ports = useRequestPorts();
  const now = useNow(15_000);
  const { setUp, loaded, error, retry, reload } = useRequests(ports, now);
  const locale = useLocaleTag();
  const say = sayIn(t, locale);
  const go = useNavigate();
  const [busy, setBusy] = useState<readonly Item[] | null>(null);
  const [no, setNo] = useState<{ id: string; why: string } | null>(null);
  const [trouble, setTrouble] = useState<{ id: string; title: string; body: string; day: string; place: string } | null>(null);
  const [told, setTold] = useState<readonly Told[]>([]);
  const [said, tell] = useSaid();
  const title = t('requests.title', 'Requests');

  if (setUp !== null && setUp.places.length === 0 && setUp.reader.planner)
    return (
      <PageFrame t={t} title={title} testId="staff-rota-requests">
        <NoPlace t={t} />
      </PageFrame>
    );
  if (setUp !== null && setUp.places.length === 0) return <PageFrame t={t} title={title} testId="staff-rota-requests" refused />;

  const run = async (items: readonly Item[], item: Item, yes: boolean, act: () => Promise<{ told: boolean } | void>, text: string): Promise<void> => {
    if (busy !== null) return;
    setBusy(items);
    setTrouble(null);
    try {
      const done = await act();
      const words = done === undefined || done.told ? text : `${text} ${t('requests.notTold', 'The message to them could not be saved: tell them yourself.')}`;
      setTold((had) => [...had, { items, yes, text: words, at: Date.now() }]);
      setNo(null);
      tell(words);
    } catch (caught) {
      setTrouble({ id: item.request.id, day: item.shift.day, place: item.shift.placeId, ...troubleIn(caught) });
    } finally {
      await reload();
      setBusy(null);
    }
  };
  const troubleIn = (caught: unknown): { title: string; body: string } => {
    const nothing = t('requests.not', 'Not approved.');
    if (caught instanceof Answered) return { title: t('requests.answered', 'Somebody was faster.'), body: t('requests.answeredBody', 'It was answered or taken back a moment ago.') };
    if (caught instanceof Gone) return { title: nothing, body: t('requests.gone', 'The shifts are not whose they were any more. Nothing was changed.') };
    if (caught instanceof Meanwhile) return { title: t('requests.half', 'Look again.'), body: t('requests.meanwhile', 'Somebody changed one of these shifts a moment ago. It now shows how it stands.') };
    return { title: t('requests.notSaved', 'Not saved.'), body: refusal(t, refusalOf(caught)).message };
  };

  const items = setUp === null || loaded === null ? [] : itemsIn(setUp, loaded, now);
  const saved = new Set(told.flatMap((one) => one.items.map((item) => item.request.id)));
  // From the press on the card says that it is being saved: it neither goes nor waits for a second press.
  const shownTold: readonly Told[] = busy === null || busy.some((item) => saved.has(item.request.id)) ? told : [...told, { items: busy, yes: null, text: t('requests.saving', 'Being saved …'), at: now }];
  const answered = new Set(shownTold.flatMap((one) => one.items.map((item) => item.request.id)));
  const cards = cardsOf(items.filter((item) => !answered.has(item.request.id)));
  const waits = cards.filter(([first]) => first!.standing === 'open' || first!.standing === 'unfinished' || first!.standing === 'gone').length;
  const several = (setUp?.places.length ?? 0) > 1;

  const part = { t, say, setUp: setUp!, loaded: loaded!, now, several };
  return (
    <PageFrame t={t} title={title} testId="staff-rota-requests" loading={setUp === null || loaded === null} error={loaded === null ? error : null} onRetry={retry} status={said}>
      <Look />
      <div className="srq">
        <div className="srq-row wrap" style={{ gap: 12 }}>
          <span className="srq-title">{waits === 0 ? t('requests.none', 'Nothing waits for you') : t('requests.wait', '{count, plural, one {1 waits for you} other {# wait for you}}', { count: waits })}</span>
          <span className="srq-row" style={{ gap: 6 }}>
            <Icon name="store" size={16} /> {say.list((setUp?.places ?? []).map((place) => place.name))}
          </span>
        </div>
        {shownTold.map((one) => (
          <Done key={one.items[0]!.request.id} {...part} told={one} />
        ))}
        {cards.length === 0 && shownTold.length === 0 ? (
          <div className="srq-card">
            <EmptyState title={t('requests.empty', 'Nothing to decide.')} body={t('requests.emptyBody', 'Swaps and asked shifts come here when the other person has agreed.')} />
          </div>
        ) : null}
        {cards.map((card) => {
          const item = card[0]!;
          const here = card.find((one) => one.request.id === trouble?.id);
          const problem = here === undefined || trouble === null ? null : (
            <div className="srq-note danger" role="alert">
              <Icon name="circle-x" size={17} />
              <span className="srq-grow">
                <b>{trouble.title}</b> {trouble.body}
              </span>
              <button type="button" className="srq-btn" onClick={() => void go({ to: WEEK, search: { week: trouble.day, place: trouble.place } })}>
                <Icon name="calendar-days" size={16} /> {t('requests.look', 'Look at {day}', { day: say.short(trouble.day) })}
              </button>
            </div>
          );
          const saysNo = (one: Item): ReactNode =>
            no?.id === one.request.id ? (
              <>
                <div className="srq-row wrap" style={{ alignItems: 'flex-end' }}>
                  <label className="srq-field">
                    {t('requests.why', 'Why not? (can stay empty)')}
                    <input autoFocus dir="auto" maxLength={300} value={no.why} onChange={(event) => setNo({ id: no.id, why: event.target.value })} onKeyDown={(event) => (event.key === 'Escape' ? setNo(null) : undefined)} />
                  </label>
                  <button type="button" className="srq-btn" onClick={() => setNo(null)}>{t('requests.back', 'Back')}</button>
                  <button type="button" className="srq-btn main" aria-disabled={busy !== null || undefined} onClick={() => void run([one], one, false, () => refuse(ports, one.request, no.why), one.request.kind === 'swap' ? t('requests.no.both', 'Both read this on their phone. The shifts stay as they were.') : t('requests.no.one', '{name} reads this on their phone. The shift stays as it was.', { name: one.from?.name ?? '' }))}>
                    {t('requests.sayNo', 'Say no')}
                  </button>
                </div>
                <p className="srq-mut">{one.request.kind === 'swap' ? t('requests.bothRead', 'Both read this.') : t('requests.oneReads', '{name} reads this.', { name: one.from?.name ?? '' })}</p>
              </>
            ) : null;
          const noButton = (one: Item): ReactNode => (
            <button type="button" className="srq-btn" onClick={() => (setTrouble(null), setNo({ id: one.request.id, why: '' }))}>
              {t('requests.no', 'No, …')}
            </button>
          );
          const yes = (one: Item, to: string | null, text: string): void =>
            void run(card, one, true, () => (one.standing === 'unfinished' ? finish : approve)(ports, { request: one.request, shift: one.shift, other: one.other, giveTo: to }), text);
          const changed = t('requests.done', 'Both are told. The week is changed.');

          return (
            <article key={item.request.id} className="srq-card" aria-label={kindWord(t, item.request)}>
              <Head {...part} item={item} />
              {item.standing === 'unfinished' ? <Strip tone="warn" icon="hourglass" title={t('requests.unfinished', 'Approved, and the week is not changed yet.')}>{t('requests.unfinishedBody', 'The line broke in between. The shift is still with whoever gave it away.')}</Strip> : null}
              {item.standing !== 'unfinished' && item.shift.startsAt - now < SOON ? <Strip tone="warn" icon="clock" title={t('requests.soon', 'The first shift begins at {time}.', { time: clockAt(item.shift.zone, Math.min(item.shift.startsAt, item.other?.startsAt ?? Infinity)) })}>{t('requests.soonBody', 'If nobody decides until then, it is over.')}</Strip> : null}
              {item.standing === 'gone' ? <Strip icon="info" title={goneText(t, item)}>{t('requests.goneBody', 'There is nothing to approve any more.')}</Strip> : null}

              {item.request.kind === 'swap' ? (
                <div className="srq-pair">
                  <Person {...part} item={item} memberId={item.request.from} gives={item.shift} />
                  <span><Icon name="arrow-right-left" size={24} /></span>
                  <Person {...part} item={item} memberId={item.request.to ?? ''} gives={item.other} />
                </div>
              ) : item.request.kind === 'take' ? (
                <div className="srq-many">
                  {card.map((one) => (
                    <div key={one.request.id} className="srq-box">
                      <Person {...part} item={one} memberId={one.request.from} gives={null} bare />
                      {one.standing !== 'open' && one.standing !== 'unfinished' ? null : no?.id === one.request.id ? null : (
                        <div className="srq-row wrap">
                          <button type="button" className="srq-btn srq-grow" aria-disabled={busy !== null || undefined} onClick={() => yes(one, null, takenText(t, one, card))}>
                            <Icon name="check" size={16} /> {t('requests.give', 'Give it to {name}', { name: one.from?.name ?? '' })}
                          </button>
                          {one.standing === 'open' ? noButton(one) : null}
                        </div>
                      )}
                      {saysNo(one)}
                    </div>
                  ))}
                </div>
              ) : (
                <Drop {...part} item={item} busy={busy !== null} onGive={(to, name) => yes(item, to, t('requests.dropDone', '{name} has it now. Both are told. The week is changed.', { name }))} onOffer={() => void run([item], item, true, () => offer(ports, item), t('requests.offered', 'It is an open shift now. Until somebody gets it, nobody comes.'))} />
              )}
              <Day {...part} shift={item.shift} />
              {item.other !== null && item.other.day !== item.shift.day ? <Day {...part} shift={item.other} /> : null}
              {item.request.note === '' ? null : <p>{t('requests.note', '{name} writes:', { name: item.from?.name ?? '' })} {quoted(t, item.request.note)}</p>}
              {problem}
              {item.request.kind === 'take' ? (item.standing === 'gone' && no === null ? <div className="srq-acts">{noButton(item)}</div> : null) : (saysNo(item) ?? (
                <div className="srq-acts">
                  {item.standing === 'own' ? <Waiting>{decider(t, setUp!, item.shift.placeId)}</Waiting> : null}
                  {item.standing === 'waits' ? <Waiting>{t('requests.waiting', 'Waiting for {name}', { name: firstName(item.to?.name ?? '') })}</Waiting> : null}
                  {item.standing === 'open' || item.standing === 'gone' ? noButton(item) : null}
                  {item.request.kind === 'swap' && (item.standing === 'open' || item.standing === 'unfinished') ? (
                    <button type="button" className="srq-btn main" aria-disabled={busy !== null || undefined} onClick={() => yes(item, null, changed)}>
                      <Icon name="check" size={16} /> {item.standing === 'open' ? t('requests.approve', 'Approve') : t('requests.finish', 'Change the week')}
                    </button>
                  ) : null}
                </div>
              ))}
              {item.request.kind === 'take' && item.standing === 'own' ? <div className="srq-acts"><Waiting>{decider(t, setUp!, item.shift.placeId)}</Waiting></div> : null}
            </article>
          );
        })}
      </div>
    </PageFrame>
  );
}

const kindWord = (t: AddOnTranslate, request: Request): string => (request.kind === 'swap' ? t('requests.kind.swap', 'Swap') : request.kind === 'take' ? t('requests.kind.take', 'Open shift') : t('requests.kind.drop', 'Give away'));
const takenText = (t: AddOnTranslate, one: Item, card: readonly Item[]): string => {
  const others = card.filter((item) => item !== one).map((item) => item.from?.name ?? '').filter((name) => name !== '');
  const has = t('requests.has', '{name} has it. The week is changed.', { name: one.from?.name ?? '' });
  return others.length === 0 ? has : `${has} ${t('requests.others', 'Told to {names}: “This time somebody else has it. Thank you for asking.”', { names: listed(t, others) })}`;
};
const goneText = (t: AddOnTranslate, { request, shift, from, to }: Item): string => {
  if (request.kind === 'take') return t('requests.gone.take', 'Somebody has this shift by now.');
  if (shift.memberId !== request.from || shift.state !== 'assigned') return t('requests.gone.name', '{name} does not have this shift any more.', { name: from?.name ?? '' });
  return t('requests.gone.name', '{name} does not have this shift any more.', { name: to?.name ?? '' });
};
/** Who answers what is about the reader: another lead of the place where there is one, or whoever makes the weeks. */
function decider(t: AddOnTranslate, setUp: SetUp, placeId: string): string {
  const other = setUp.members.find((one) => one.placeId === placeId && one.lead && one.active && one.userId !== null && one.userId !== setUp.reader.userId);
  return other === undefined ? t('requests.own', 'It is about you: somebody else who makes the week decides this.') : t('requests.ownName', '{name} decides this', { name: other.name });
}

interface Part {
  t: AddOnTranslate;
  say: Say;
  setUp: SetUp;
  loaded: Loaded;
  now: number;
  several: boolean;
}

const Waiting = ({ children }: { children: ReactNode }): ReactNode => (
  <span className="srq-row" style={{ minHeight: 36, fontWeight: 600 }}>
    <Icon name="hourglass" size={16} /> <span>{children}</span>
  </span>
);
function Strip({ tone = '', icon, title, children }: { tone?: 'warn' | 'pos' | ''; icon: string; title: string; children: ReactNode }): ReactNode {
  return (
    <div className={`srq-note ${tone}`}>
      <Icon name={icon} size={17} />
      <span className="srq-grow">
        <b>{title}</b> {children}
      </span>
    </div>
  );
}

function Head({ t, say, setUp, several, now, item }: Part & { item: Item }): ReactNode {
  const { request, shift } = item;
  const place = setUp.places.find((one) => one.id === shift.placeId);
  const chip = request.state === 'agreed' ? (['info', 'handshake', t('requests.state.agreed', 'Agreed')] as const) : request.state === 'approved' ? (['pos', 'check', t('requests.state.approved', 'Approved')] as const) : request.kind === 'take' ? (['danger', 'circle-dashed', t('requests.state.open', 'Open')] as const) : (['', 'hourglass', t('requests.state.asked', 'Asked')] as const);
  const asked = when(say, shift.zone, request.askedAt, now);
  return (
    <header className="srq-row wrap" style={{ gap: 10 }}>
      <h2>{kindWord(t, request)}</h2>
      <span className={`srq-chip ${chip[0]}`}>
        <Icon name={chip[1]} size={14} /> {chip[2]}
      </span>
      {several ? <span className="srq-row" style={{ gap: 5 }}><Icon name="store" size={14} /> <bdi>{place?.name}</bdi></span> : null}
      <span className="srq-grow srq-mut srq-when">
        {request.state === 'agreed' && request.agreedAt !== null ? t('requests.agreedAt', '{name} agreed, {when}', { name: firstName(item.to?.name ?? ''), when: when(say, shift.zone, request.agreedAt, now) }) : request.kind === 'swap' ? t('requests.asked', '{name} asked, {when}', { name: firstName(item.from?.name ?? ''), when: asked }) : <ShiftWords t={t} say={say} shift={shift} />}
      </span>
    </header>
  );
}
const when = (say: Say, zone: string, at: number, now: number): string => {
  const day = (moment: number): string => new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(moment);
  return day(at) === day(now) ? clockAt(zone, at) : `${say.short(day(at))} ${clockAt(zone, at)}`;
};
const ShiftWords = ({ t, say, shift }: { t: AddOnTranslate; say: Say; shift: Shift }): ReactNode => (
  <span style={{ color: 'var(--fg)' }}>
    <b>{say.day(shift.day)}</b> <span className="srq-n">{span(shift)}</span>
    {shift.jobName === null ? null : <>{comma(t)}<bdi>{shift.jobName}</bdi></>}
  </span>
);

/** One person of a request: what they give, and what the exchange would break for them. */
function Person({ t, say, setUp, loaded, now, item, memberId, gives, bare }: Part & { item: Item; memberId: string; gives: Shift | null; bare?: boolean }): ReactNode {
  const member = setUp.members.find((one) => one.id === memberId);
  const name = member?.name ?? t('requests.somebody', 'Somebody');
  const breaks = member === undefined || item.standing === 'gone' ? [] : wouldBreak(setUp, loaded, exchange(item.request, loaded.shifts), member.personId, now);
  const hours = bare !== true ? null : hoursWith(setUp, loaded, item.shift, memberId, now);
  const inner = (
    <>
      <div className="srq-row">
        <span className="srq-face" aria-hidden="true">{initials(name)}</span>
        <b className="srq-grow"><bdi>{name}</bdi></b>
        {bare === true ? null : <span className="srq-mut">{t('requests.gives', 'gives')}</span>}
      </div>
      {gives === null ? null : (
        <div className="srq-shift">
          <b>{say.day(gives.day)}</b>
          <br />
          <span className="srq-n">{span(gives)}</span>
          {gives.jobName === null ? null : <>{comma(t)}<bdi>{gives.jobName}</bdi></>}
        </div>
      )}
      {hours === null ? null : (
        <p>{hours.agreed === null ? t('requests.hours', 'That week {a}, then {b}', { a: hm(hours.before), b: hm(hours.after) }) : t('requests.hoursOf', 'That week {a}, then {b} of {c} agreed', { a: hm(hours.before), b: hm(hours.after), c: hm(hours.agreed) })}</p>
      )}
      {item.standing === 'gone' ? null : <Breaks t={t} say={say} setUp={setUp} breaks={breaks} />}
    </>
  );
  return bare === true ? inner : <div className="srq-box">{inner}</div>;
}

function Breaks({ t, say, setUp, breaks }: { t: AddOnTranslate; say: Say; setUp: SetUp; breaks: readonly Warning[] }): ReactNode {
  if (breaks.length === 0)
    return (
      <p>
        {t('requests.breaks', 'Would break:')} <b>{t('requests.nothing', 'Nothing')}</b>
      </p>
    );
  const job = (id: string): string => setUp.jobs.find((one) => one.id === id)?.name ?? '';
  return (
    <div>
      <p>{t('requests.breaks', 'Would break:')}</p>
      <ul className="srq-breaks">
        {breaks.map((one) => (
          <li key={one.key}>
            <Icon name="triangle-alert" size={15} />
            <span>
              <b>{warningText(t, one, job)}</b>{comma(t)}{say.days(one.day, one.until)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Drop({ t, say, setUp, loaded, now, item, busy, onGive, onOffer }: Part & { item: Item; busy: boolean; onGive: (memberId: string, name: string) => void; onOffer: () => void }): ReactNode {
  const could = item.candidates.filter((one) => one.group !== 'cannot').slice(0, SHOWN);
  const acts = item.standing === 'open' || item.standing === 'unfinished';
  return (
    <>
      <p>
        <b><bdi>{item.from?.name}</bdi></b> {t('requests.drop', 'cannot take this shift, and still has it until you give it to somebody.')}
      </p>
      {!acts ? null : (
        <>
          {could.length === 0 ? <p>{t('requests.nobody', 'Nobody at this place could have it without two shifts at once or being away.')}</p> : null}
          <div className="srq-many">
            {could.map((one) => (
              <div key={one.member.id} className="srq-box">
                <div className="srq-row">
                  <span className="srq-face" aria-hidden="true">{initials(one.member.name)}</span>
                  <b className="srq-grow"><bdi>{one.member.name}</bdi></b>
                </div>
                <p>{one.agreed === null ? t('requests.hours', 'That week {a}, then {b}', { a: hm(one.minutes - item.shift.minutes), b: hm(one.minutes) }) : t('requests.hoursOf', 'That week {a}, then {b} of {c} agreed', { a: hm(one.minutes - item.shift.minutes), b: hm(one.minutes), c: hm(one.agreed) })}</p>
                <Breaks t={t} say={say} setUp={setUp} breaks={[...one.warnings, ...noticeOf(setUp, loaded, item.shift, one.member, now)]} />
                <button type="button" className="srq-btn" aria-disabled={busy || undefined} onClick={() => (busy ? undefined : onGive(one.member.id, one.member.name))}>
                  <Icon name="check" size={16} /> {t('requests.give', 'Give it to {name}', { name: one.member.name })}
                </button>
              </div>
            ))}
          </div>
          <div className="srq-row wrap">
            <button type="button" className="srq-btn" aria-disabled={busy || undefined} onClick={() => (busy ? undefined : onOffer())}>
              <Icon name="megaphone" size={16} /> {t('requests.offer', 'Make it an open shift')}
            </button>
            <span className="srq-mut srq-grow">{t('requests.offerBody', 'Then it is nobody’s, and everybody who can do it may ask for it.')}</span>
          </div>
        </>
      )}
    </>
  );
}

/** The day itself: a yes is easier where enough people come. */
function Day({ t, say, setUp, loaded, shift }: Part & { shift: Shift }): ReactNode {
  const day = dayOf(setUp, loaded, shift);
  if (day === null) return null;
  return (
    <p className="srq-mut">
      {say.day(shift.day)}{colon(t)}{t('requests.day.come', '{count, plural, one {1 person is there} other {# people are there}}', { count: day.come })}
      {day.open === 0 ? null : <>{comma(t)}<b style={{ color: 'var(--fg)' }}>{t('requests.day.open', '{count, plural, one {1 shift has nobody} other {# shifts have nobody}}', { count: day.open })}</b></>}
      {day.away.length === 0 ? null : <>{comma(t)}{t('requests.day.away', 'away: {names}', { names: say.list(day.away) })}</>}
    </p>
  );
}

function Done({ t, say, told, now }: Part & { told: Told }): ReactNode {
  const item = told.items[0]!;
  return (
    <article className="srq-card" aria-label={kindWord(t, item.request)} aria-busy={told.yes === null || undefined}>
      <header className="srq-row wrap" style={{ gap: 10 }}>
        <h2>{kindWord(t, item.request)}</h2>
        {told.yes === null ? null : (
          <>
            <span className={`srq-chip ${told.yes ? 'pos' : ''}`}>
              <Icon name={told.yes ? 'check' : 'x'} size={14} /> {told.yes ? t('requests.state.approved', 'Approved') : t('requests.state.refused', 'Refused')}
            </span>
            <span className="srq-grow srq-mut srq-when">
              {t('requests.you', 'You, {when}', { when: when(say, item.shift.zone, told.at, now) })}
            </span>
          </>
        )}
      </header>
      <p>
        <ShiftWords t={t} say={say} shift={item.shift} />
        {item.other === null ? null : <> ⇄ <ShiftWords t={t} say={say} shift={item.other} /></>}
      </p>
      <p role="status">{told.text}</p>
    </article>
  );
}
