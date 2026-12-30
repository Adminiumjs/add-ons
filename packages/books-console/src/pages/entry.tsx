/** ONE DOCUMENT: both its sides, whether it is in the books, what is wrong with it, and what a person can do. */
import { useState, type ReactNode } from 'react';

import { useAsk, useAskAll, useWatch } from '../ask.ts';
import { useDoors, type EntryEvent, type EntryView, type RowRef } from '../doors.ts';
import { Alert, Button, Input, RadioCard, RadioGroup, useNavigate } from '../kit.ts';
import { recordPath, rowsIn, wishesOf, type Wish } from '../model.ts';
import { Loading, NoView, Page, ReadOnly, usePath, useGo, type OpenView } from '../parts/gate.tsx';
import { Ask, Card, CopyButton, Facts, Heading, Icon, Money, Mono, Name, Refusal, StateChip, useWish } from '../parts/parts.tsx';
import { Changed } from '../parts/changed.tsx';
import { Sums } from '../parts/figures.tsx';
import { Sides } from '../parts/sides.tsx';
import { useTalk } from '../parts/talk.tsx';
import { codeName, whatIs, whatText, whyNot } from '../parts/words-of.tsx';
import type { WordKey } from '../words/index.ts';

const YES: Readonly<Record<Wish, WordKey>> = { send: 'send', 'send-today': 'bookToday', without: 'withoutThese', 'real-sale': 'realSale', 'collective-contact': 'toCollective', 'put-back': 'putBack', same: 'itIsSame', 'look-again': 'lookAgain', 'leave-out': 'leaveOut', 'by-hand': 'didByHand', match: 'toMatching' };

