/**
 * PUBLISHING. What goes out, person by person; what a rule says, which has to
 * be known first; the gaps; whom paper has to tell. Of a week that is out
 * already: what has changed since, and who has heard of it.
 */
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { useLiveTable, useLocaleTag, useNavigate, useRecords, type AddOnTranslate, type DataError } from '../shared/host.ts';
import { arrow } from '../shared/marks.ts';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { MESSAGES, under, WEEK } from '../shared/paths.ts';
import { dayOfMoment, passWarnings, publishWeek } from './acts.ts';
import { useBusy } from './busy.ts';
import { differencesIn, gapsIn, minutesOf, warningsIn } from './check.ts';
import { weekIn, type SetUp } from './data.ts';
import { Look } from './look.tsx';
import { Paper } from './Paper.tsx';
import { Banner, Face, Gaps, gapsWord, Icon, openWarnings, StateChip, useWidth, Warnings, warningsWord } from './parts.tsx';
import { refusalOf } from './ports.ts';
import { sayIn, span } from './say.ts';
import { usePorts } from './use-ports.ts';
import { useSigned, useWeek } from './use-week.ts';
import { hm } from './when.ts';

export function Publish({ t, weekId }: { t: AddOnTranslate; weekId: string }): ReactNode {
  const ports = usePorts();
  const navigate = useNavigate();
  const say = sayIn(t, useLocaleTag());
  const { signed, error: signedError, again } = useSigned();
  const [said, speak] = useSaid();
  const [measure, width] = useWidth();
  const [where, setWhere] = useState<{ placeId: string; weekOf: string } | null>(null);
  const [failed, setFailed] = useState<DataError | null>(null);
  const [offer, setOffer] = useState(true);
  const [progress, setProgress] = useState<{ done: number; of: number } | null>(null);
  const [paper, setPaper] = useState<{ people?: readonly string[] } | null>(null);
  const [just, setJust] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    let here = true;
    ports.get('weeks', weekId).then(
      (row) => {
        if (!here) return;
        if (row === null) return setFailed({ code: 'NOT_FOUND', message: '' });
        const week = weekIn(row);
        setWhere({ placeId: week.placeId, weekOf: week.weekOf });
      },
      (caught: unknown) => here && setFailed(refusalOf(caught)),
    );
    return () => {
      here = false;
    };
  }, [ports, weekId]);

  const pick = useCallback((setUp: SetUp) => setUp.places.filter((place) => place.id === where?.placeId), [where?.placeId]);
  const read = useWeek(ports, signed?.userId ?? null, pick, where?.weekOf ?? null, where?.placeId ?? '');
  const { setUp, data, error, retry } = read;
  const { busy, trouble, clear, run } = useBusy(t, read);
  const at = data?.weeks[0];
  const warnings = useMemo(() => (setUp === null || data === null || at === undefined ? [] : warningsIn({ setUp, data, at, now })), [setUp, data, at, now]);

  // Whom a mail reaches stands by their address, which only whoever sets up the rota reads. A lead goes by who has an account.
  const planner = setUp?.reader.planner === true;
  const isOut = planner && at?.week !== undefined && at.week !== null && at.week.state !== 'draft';
  const persons = [...new Set((at?.shifts ?? []).flatMap((shift) => setUp?.members.find((member) => member.id === shift.memberId)?.personId ?? []))];
  const contacts = useRecords('person_contact', { filter: [{ column: 'person_id', op: 'in', value: persons }], pageSize: 199, enabled: planner && persons.length > 0 });
  const missed = useRecords('messages', { filter: [{ column: 'week_id', op: 'eq', value: weekId }, { column: 'status', op: 'in', value: ['skipped', 'failed'] }], pageSize: 199, enabled: isOut });
  useLiveTable('messages', { enabled: isOut });

  const title = t('week.title', 'Week');
  const frame = { t, title, width: 'wide' as const, status: said, testId: 'staff-rota-publish' };
  if (signedError !== null) return <PageFrame {...frame} error={signedError} onRetry={again} />;
  if (failed !== null || error !== null) return <PageFrame {...frame} error={failed ?? error} onRetry={retry} />;
  if (setUp !== null && where !== null && !setUp.places.some((place) => place.id === where.placeId)) return <PageFrame {...frame} refused />;
  if (setUp === null || data === null || at === undefined || at.week === null) return <PageFrame {...frame} loading />;

  const { week, place } = at;
  const out = week.state !== 'draft';
  const judged = [{ at, warnings }];
  const waiting = openWarnings(judged);
  const gaps = gapsIn(at);
  const own = setUp.members.filter((member) => member.placeId === place.id);
  const shiftsOf = (memberId: string) => at.shifts.filter((shift) => shift.memberId === memberId && shift.state !== 'cancelled');
  const people = own.filter((member) => shiftsOf(member.id).length > 0);
  const differences = differencesIn(setUp, data, at);
  const changed = own.filter((member) => differences.some((one) => one.memberId === member.id));
  const others = people.filter((member) => !changed.includes(member)).length;
  const paperOnly = (out && !just ? changed : people).filter((member) => member.userId === null);
  const written = new Set(contacts.rows.filter((row) => typeof row['email'] === 'string' && row['email'] !== '').map((row) => String(row['person_id'])));
  const told = people.filter((member) => (planner ? written.has(member.personId) : member.userId !== null)).length;
  const reaches = planner && told === 0 ? t('week.publish.noMail', 'Nobody here has a mail address to get a message.') : t('week.publish.each', '{count, plural, =0 {Nobody here has an account to get a message.} one {# person gets a message.} other {# people get one message each.}}', { count: told });
  const unsent = own.filter((member) => missed.rows.some((row) => String(row['person_id']) === member.personId));
  const face = (memberId: string): number => own.findIndex((member) => member.id === memberId);
  const back = (): void => void navigate({ to: WEEK, search: { week: at.weekOf, place: place.id } });
  const publish = (): void => {
    setJust(false);
    setProgress({ done: 0, of: at.shifts.length });
    void run(async () => {
      await publishWeek(ports, { place, week, shifts: at.shifts, offer, onStep: (done, of) => setProgress({ done, of }) });
      setJust(true);
      speak(t('week.publish.done', 'The week is published.'));
    }).finally(() => setProgress(null));
  };
  const noAccount = (
    <span className="srw-chip">
      <Icon name="printer" size={12} /> {t('week.publish.noAccount', 'No account')}
    </span>
  );

  return (
    <PageFrame {...frame}>
      <Look />
      <div ref={measure} className="srw" aria-busy={busy}>
        <div className="srw-head">
          <button type="button" className="srw-icon" aria-label={t('week.publish.back', 'Back to the week')} onClick={back}>
            <Icon name="arrow-left" />
          </button>
          <h2>{out ? t('week.publish.changes', 'Changes, {week}', { week: say.week(at.weekOf) }) : t('week.publish.week', 'Publish {week}', { week: say.week(at.weekOf) })}</h2>
          <span className="srw-place">
            <Icon name="store" size={15} /> <bdi>{place.name}</bdi>
          </span>
          {out ? <StateChip t={t} state={week.state} /> : null}
        </div>
        {trouble === null ? null : (
          <Banner
            tone="danger"
            icon="circle-x"
            alert
            title={out ? t('week.publish.not', 'Not published again.') : trouble.title}
            action={
              <button type="button" className="srw-do" onClick={clear}>
                {t('week.ok', 'All right')}
              </button>
            }
          >
            {trouble.body} {out ? t('week.publish.kept', 'Nothing of yours is lost: what differs stands here.') : ''}
          </Banner>
        )}
        {just && out ? (
          <Banner tone="pos" icon="check" title={t('week.publish.done', 'The week is published.')}>
            {reaches}
          </Banner>
        ) : null}

        <div className={`srw-two ${width < 760 ? 'one' : ''}`}>
          <section className="srw-card" aria-label={t('week.publish.people', 'People')}>
            <h3 className="srw-pad" style={{ margin: 0 }}>
              {!out ? t('week.publish.new', 'New: the whole week') : changed.length === 0 ? t('week.publish.unchanged', 'No changes since it was published') : t('week.publish.some', '{count} of {of} have changes since it was published', { count: changed.length, of: people.length + changed.filter((member) => shiftsOf(member.id).length === 0).length })}
            </h3>
            <ul className="srw-people">
              {(out ? changed : people).map((member) => (
                <li key={member.id} data-member={member.id}>
                  <Face name={member.name} index={face(member.id)} />
                  <div className="grow">
                    <span className="srw-group">
                      <b><bdi>{member.name}</bdi></b> {member.userId === null ? noAccount : null}
                    </span>
                    {out ? (
                      differences
                        .filter((one) => one.memberId === member.id)
                        .map((one) => {
                          const before = one.before === null ? null : { zone: place.zone, startsAt: one.before.from, endsAt: one.before.to };
                          const day = (moment: number): string => say.day(dayOfMoment(place, moment));
                          return (
                            <div key={`${one.shiftId} ${String(one.after === null)}`} className="srw-sub">
                              {before === null ? t('week.publish.none', 'no shift') : `${day(before.startsAt)} ${span(before)}`}{arrow(t)}<b style={{ color: 'var(--fg)' }}>{one.after === null ? t('week.publish.none', 'no shift') : `${say.day(one.after.day)} ${span(one.after)}`}</b>
                              {one.seen === null ? '' : one.seen ? ` · ${t('week.publish.seen', 'seen')}` : ` · ${t('week.publish.unseen', 'not seen yet')}`}
                            </div>
                          );
                        })
                    ) : (
                      <div className="srw-sub">
                        {shiftsOf(member.id).map((shift, i) => (
                          <span key={shift.id}>
                            {i === 0 ? '' : ' · '}
                            <span className="srw-whole">
                              {say.short(shift.day)} <span className="srw-n">{span(shift)}</span>
                            </span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {out ? null : <span className="end">{t('week.publish.sum', '{count, plural, one {# shift, {hours}} other {# shifts, {hours}}}', { count: shiftsOf(member.id).length, hours: hm(minutesOf(shiftsOf(member.id))) })}</span>}
                </li>
              ))}
              {!out && people.length === 0 ? <li>{t('week.publish.nobody', 'Nobody has a shift in this week yet.')}</li> : null}
              {out ? <li className="srw-sub">{changed.length === 0 ? t('week.publish.same', 'Everything is as it went out.') : t('week.publish.others', '{count, plural, =0 {Nobody else has a shift this week.} one {The other one is not disturbed.} other {The other # are not disturbed.}}', { count: others })}</li> : null}
            </ul>
          </section>

          <div className="srw-stack">
            {warnings.length === 0 ? (
              <div className="srw-card srw-pad srw-row">
                <span style={{ color: 'var(--pos)', display: 'inline-flex' }}>
                  <Icon name="circle-check" />
                </span>
                <b>{t('week.publish.noWarnings', 'No warnings.')}</b>
              </div>
            ) : (
              <section className="srw-card srw-pad" aria-label={t('week.publish.warnings', 'Warnings')}>
                <h3>{warningsWord(t, warnings.length)}</h3>
                <Warnings
                  t={t}
                  say={say}
                  setUp={setUp}
                  judged={judged}
                  onGo={(warning) => {
                    const id = warning.shiftIds.filter((one) => at.shifts.some((shift) => shift.id === one)).at(-1);
                    if (id !== undefined) void navigate({ to: under(WEEK, 'shift', id) });
                  }}
                  onKnow={(_, warning) =>
                    void run(async () => {
                      await passWarnings(ports, week, [warning.key], setUp.reader.userId, Date.now());
                      speak(t('week.said.known', 'Noted'));
                    })
                  }
                />
                {waiting > 0 ? null : (
                  <>
                    <hr className="srw-rule" />
                    <p className="srw-sub" style={{ margin: 0 }}>
                      {t('week.publish.keptWith', 'Kept with the week: the rule, who knew, and the time.')}
                    </p>
                  </>
                )}
              </section>
            )}
            {gaps.length === 0 ? null : (
              <section className="srw-card srw-pad" aria-label={t('week.publish.gaps', 'Gaps')}>
                <h3>{gapsWord(t, gaps.length)}</h3>
                <Gaps t={t} say={say} setUp={setUp} judged={judged} />
                {out ? null : (
                  <label className="srw-check">
                    <input type="checkbox" checked={offer} onChange={(event) => setOffer(event.target.checked)} /> {t('week.publish.offer', 'Leave open and offer them')}
                  </label>
                )}
              </section>
            )}
            {paperOnly.length === 0 ? null : (
              <Banner tone="info" icon="printer" title={t('week.publish.paperOnly', '{count, plural, one {# person has no account.} other {# people have no account.}}', { count: paperOnly.length })}>
                {t('week.publish.printFor', '{count, plural, one {Print the week for {names}} other {Print the weeks for {names}}}', { count: paperOnly.length, names: say.list(paperOnly.map((member) => member.name)) })}
                <div style={{ marginTop: 8 }}>
                  <button type="button" className="srw-btn low" onClick={() => setPaper({ people: paperOnly.map((member) => member.id) })}>
                    <Icon name="printer" size={15} /> {t('week.publish.print', '{count, plural, one {Print # week} other {Print # weeks}}', { count: paperOnly.length })}
                  </button>
                </div>
              </Banner>
            )}
            {unsent.length === 0 ? null : (
              <Banner tone="warn" icon="triangle-alert" title={t('week.unsent', '{count, plural, one {No mail reached # person.} other {No mail reached # people.}}', { count: unsent.length })}>
                {t('week.unsent.who', 'Tell them in another way: {names}', { names: say.list(unsent.map((member) => member.name)) })}
                <div style={{ marginTop: 8 }}>
                  <button type="button" className="srw-btn low" onClick={() => void navigate({ to: MESSAGES })}>
                    {t('week.unsent.all', 'All messages')}
                  </button>
                </div>
              </Banner>
            )}
            {out ? (
              <div className="srw-card srw-pad">
                <p className="srw-sub" style={{ margin: 0 }}>
                  {t('week.publish.atOnce', 'A change to a week that is out is told as soon as it is saved, and only to the person it is about.')}
                </p>
              </div>
            ) : (
              <section className="srw-card srw-pad" aria-label={t('week.publish', 'Publish')}>
                <h3>{reaches}</h3>
                {waiting > 0 ? (
                  <p id="srw-first" className="srw-sub" style={{ margin: '0 0 8px' }}>
                    {t('week.publish.first', '{count, plural, one {Look at the warning first.} other {Look at the # warnings first.}}', { count: waiting })}
                  </p>
                ) : null}
                <button type="button" className="srw-btn main all" disabled={busy || waiting > 0 || at.shifts.length === 0} {...(waiting > 0 ? { 'aria-describedby': 'srw-first' } : {})} onClick={publish}>
                  <Icon name="send" size={15} /> {progress === null ? t('week.publish', 'Publish') : t('week.publish.step', 'Publishing: {done} of {of}', { done: progress.done, of: progress.of })}
                </button>
              </section>
            )}
          </div>
        </div>
      </div>
      {paper === null ? null : <Paper t={t} say={say} setUp={setUp} weeks={data.weeks} {...(paper.people === undefined ? {} : { people: paper.people })} now={now} onDone={() => setPaper(null)} />}
    </PageFrame>
  );
}
