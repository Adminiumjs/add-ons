/** A shift opened from the week: what is new about it, swapping it or giving it away; and how a request stands, with the answer to one. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { addDays, dayAt } from '../../shared/time.ts';
import { useNavigate, type AddOnTranslate } from '../shared/host.ts';
import { comma, quoted } from '../shared/marks.ts';
import { ME, under } from '../shared/paths.ts';
import { useSaid } from '../shared/PageFrame.tsx';
import { useWhere } from '../shared/where.ts';
import { span } from '../week/say.ts';
import { answer, askFor, haveSeen, type Asking } from './acts.ts';
import { Choice, End, Face, firstName, Icon, Notice, Pick, Press, Screen, Tabs, Typed } from './frame.tsx';
import { isMine, waiting, zoneIn, type Shift } from './mine.ts';
import { troubleText } from './OpenShifts.tsx';
import { jobAndPlace, newText, ShiftBig } from './parts.tsx';
import { newKey } from './ports.ts';
import { ask } from './questions.ts';
import { done, goneToAnother, shiftLine, standText, toAnswer, useRequests, type Asked } from './RequestList.tsx';
import { useRows } from './rows.ts';
import { useMe } from './use-me.ts';
import { canDo, trainedIn } from './use-open.ts';
import { AHEAD, useBeside, useShifts } from './use-shifts.ts';

export function Swap({ t }: { t: AddOnTranslate }): ReactNode {
  const [, first = '', second = ''] = useWhere();
  return first === 'request' ? <Standing key={second} t={t} id={second} /> : <OneShift key={first} t={t} shiftId={first} />;
}

interface Offer {
  personId: string;
  name: string;
  shifts: readonly Shift[];
}
/** What colleagues have that the person could take for this shift: at the same place, for their jobs, and nobody would stand at two tills at once. */
export function offersFor(shift: Shift, own: readonly Shift[], others: readonly Shift[], trained: ReadonlyMap<string, ReadonlySet<string>>, nameOf: (personId: string) => string | null, now: number): readonly Offer[] {
  const meets = (a: Shift, b: Shift): boolean => a.startsAt < b.endsAt && b.startsAt < a.endsAt;
  const theirs = new Map<string, Shift[]>();
  for (const one of others) if (one.personId !== null && one.personId !== shift.personId && one.state === 'assigned') theirs.set(one.personId, [...(theirs.get(one.personId) ?? []), one]);
  return [...theirs]
    .flatMap(([personId, all]): Offer[] => {
      const name = nameOf(personId);
      const shifts = all.filter(
        (one) =>
          one.placeId === shift.placeId &&
          one.startsAt > now &&
          canDo(trained, shift.memberId!, one.jobId) &&
          canDo(trained, one.memberId!, shift.jobId) &&
          !own.some((mine) => mine.id !== shift.id && meets(mine, one)) &&
          !all.some((other) => other.id !== one.id && meets(other, shift)),
      );
      return name === null || shifts.length === 0 ? [] : [{ personId, name, shifts: [...shifts].sort((a, b) => a.startsAt - b.startsAt) }];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function OneShift({ t, shiftId }: { t: AddOnTranslate; shiftId: string }): ReactNode {
  const read = useMe(t);
  const { me, now, today, say, placeName, phone, asOf } = read;
  const go = useNavigate();
  const own = useShifts(read);
  const requests = useRequests(read);
  const shift = own.shifts.find((one) => one.id === shiftId);
  const canAsk = shift !== undefined && shift.startsAt > now;
  const beside = useBeside(read, today, addDays(today, AHEAD), me !== null && shift !== undefined);
  const memberIds = useMemo(() => [...new Set([shift?.memberId, ...beside.others.filter((one) => one.placeId === shift?.placeId).map((one) => one.memberId)].filter((one) => one != null))].sort(), [beside.others, shift?.memberId, shift?.placeId]);
  const jobs = useRows('trained-all', memberIds.length === 0 ? null : ask.trained(memberIds));
  const trained = useMemo(() => trainedIn(jobs.rows), [jobs.rows]);
  const [tab, setTab] = useState<'swap' | 'drop'>('swap');
  const [who, setWho] = useState<string | null>(null);
  const [which, setWhich] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const keys = useRef(new Map<string, string>());

  // Opened is seen. What changed stays on the screen until they leave it.
  const change = own.changes.find((one) => one.shiftId === shiftId && one.now !== null);
  const [fresh, setFresh] = useState<string | null>(null);
  const telling = useRef(false);
  useEffect(() => {
    if (change === undefined || telling.current || asOf !== null) return;
    telling.current = true;
    setFresh(newText(t, say, change));
    // What did not go through is new again the next time it is opened.
    haveSeen(phone.ports, change).then(own.refetch, () => undefined);
  }, [change, asOf]);

  const running = requests.all.find((one) => waiting(one.request, now) && (one.request.shiftId === shiftId || one.request.otherId === shiftId));
  const offers = useMemo(() => (shift === undefined ? [] : offersFor(shift, own.shifts, beside.others, trained, beside.nameOf, now)), [shift, own.shifts, beside.others, trained, Math.floor(now / 60_000)]);
  const offer = offers.find((one) => one.personId === who);
  const theirs = offer?.shifts.find((one) => one.id === which) ?? (offer?.shifts.length === 1 ? offer.shifts[0] : undefined);

  const send = (asking: Asking): void => {
    if (busy) return;
    const name = JSON.stringify(asking);
    const key = keys.current.get(name) ?? newKey();
    keys.current.set(name, key);
    setBusy(true);
    setTrouble(null);
    askFor(phone.ports, asking, key).then(
      (row) => {
        requests.refetch();
        void go({ to: under(ME, 'swap', 'request', String(row['id'])), replace: true });
      },
      (caught: unknown) => {
        setBusy(false);
        setTrouble(troubleText(t, caught));
      },
    );
  };

  const foot =
    shift === undefined || !canAsk || running !== undefined || asOf !== null ? null : (
      <div className="srm-tight">
        {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
        {tab === 'swap' ? (
          offers.length === 0 ? null : (
            <Press look="main" icon="send" off={theirs === undefined || busy} onClick={() => send({ kind: 'swap', shiftId, memberId: shift.memberId!, otherId: theirs!.id })}>
              {offer === undefined ? t('me.swap.ask', 'Ask') : t('me.swap.askName', 'Ask {name}', { name: firstName(offer.name) })}
            </Press>
          )
        ) : (
          <Press look="main" icon="megaphone" off={busy} onClick={() => send({ kind: 'drop', shiftId, memberId: shift.memberId!, note })}>
            {t('me.drop.do', 'Ask your lead')}
          </Press>
        )}
      </div>
    );

  return (
    <Screen t={t} title={shift === undefined ? t('me.swap.title', 'Swap') : say.day(shift.day)} read={read} loading={own.loading || requests.loading} error={own.error} onRetry={own.refetch} foot={foot}>
      {shift === undefined ? (
        <End icon="calendar-days" title={t('me.swap.gone', 'This shift is not yours any more.')} />
      ) : (
        <>
          <section className="srm-card" style={{ padding: '14px 16px' }}>
            <ShiftBig t={t} say={say} shift={shift} placeName={placeName} names={beside.names(shift)} size="srm-mid" />
          </section>
          {fresh === null ? null : <Notice icon="calendar-clock" title={fresh} />}
          {running !== undefined ? (
            <Press icon="arrow-right-left" onClick={() => void go({ to: under(ME, 'swap', 'request', running.request.id) })}>{t('me.swap.running', 'See how it stands')}</Press>
          ) : !canAsk ? (
            <p>{t('me.swap.begun', 'This shift has begun. Ask your lead if something changes.')}</p>
          ) : asOf !== null ? (
            <End icon="wifi-off" title={t('me.needsLine', 'Needs a connection')}>{t('me.swap.off', 'You can ask for a swap when the line is back.')}</End>
          ) : (
            <>
              <Tabs label={t('me.swap.how', 'What to do with it')} value={tab} onPick={(to) => (setTab(to), setTrouble(null))} tabs={[{ value: 'swap', label: t('me.swap.title', 'Swap') }, { value: 'drop', label: t('me.drop.title', 'Give it away') }]} />
              {tab === 'drop' ? (
                <>
                  <p>{t('me.drop.body', 'Your lead is asked to give it to somebody else. It stays yours until they do.')}</p>
                  <Typed label={t('me.drop.note', 'A word to your lead (can stay empty)')} value={note} maxLength={300} onChange={setNote} />
                </>
              ) : beside.loading || jobs.loading ? null : offers.length === 0 ? (
                <p>{t('me.swap.nobody', 'Nobody has a shift you could take for this one. You can give it away instead.')}</p>
              ) : (
                <>
                  <section className="srm-stack" style={{ gap: 10 }}>
                    <Step n={1}>{t('me.swap.who', 'With whom?')}</Step>
                    <Choice label={t('me.swap.who', 'With whom?')}>
                      {offers.map((one) => (
                        <Pick key={one.personId} on={one.personId === who} onClick={() => (setWho(one.personId), setWhich(null))}>
                          <Face name={one.name} />
                          <b className="srm-grow"><bdi>{one.name}</bdi></b>
                        </Pick>
                      ))}
                    </Choice>
                  </section>
                  <section className="srm-stack" style={{ gap: 10 }}>
                    <Step n={2}>{offer === undefined ? t('me.swap.which', 'Which one of theirs?') : t('me.swap.whichName', 'Which one of {name}?', { name: firstName(offer.name) })}</Step>
                    {offer === undefined ? (
                      <p className="srm-mut">{t('me.swap.first', 'Choose a person first.')}</p>
                    ) : (
                      <>
                        <Choice label={t('me.swap.which', 'Which one of theirs?')}>
                          {offer.shifts.map((one) => (
                            <Pick key={one.id} on={one.id === theirs?.id} onClick={() => setWhich(one.id)}>
                              <span className="srm-grow">
                                <b>{say.day(one.day)}{comma(t)}<span className="srm-n">{span(one)}</span></b>
                                <span style={{ display: 'block' }}><bdi>{one.jobName}</bdi></span>
                              </span>
                            </Pick>
                          ))}
                        </Choice>
                        <p className="srm-mut">{t('me.swap.jobs', 'Only shifts for your jobs.')}</p>
                      </>
                    )}
                  </section>
                </>
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}

const Step = ({ n, children }: { n: number; children: ReactNode }): ReactNode => (
  <h2 className="srm-row" style={{ gap: 9 }}>
    <span className="srm-no">{n}</span>
    <span>{children}</span>
  </h2>
);

function Standing({ t, id }: { t: AddOnTranslate; id: string }): ReactNode {
  const read = useMe(t);
  const { me, now, today, say, placeName, phone, asOf } = read;
  const go = useNavigate();
  const requests = useRequests(read);
  const people = useRows('people', me === null || me.mine.length === 0 ? null : ask.people());
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<string | null>(null);
  const [why, setWhy] = useState<string | null>(null);
  const [said, tell] = useSaid();
  const one = requests.all.find(({ request }) => request.id === id);

  const move = (asked: Asked, to: 'agreed' | 'refused' | 'withdrawn', words: string): void => {
    if (busy) return;
    setBusy(true);
    setTrouble(null);
    answer(phone.ports, asked.request, to, why ?? '')
      .then(
        () => (setWhy(null), tell(words)),
        (caught: unknown) => setTrouble(troubleText(t, caught)),
      )
      .finally(() => {
        setBusy(false);
        requests.refetch();
      });
  };

  if (one === undefined || me === null)
    return (
      <Screen t={t} title={t('me.swap.title', 'Swap')} read={read} loading={requests.loading} foot={<Press onClick={() => void go({ to: ME })}>{t('me.toShifts', 'To my shifts')}</Press>}>
        <End icon="arrow-right-left" title={t('me.request.none', 'This request is not there any more.')} />
      </Screen>
    );

  const { request, side } = one;
  const mine = (memberId: string | null): boolean => isMine(me, memberId);
  const swapped = done(one, mine);
  // After an approved swap the shifts have changed hands, so the names have too: who gives what is said from before.
  const nameOf = (shift: Shift | null): string | null => (shift?.personId == null ? null : (people.rows.find((row) => String(row['id']) === shift.personId)?.['short_name'] as string | undefined) ?? null);
  const colleague = nameOf([one.shift, one.other].find((shift) => shift != null && !mine(shift.memberId)) ?? null);
  const giver = { from: side === 'from' ? me.name : colleague, to: side === 'to' ? me.name : colleague };
  const gives = (name: string | null): string => (name === null ? t('me.gives.some', 'Your colleague gives') : t('me.gives', '{name} gives', { name: firstName(name) }));
  const open = waiting(request, now);
  const over = request.state === 'over' || (!open && (request.state === 'asked' || request.state === 'agreed'));
  const other = colleague ?? t('me.colleague', 'Your colleague');
  const stay = request.kind === 'swap' ? t('me.bothStay', 'Both shifts stay as they were.') : request.kind === 'drop' ? t('me.oneStays', 'The shift stays yours.') : null;
  const time = (at: number | null): string => (at === null ? '' : say.moment(zoneIn(me), at, dayAt(zoneIn(me), at) ?? today));
  const title = request.kind === 'swap' ? t('me.swap.title', 'Swap') : request.kind === 'drop' ? t('me.drop.title', 'Give it away') : t('me.open.one', 'Open shift');

  const box = (shift: Shift | null, label: string | null): ReactNode =>
    shift === null ? null : (
      <div className="srm-card quiet">
        {label === null ? null : (
          <p className="srm-row" style={{ gap: 9 }}>
            <Face name={label === gives(giver.from) ? (giver.from ?? '?') : (giver.to ?? '?')} />
            <b className="srm-grow">{label}</b>
          </p>
        )}
        <p style={{ fontSize: '1.3125rem', fontWeight: 800, marginTop: label === null ? 0 : 8 }}>
          {say.day(shift.day)}{comma(t)}<span className="srm-n">{span(shift)}</span>
        </p>
        <p>{jobAndPlace(t, shift, placeName)}</p>
      </div>
    );

  const top = ((): ReactNode => {
    if (goneToAnother(one, mine)) return <Notice icon="info" title={t('me.stand.other', 'This time somebody else has it.')}>{t('me.open.thanks', 'Thank you for asking.')}</Notice>;
    if (request.state === 'approved')
      return swapped ? (
        <Notice tone="pos" icon="check" title={standText(t, one, now, mine, colleague)}>{t('me.weekChanged', 'Your week is changed.')}</Notice>
      ) : (
        <Notice icon="hourglass" title={t('me.stand.leadYes', 'Your lead said yes.')}>{t('me.stand.soonBody', 'Your week changes in a moment. Until it shows here, the shifts are as they were.')}</Notice>
      );
    if (request.state === 'refused')
      return (
        <Notice icon="circle-x" title={standText(t, one, now, mine, colleague)}>
          {request.why === '' ? null : <><br />{quoted(t, request.why)}</>}
          <br />
          {stay}
        </Notice>
      );
    if (request.state === 'withdrawn') return <Notice icon="undo-2" title={side === 'from' ? t('me.takenBack', 'Taken back.') : t('me.takenBackBy', '{name} took it back.', { name: other })}>{stay}</Notice>;
    if (over) return <Notice icon="hourglass" title={t('me.over', 'This request is over.')}>{t('me.overBody', 'The first shift has begun and nobody had decided.')} {stay}</Notice>;
    return null;
  })();

  const steps: readonly (readonly [string, 'done' | 'next' | 'no', string])[] =
    request.kind === 'swap'
      ? [
          [side === 'from' ? t('me.step.youAsked', 'You asked') : t('me.step.asked', '{name} asked', { name: firstName(other) }), 'done', time(request.askedAt)],
          request.agreedBy !== null || request.state === 'agreed' || request.state === 'approved'
            ? [side === 'to' ? t('me.step.youAgreed', 'You agreed') : t('me.step.agreed', '{name} agreed', { name: firstName(other) }), 'done', time(request.agreedAt)]
            : [side === 'to' ? t('me.step.youStill', 'You still have to answer') : t('me.step.still', '{name} still has to agree', { name: firstName(other) }), 'next', ''],
          request.state === 'approved' ? [t('me.stand.leadYes', 'Your lead said yes.'), 'done', time(request.answeredAt)] : [t('me.step.leadStill', 'Your lead still has to say yes'), 'next', ''],
        ]
      : [
          [t('me.step.youAsked', 'You asked'), 'done', time(request.askedAt)],
          request.state === 'approved' ? [t('me.stand.leadYes', 'Your lead said yes.'), 'done', time(request.answeredAt)] : [t('me.step.leadStill', 'Your lead still has to say yes'), 'next', ''],
        ];

  const mustAnswer = toAnswer(one, now);
  const foot = ((): ReactNode => {
    if (!open) return null;
    if (asOf !== null) return <p>{t('me.answer.off', 'You can answer when the line is back.')}</p>;
    if (why !== null)
      return (
        <div className="srm-stack">
          <Typed label={t('me.no.why', 'Why not? (can stay empty)')} value={why} maxLength={300} onChange={setWhy} />
          {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
          <Press look="main" off={busy} onClick={() => move(one, 'refused', t('me.stand.youNo', 'You said no.'))}>{t('me.no.say', 'Say no')}</Press>
          <Press look="quiet" onClick={() => setWhy(null)}>{t('me.no.not', 'Not yet')}</Press>
        </div>
      );
    return (
      <div className="srm-stack">
        {trouble === null ? null : <Notice tone="danger" icon="circle-x" title={trouble} />}
        {mustAnswer ? (
          <>
            <Press look="main" icon="check" off={busy} onClick={() => move(one, 'agreed', t('me.agreed', 'You agreed. Your lead decides.'))}>{t('me.agree', 'Agree')}</Press>
            <Press onClick={() => setWhy('')}>{t('me.no', 'No')}</Press>
          </>
        ) : side === 'from' ? (
          <Press icon="undo-2" off={busy} onClick={() => move(one, 'withdrawn', t('me.stand.back', 'You took it back.'))}>{t('me.takeBack', 'Take it back')}</Press>
        ) : (
          <Press onClick={() => setWhy('')}>{t('me.changedMind', 'No after all')}</Press>
        )}
      </div>
    );
  })();

  return (
    <Screen t={t} title={title} read={read} loading={requests.loading} said={said} foot={foot}>
      {mustAnswer ? <p style={{ fontSize: '1.1875rem', fontWeight: 700 }}>{colleague === null ? t('me.asksSwap.some', 'A colleague asks you to swap.') : t('me.asksSwap', '{name} asks you to swap.', { name: colleague })}</p> : null}
      {top}
      {request.kind === 'swap' ? (
        <>
          {box(one.shift, gives(giver.from))}
          <div className="srm-mut" style={{ display: 'flex', justifyContent: 'center', margin: '-6px 0' }}>
            <Icon name="arrow-up-down" size={26} />
          </div>
          {box(one.other, gives(giver.to))}
        </>
      ) : (
        box(one.shift, null)
      )}
      {request.note === '' ? null : <p>{quoted(t, request.note)}</p>}
      {mustAnswer ? <p>{t('me.thenLead', 'Then your lead has to say yes.')}</p> : null}
      {(open && !mustAnswer) || (request.state === 'approved' && !goneToAnother(one, mine)) ? (
        <ol className="srm-card srm-steps" style={{ padding: '8px 16px' }}>
          {steps.map(([text, state, at]) => (
            <li key={text}>
              <span className={`srm-dot ${state === 'done' ? 'done' : ''}`}>{state === 'done' ? <Icon name="check" size={16} /> : null}</span>
              <span className="srm-grow" style={state === 'done' ? { fontWeight: 700 } : {}}>{text}</span>
              {at === '' ? null : <span className="srm-mut">{at}</span>}
            </li>
          ))}
        </ol>
      ) : null}
      {open && side === 'from' && request.kind !== 'take' && one.shift !== null ? <p className="srm-b">{t('me.stillYou', 'Until then you still come to your shift on {shift}.', { shift: shiftLine(say, one.shift) })}</p> : null}
    </Screen>
  );
}