export function EntryPage(view: OpenView & { id: string }): ReactNode {
  const { service, company, me, id } = view;
  const talk = useTalk();
  const { t } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const navigate = useNavigate();
  const askAll = useAskAll();
  const found = useAsk(`entry ${id}`, () => doors.entry(id));
  // It answers by itself: whoever waits here sees it arrive. A month's file takes it later, and nothing is to watch for.
  useWatch(!company.byFile && ['approved', 'looking', 'putting', 'unsure'].includes(found.data?.entry.state ?? ''), askAll, 5);
  const lists = useAsk(company.open ? `lists ${company.id}` : null, () => doors.lists(company.id));
  const { busy, error, wish, clear } = useWish();
  const [asking, setAsking] = useState<'leave-out' | 'without' | 'send-today' | null>(null);
  const back = usePath(service)('documents');
  if (found.data === undefined) return found.error === undefined ? <Loading title={t('document')} back={back} /> : <NoView title={t('document')} error={found.error} again={found.again} back={back} />;
  const { entry, now, rows, sides } = found.data;
  const may = me.manage && company.open;
  const said = now?.ok === false && now.say !== null ? now : entry;
  const hand = said.code === 'no-match' && said.ref !== null && (service.file?.byHand({ line: said.ref }, talk.tag) ?? null) !== null;
  // The service did not take it, and what it said names a tax that these sales do not have.
  const refused = entry.state === 'needs-you' && said.code === 'not-matched' && service.kind === 'service' ? said : null;
  const taxed = refused?.part === 'tax' && refused.ref !== null && lists.data?.taxCodes.find((one) => one.id === refused.ref)?.rateBp === null && sides?.lines.some((one) => one.taxCode === refused.ref && one.tax === 0 && one.net !== 0) === true ? codeName(service, refused.ref, lists.data.taxCodes, talk) : null;
  // The books do not have it any more, and these sales or this money still go to it: only another choice helps.
  const listed = refused?.part === 'tax' ? lists.data?.taxCodes : refused?.part === 'account' ? lists.data?.accounts : undefined;
  const gone = refused != null && refused.ref !== null && listed !== undefined && !listed.some((one) => one.id === refused.ref && one.active) && [...(sides?.lines ?? []), ...(sides?.money ?? [])].some((one) => (refused.part === 'account' ? one.account : 'taxCode' in one ? one.taxCode : null) === refused.ref);
  const wishes = may ? wishesOf(found.data, hand).map((one): Wish => ((taxed !== null || gone) && one === 'send' ? 'match' : one)) : [];
  const problem = ['needs-you', 'closed-month'].includes(entry.state) || (entry.state === 'prepared' && now?.ok === false);
  const blamed = now?.ok === false ? now.rows : [];
  // Told as long as it is still to be decided. What came of it stands in its history.
  const changed = waitsForYes(entry.state) ? (found.data.changed ?? null) : null;
  const sends = wishes.find((one) => one === 'send' || one === 'send-today');
  const act = async (name: string, what: () => Promise<unknown>): Promise<boolean> => {
    const went = await wish(name, what);
    // Refused or not, what stands here may be another by now.
    await askAll();
    if (went) setAsking(null);
    return went;
  };
  const press = (one: Wish): void => {
    clear();
    if (one === 'leave-out' || one === 'without' || one === 'send-today') return setAsking(one);
    if (one === 'match') return go('matching');
    void act(one, () => (one === 'send' && now?.ok === true ? doors.send(entry.id, now.seen) : one === 'by-hand' ? doors.leaveOut(entry.id, t('byHandReason')) : doors.act(entry.id, one as 'same')));
  };
  const buttons = (of: readonly Wish[]): ReactNode => of.map((one, index) => (
    <Button key={one} variant={one === 'leave-out' ? 'ghost' : index === 0 ? 'primary' : 'secondary'} loading={busy === one} {...(one === 'send' ? { iconLeft: <Icon name="send" size={15} className="bc-flip" /> } : {})} onClick={() => press(one)}>{t(one === 'collective-contact' && entry.kind === 'credit' ? 'withoutName' : YES[one])}</Button>
  ));
  const open = (row: RowRef & { label: string }): ReactNode => {
    const to = recordPath(me.tables, row);
    return to === null ? null : <Button key={`${row.tableName} ${row.rowKey}`} onClick={() => void navigate({ to })}>{t('openRecord', { n: row.label })}</Button>;
  };
  const checkAgain = <Button loading={busy === 'again'} onClick={() => void act('again', () => Promise.resolve())}>{t('checkAgain')}</Button>;
  const title = entry.state === 'sent' ? t('inYourBooks') : problem ? t('markNeeds') : entry.state === 'prepared' ? t('lookFirst') : t('document');

  return (
    <Page title={title} sub={whatText(entry, talk)} back={back}>
      <ReadOnly me={me} />
      {problem ? null : (
        <section className="bc-card bc-row bc-wrap" style={{ padding: '18px 20px', gap: '14px 18px' }}>
          <div className="bc-wide">
            <div className="bc-row bc-wrap" style={{ gap: 10 }}><h2 className="bc-mid">{entry.kind === 'takings' ? t('weekdayDay', { w: talk.weekday(entry.day), d: talk.day(entry.day) }) : whatIs(entry, talk)}</h2><StateChip entry={entry} byFile={company.byFile} /></div>
            <p className="bc-mut">{entry.app === null ? null : <><Name>{entry.app}</Name> · </>}{talk.say('numberIs', { k: <Mono>{entry.number}</Mono> })}</p>
          </div>
          {wishes.length === 0 && entry.link === null ? null : (
            <div className="bc-row bc-wrap bc-acts" style={{ gap: 8, flexDirection: 'row-reverse' }}>
              {buttons(wishes)}
              {entry.link === null ? null : <Button onClick={() => window.open(entry.link!, '_blank', 'noopener')} iconLeft={<Icon name="external-link" size={15} />}>{t('openThere', { s: service.name })}</Button>}
            </div>
          )}
        </section>
      )}
      {asking === null ? <Refusal error={error} /> : null}
      {problem ? (
        <div className="bc-aside">
          <Card>
            <h2 className="bc-mid">{talk.say('notInBooks', { w: whatIs(entry, talk) })}</h2>
            <dl style={{ display: 'grid', gap: 12, fontSize: 14 }}>
              <div><dt className="bc-mut bc-small" style={{ fontWeight: 700 }}>{t('whatIsWrong')}</dt><dd>{now?.ok === false && now.say === null && now.why === 'later' ? t('appLater') : taxed !== null ? t('taxedAsNone', { n: entry.number, c: taxed }) : refused?.part === 'party' ? t('customerNotTaken', { s: service.name, n: entry.number }) : whyNot(service, said, talk.tag)}</dd></div>
              <div><dt className="bc-mut bc-small" style={{ fontWeight: 700 }}>{t('whatItDoes')}</dt><dd>{talk.say(entry.kind === 'takings' && changed === null ? 'wholeDayOut' : entry.kind === 'invoice' ? 'invoiceOut' : 'entryOut', { e: <Money minor={entry.total} currency={entry.currency} strong /> })}</dd></div>
            </dl>
            {may ? (
              <>
                <div className="bc-row bc-wrap bc-acts" style={{ gap: 8 }}>
                  {buttons(wishes.filter((one) => one !== 'leave-out'))}
                  {blamed.map(open)}
                  {checkAgain}
                  {buttons(wishes.filter((one) => one === 'leave-out'))}
                </div>
                {now?.ok === true && entry.state === 'needs-you' && refused?.part !== 'party' && wishes.includes('send') ? <p className="bc-mut">{t('rightNow')}</p> : blamed.length > 0 ? <p className="bc-mut">{t('foundIt')}</p> : null}
              </>
            ) : null}
          </Card>
          <Card>
            <Heading title={whatIs(entry, talk)} />
            <Facts
              facts={[
                [t('number'), <Mono key="n">{entry.number}</Mono>],
                ...(entry.customer === null ? [] : [[t('customer'), <Name key="p">{entry.customer}</Name>] as const]),
                [t('day'), talk.day(entry.day)],
                ...(entry.tax === null ? [] : [[t('tax'), <Money key="t" minor={entry.tax} currency={entry.currency} />] as const]),
                [t('total'), <Money key="s" minor={entry.total} currency={entry.currency} />],
                [t('inYourBooksShort'), t(entry.there ? 'thereOther' : entry.unknown ? 'nobodyKnows' : 'no')],
              ]}
            />
            {blamed.length === 0 ? null : <div className="bc-over" style={{ paddingTop: 10 }}><b>{t('notComplete')}</b><ul style={{ display: 'grid', gap: 4, marginTop: 6 }}>{blamed.map((row) => <li key={`${row.tableName} ${row.rowKey}`}><Mono>{row.label}</Mono></li>)}</ul></div>}
          </Card>
        </div>
      ) : null}
      <About view={found.data} service={service.name} byFile={company.byFile} onOpen={(other) => go('documents', 'entry', other)} {...(may ? { onSeen: (change: string) => void act('seen', () => doors.changeSeen(entry.id, change)), seeing: busy === 'seen' } : {})} />
      {changed === null ? null : <Changed changed={changed} entry={entry} onOpen={(other) => go('documents', 'entry', other)} {...(sends === undefined ? {} : { send: t(YES[sends]) })} {...(wishes.includes('leave-out') ? { out: t('leaveOut') } : {})} />}
      {sides === null && !problem ? <Card><Facts facts={[...(entry.tax === null ? [] : [[t('tax'), <Money key="t" minor={entry.tax} currency={entry.currency} />] as const]), [t('total'), <Money key="s" minor={entry.total} currency={entry.currency} />]]} /></Card> : null}
      {sides === null && entry.state === 'sent' ? <Alert tone="info" title={t('sidesGone')} body={t('sidesGoneText')} /> : null}
      <Sides view={found.data} company={company} service={service} even={!problem || now?.ok === true} />
      {sides !== null && now?.ok === true && !problem ? <Card><Heading title={t('checkedTitle')} /><ul style={{ display: 'grid', gap: 6 }}>{(sides.money.length > 0 && sides.lines.length > 0 ? (['checkSides', 'checkPayments', 'checkAccounts'] as const) : (['checkSums', 'checkAccounts'] as const)).map((key) => <li key={key} className="bc-row bc-top" style={{ gap: 10 }}><Icon name="check" size={17} className="bc-ink-pos" style={{ marginTop: 1 }} /><span>{t(key)}</span></li>)}</ul><p className="bc-mut">{entry.kind === 'takings' ? t('taxByTicket') : null}</p></Card> : null}
      {(found.data.unentered ?? []).length === 0 ? null : (
        <Card>
          <Heading title={t('notAllEntered', { n: found.data.unentered!.length })} text={t('notAllEnteredText')} />
          <Facts facts={found.data.unentered!.map((one) => {
            const to = recordPath(me.tables, one);
            return [to === null ? <Mono key="n">{one.label}</Mono> : <button key="n" type="button" className="bc-link" onClick={() => void navigate({ to })}><Mono>{one.label}</Mono></button>, <Money key="m" minor={one.total} currency={one.currency} decimals={one.decimals} />] as const;
          })} />
        </Card>
      )}
      {(found.data.refundsOff ?? []).length === 0 ? null : (
        <Card>
          <Heading title={t('refundsOff', { n: found.data.refundsOff!.length })} text={t('refundsOffText')} />
          <ul style={{ display: 'grid', gap: 10 }}>
            {found.data.refundsOff!.map((one) => <li key={`${one.tableName} ${one.rowKey}`} className="bc-row bc-wrap" style={{ gap: 10 }}><span className="bc-grow">{one.say}</span>{open(one)}</li>)}
          </ul>
        </Card>
      )}
      <Records rows={rowsIn(rows)} tables={me.tables} kind={entry.kind} currency={entry.currency} />
      <History view={found.data} service={service.name} />
      {asking === 'leave-out' ? <LeaveOut view={found.data} busy={busy === 'leave-out'} error={error} onClose={() => setAsking(null)} onYes={(reason) => void act('leave-out', () => doors.leaveOut(entry.id, reason))} /> : null}
      {asking === 'without' ? (
        <Ask title={t('withoutAsk', { d: talk.day(entry.day), n: new Intl.ListFormat(talk.tag).format(blamed.map((one) => one.label)) })} icon="circle-minus" yes={t('withoutThese')} busy={busy === 'without'} error={error} onClose={() => setAsking(null)} onYes={() => void act('without', () => doors.without(entry.id, blamed, t('withoutReason')))}>
          <Facts facts={[[t('wholeDay'), <Money key="d" minor={entry.total} currency={entry.currency} />], ...blamed.map((one) => [<Mono key="n">{one.label}</Mono>, t('staysOut')] as const)]} />
          <p className="bc-mut">{t('withoutText')}</p>
        </Ask>
      ) : null}
      {asking === 'send-today' ? <Today entry={found.data} onClose={() => setAsking(null)} send={(seen, day) => act('send-today', () => doors.send(entry.id, seen, day))} busy={busy === 'send-today'} error={error} /> : null}
    </Page>
  );
}

const waitsForYes = (state: string): boolean => ['prepared', 'needs-you', 'closed-month'].includes(state);

/** What stands above a document that needs nothing: where it is, and that it never goes twice. */
function About({ view, service, byFile, seeing = false, onSeen, onOpen }: { view: EntryView; service: string; byFile: boolean; seeing?: boolean; onSeen?: (change: string) => void; onOpen: (entry: string) => void }): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const { entry } = view;
  if (entry.state === 'sent') {
    if (entry.drift !== null) {
      const words: Readonly<Record<string, WordKey>> = { changed: 'driftChanged', void: 'driftVoid', gone: 'driftGone', twice: 'driftTwice', app: 'driftApp' };
      const seen = entry.driftAs === null || entry.drift === 'app' || onSeen === undefined ? null : <Button loading={seeing} onClick={() => onSeen(entry.driftAs!)}>{t('haveSeen')}</Button>;
      return <Alert tone="warn" title={t(words[entry.drift] ?? 'driftChanged', { s: service })} body={t(entry.drift === 'app' ? 'driftAppText' : 'driftText')} {...(seen === null ? {} : { action: seen })} />;
    }
    const at = entry.sentAt === null ? null : { d: talk.dayAt(entry.sentAt), t: talk.timeAt(entry.sentAt), s: service };
    return <Alert tone="pos" title={at === null ? t('inYourBooks') : t(entry.how === 'file' ? 'inFileSince' : 'hasItSince', at)} body={t(entry.how === 'hand' ? 'saidByHand' : entry.how === 'found' ? 'wasThere' : 'neverTwice')} />;
  }
  if (entry.state === 'left-out') return <Alert tone="info" title={entry.reason === null ? t('markOut') : t('leftOutBy', { n: view.settledBy ?? t('somebody') })} body={<>{entry.reason === null ? null : <>{t('reasonIs', { r: entry.reason })} </>}{entry.say}</>} />;
  const again = entry.nextAt === null ? null : ` ${t('nextTry', { d: talk.dayAt(entry.nextAt), t: talk.timeAt(entry.nextAt) })}`;
  if (entry.state === 'unsure') return <Alert role="status" tone="warn" title={t('notKnownYet')} body={<>{t('notKnownYetText', { s: service })}{again}{['credit', 'refund'].includes(entry.kind) ? <> {t('notSetOffYet', { s: service, n: entry.number })}</> : null}</>} />;
  const first = entry.waitsFor;
  if (first !== null && ['approved', 'looking', 'putting'].includes(entry.state)) return <Alert tone="info" title={talk.say('waitsFor', { w: whatIs({ ...first, day: entry.day }, talk) })} body={t(byFile ? 'waitsForFile' : 'waitsForText')} action={<Button onClick={() => onOpen(first.id)}>{t('openEntry')}</Button>} />;
  if (byFile && entry.state === 'approved') return <Alert tone="info" title={t('nextFile')} body={t('nextFilesText')} />;
  if (['approved', 'looking', 'putting'].includes(entry.state)) return <Alert role="status" tone="info" title={t('weAreSending')} body={<>{t('weAreSendingText', { s: service })}{again}</>} />;
  return null;
}

type Row = ReturnType<typeof rowsIn>[number];
/** The orders it is made of, each with what it gave, one press from its own page where this person has one. */
function Records({ rows, tables, kind, currency }: { rows: readonly Row[]; tables: OpenView['me']['tables']; kind: string; currency: string }): ReactNode {
  const { t } = useTalk();
  if (rows.length === 0) return null;
  return (
    <Card>
      <details>
        <summary>{t(kind === 'takings' ? 'rowsInDay' : 'rowsIn', { n: rows.length })}</summary>
        <ul style={{ display: 'grid', marginTop: 10 }}>
          {rows.map((row) => <Record key={`${row.tableName} ${row.rowKey}`} row={row} to={recordPath(tables, row)} currency={currency} />)}
        </ul>
      </details>
    </Card>
  );
}
function Record({ row, to, currency }: { row: Row; to: string | null; currency: string }): ReactNode {
  const navigate = useNavigate();
  const name = <Mono>{row.label ?? `${row.tableName.slice(row.tableName.lastIndexOf('.') + 1)} ${row.rowKey}`}</Mono>;
  return (
    <li className="bc-over" style={{ padding: '9px 0', display: 'grid', gap: 4 }}>
      <b>{to === null ? name : <button type="button" className="bc-link" onClick={() => void navigate({ to })}>{name}</button>}</b>
      {row.figures.map((one, index) => <Sums key={index} figures={one} currency={currency} />)}
    </li>
  );
}

const EVENTS: Readonly<Record<string, WordKey>> = { 'written-down': 'evWrittenDown', approved: 'saidYes', asked: 'evAsked', sent: 'markSent', 'looked-at': 'evLookedAt', changed: 'evChanged', seen: 'evSeen', 'left-out': 'markOut' };
/** What happened with it, one line for each thing, the newest last. */
function History({ view, service }: { view: EntryView; service: string }): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const { entry, events } = view;
  const at = (moment: number): string => t('at', { d: talk.dayAt(moment), t: talk.timeAt(moment) });
  const event = ({ what, by }: EntryEvent): ReactNode => {
    const word = t(what === 'sent' && entry.how === 'file' ? 'writtenIntoFile' : EVENTS[what]!, { s: service });
    return by === null ? word : <>{word} · <Name>{by}</Name></>;
  };
  const facts: (readonly [ReactNode, ReactNode])[] = [
    // Nobody looks into the service after what went into a file: the engine only closes it here.
    ...events.filter((one) => one.what in EVENTS && !(one.what === 'looked-at' && entry.how === 'file')).map((one) => [event(one), at(one.at)] as const),
    ...(entry.nextLookAt === null ? [] : [[t('nextLook', { s: service }), talk.dayAt(entry.nextLookAt)] as const]),
    ...(entry.reason === null ? [] : [[t('reason'), entry.reason] as const]),
    ...(entry.asDay === null ? [] : [[t('bookedOn'), talk.day(entry.asDay)] as const]),
  ];
  return <Card><Heading title={t('history')} action={<CopyButton label={t('copyNumber')} text={entry.number} />} /><Facts facts={facts} /></Card>;
}

function LeaveOut({ view, busy, error, onYes, onClose }: { view: EntryView; busy: boolean; error: unknown; onYes: (reason: string) => void; onClose: () => void }): ReactNode {
  const talk = useTalk();
  const { t } = talk;
  const [why, setWhy] = useState('hand');
  const [own, setOwn] = useState('');
  const reason = why === 'hand' ? t('byHandReason') : why === 'not' ? t('notTheseReason') : own.trim();
  return (
    <Ask title={t('leaveOutAsk', { w: whatText(view.entry, talk) })} icon="circle-minus" yes={t('leaveOut')} busy={busy} off={reason === ''} error={error} onYes={() => onYes(reason)} onClose={onClose}>
      <p style={{ fontSize: 14 }}>{view.changed == null ? talk.say('leaveOutText', { e: <Money minor={view.entry.total} currency={view.entry.currency} strong /> }) : t('changeOutText')}</p>
      <RadioGroup value={why} onValueChange={setWhy} aria-label={t('why')}>
        <RadioCard value="hand" title={t('byHandReason')} />
        <RadioCard value="not" title={t('notTheseReason')} />
        <RadioCard value="own" title={t('otherReason')} />
      </RadioGroup>
      {why === 'own' ? <Input label={t('reason')} value={own} maxLength={500} onChange={(event) => setOwn(event.target.value)} /> : null}
    </Ask>
  );
}

/** Its month is closed in the books: it goes on today instead, once the person has seen what that is. */
function Today({ entry: { entry }, send, busy, error, onClose }: { entry: EntryView; send: (seen: string, day: string) => Promise<boolean>; busy: boolean; error: unknown; onClose: () => void }): ReactNode {
  const talk = useTalk();
  const { t, today } = talk;
  const doors = useDoors();
  const found = useAsk(`entry ${entry.id} ${today}`, () => doors.entry(entry.id, today));
  const now = found.data?.now;
  return (
    <Ask title={t('todayAsk', { d: talk.day(today) })} icon="lock" yes={t('bookToday')} busy={busy || (found.data === undefined && found.error === undefined)} off={now?.ok !== true} error={error ?? found.error} onYes={() => (now?.ok === true ? void send(now.seen, today) : undefined)} onClose={onClose}>
      <p style={{ fontSize: 14 }}>{t('todayText', { m: talk.month(entry.day.slice(0, 7)) })}</p>
      {now?.ok === true ? <Facts facts={[[whatIs(entry, talk), <Money key="t" minor={now.about.total} currency={now.about.currency} strong />], [t('bookedOn'), talk.day(now.about.day)]]} /> : now?.ok === false && now.say !== null ? <p>{now.say}</p> : null}
    </Ask>
  );
}
