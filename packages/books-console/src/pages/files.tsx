/** THE MONTH, FOR BOOKS THAT ARE READ IN FROM A FILE: made once a month is over, passed on by a person, and left as it is from then on. */
import { useEffect, useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors, type BooksFile, type Company, type Doors, type Entry, type ListName } from '../doors.ts';
import { Alert, Button, EmptyState } from '../kit.ts';
import { count } from '../format.ts';
import { inSpan, lastDay, monthOf, monthsSince, shiftDays, spanOf } from '../model.ts';
import type { BooksService } from '../service.ts';
import { Loading, NoView, OpenGate, Page, ReadOnly, usePath, useGo, useWhere, type OpenView } from '../parts/gate.tsx';
import { Ask, Big, Card, Chip, Facts, Heading, Icon, Money, Mono, Refusal, reasonOf, useWish } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';
import { useAccounts } from '../parts/accounts.ts';
import { LookingAgain } from '../parts/again.tsx';
import { whatIs, whyNot } from '../parts/words-of.tsx';
import type { WordKey } from '../words/index.ts';

export function FilesPage({ service }: { service: BooksService }): ReactNode {
  const { t } = useTalk();
  const [month] = useWhere();
  return (
    <OpenGate service={service} title={t('files')}>
      {(view) => (!view.company.byFile ? <NotByFile {...view} /> : month !== undefined && /^\d{4}-\d{2}$/.test(month) ? <Month key={month} {...view} month={month} /> : <Months {...view} />)}
    </OpenGate>
  );
}

function NotByFile({ service }: OpenView): ReactNode {
  const { t } = useTalk();
  return <Page title={t('files')}><Card><EmptyState title={t('noFiles')} body={t('noFilesText', { s: service.name })} /></Card></Page>;
}

const filesOf = (files: readonly BooksFile[], month: string): BooksFile[] => files.filter((one) => monthOf(one.from) === month);
const isOver = (month: string, today: string): boolean => lastDay(month) < today;

/** What of a month stands in no file yet, list by list. `more`: a list was longer than one page. */
async function openOf(doors: Doors, company: Company, month: string): Promise<{ needs: Entry[]; ready: Entry[]; more: boolean }> {
  const span = spanOf(month, company.startDay);
  const lists: readonly ListName[] = ['needs-you', 'waiting', 'on-its-way'];
  // Every list, whatever its number was: making the files may just have moved an entry from one to another.
  const [needs, waiting, ready] = await Promise.all(lists.map((list) => doors.entries(company.id, list)));
  const of = (one: { entries: readonly Entry[] } | undefined): Entry[] => (one?.entries ?? []).filter((entry) => inSpan(entry.asDay ?? entry.day, span));
  return { needs: [...of(needs), ...of(waiting)], ready: of(ready), more: [needs, waiting, ready].some((one) => one?.after != null) };
}

/**
 * Files wait their turn behind what is being looked at again, and that can still be at work for a moment after its number has come to nothing.
 * So a "not now, something else is going on" is asked again by itself before anybody is told.
 */
async function patiently<T>(act: () => Promise<T>): Promise<T> {
  for (let tried = 0; tried < 10; tried += 1) {
    try {
      return await act();
    } catch (caught) {
      if (reasonOf(caught) !== 'busy') throw caught;
    }
    await new Promise((on) => setTimeout(on, 1000));
  }
  return act();
}

function Months({ service, company, me }: OpenView): ReactNode {
  const talk = useTalk();
  const { t, today } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const files = useAsk(`files ${company.id}`, () => doors.files(company.id));
  if (files.data === undefined) return files.error === undefined ? <Loading title={t('files')} /> : <NoView title={t('files')} error={files.error} again={files.again} />;
  const all = files.data.files;
  return (
    <Page title={t('files')} sub={`${service.name} · ${company.name}`}>
      <ReadOnly me={me} />
      <section className="bc-card bc-flat">
        <table className="bc-lines">
          <thead><tr><th scope="col">{t('month')}</th><th scope="col" style={{ width: '40%' }}>{t('state')}</th><th scope="col" style={{ width: 190 }}><span className="bc-hidden">{t('open')}</span></th></tr></thead>
          <tbody>
            {monthsSince(company.startDay, today).map((month) => {
              const mine = filesOf(all, month);
              const over = isOver(month, today);
              const handed = mine.length > 0 && mine.every((one) => one.handedAt !== null);
              return (
                <tr key={month}>
                  <td><b>{talk.month(month)}</b></td>
                  <td>{!over ? <span className="bc-mut">{t('readyFrom', { d: talk.day(shiftDays(lastDay(month), 1)) })}</span> : mine.length === 0 ? <Chip tone="warn">{t('notMade')}</Chip> : handed ? <Chip tone="pos" icon="check">{t('adviserHas')}</Chip> : <Chip tone="accent" icon="file-check">{t('made')}</Chip>}</td>
                  <td>{!over ? null : <Button variant={mine.length === 0 ? 'primary' : 'secondary'} onClick={() => go('files', month)} aria-label={`${mine.length === 0 ? t('toMake') : t('look')}: ${talk.month(month)}`}>{mine.length === 0 ? t('toMake') : t('look')}</Button>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
    </Page>
  );
}

function Month(view: OpenView & { month: string }): ReactNode {
  const { service, company, me, month } = view;
  const talk = useTalk();
  const { t, today } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const askAll = useAskAll();
  const files = useAsk(`files ${company.id}`, () => doors.files(company.id));
  const open = useAsk(`open ${company.id} ${month}`, () => openOf(doors, company, month));
  const lines = useAsk(service.file === undefined ? null : `lines ${company.id}`, () => doors.lines(company.id));
  const help = useAccounts(view, lines.data?.lines);
  const { busy, error, wish, clear } = useWish();
  const [asking, setAsking] = useState<'anyway' | 'handed' | null>(null);
  const back = usePath(service)('files');
  const title = t('filesOf', { m: talk.month(month) });
  const looking = company.lookingAgain > 0;
  /** Everything that is open in this month needs somebody first: there is nothing a file could hold. */
  const nothing = !looking && open.data !== undefined && open.data.needs.length > 0 && open.data.ready.length === 0 && !open.data.more && files.data !== undefined && !files.data.files.some((one) => monthOf(one.from) === month);
  useEffect(() => {
    if (nothing && asking === 'anyway') setAsking(null);
    if (nothing) clear();
  }, [nothing, asking, clear]);
  const MonthNote = service.file?.MonthNote;
  if (files.data === undefined) return files.error === undefined ? <Loading title={title} back={back} /> : <NoView title={title} error={files.error} again={files.again} back={back} />;
  const mine = filesOf(files.data.files, month);
  const fresh = mine.filter((one) => one.handedAt === null);
  const handed = mine.filter((one) => one.handedAt !== null);
  const may = me.manage && company.open;
  const over = isOver(month, today);
  const make = async (anyway: boolean): Promise<void> => {
    let ask = false;
    const went = await wish('make', async () => {
      try {
        await patiently(() => doors.makeFiles(company.id, month, anyway));
      } catch (caught) {
        // Asked in the dialog, which names what would be missing.
        ask = !anyway && reasonOf(caught) === 'open-problems';
        if (!ask) throw caught;
      } finally {
        await askAll();
      }
    });
    // Only now, so that its button can be pressed as soon as it is there. A refusal stays in the dialog.
    if (went) setAsking(ask ? 'anyway' : null);
  };
  const load = (some: readonly BooksFile[]): void => {
    for (const one of some) {
      const link = document.createElement('a');
      link.href = doors.fileUrl(one.id);
      link.download = one.name;
      document.body.append(link);
      link.click();
      link.remove();
    }
  };
  const needs = looking ? [] : (open.data?.needs ?? []);
  const ready = open.data?.ready ?? [];
  const last = mine.reduce<BooksFile | undefined>((best, one) => (best === undefined || one.madeAt > best.madeAt ? one : best), undefined);
  const lastHanded = handed.reduce((best, one) => Math.max(best, one.handedAt ?? 0), 0);
  const making = (word: 'makeFiles' | 'makeAgain' | 'makeNew', main: boolean): ReactNode => (may && over && !nothing ? <Button variant={main ? 'primary' : 'ghost'} loading={busy === 'make'} disabled={help.agreed === false || looking} onClick={() => void make(false)}>{t(word)}</Button> : null);
  const loadAll = (some: readonly BooksFile[], main: boolean): ReactNode => <Button variant={main ? 'primary' : 'secondary'} iconLeft={<Icon name="download" size={15} />} onClick={() => load(some)}>{some.length === 1 ? t('download') : t('downloadAll', { n: some.length })}</Button>;
  return (
    <Page title={title} sub={`${service.name} · ${company.name}`} back={back}>
      <ReadOnly me={me} />
      {!over ? (
        <Big tone="neutral" icon="calendar" title={t('monthRuns')} text={t('readyFrom', { d: talk.day(shiftDays(lastDay(month), 1)) })} />
      ) : mine.length === 0 ? (
        <Big tone="accent" icon="file-text" title={t('notMade')} text={nothing ? t('noneForFile') : needs.length > 0 ? t('someNeedYou', { n: needs.length }) : t('notMadeText')} action={making('makeFiles', true)} />
      ) : fresh.length > 0 ? (
        <Big tone="accent" icon="file-check" title={t('filesReady')} text={t('madeAt', { d: talk.dayAt(last!.madeAt), t: talk.timeAt(last!.madeAt) })} action={<>{making('makeAgain', false)}{may ? <Button onClick={() => { clear(); setAsking('handed'); }}>{t('adviserHasThem')}</Button> : null}{loadAll(fresh, true)}</>} />
      ) : (
        <Big tone="pos" icon="circle-check" title={t('adviserHasTitle')} text={t('handedAt', { d: talk.dayAt(lastHanded), m: talk.month(month) })} action={<>{loadAll(handed, false)}{ready.length > 0 ? making('makeNew', true) : null}</>} />
      )}
      <LookingAgain company={company} />
      {over && may && help.agreed === false ? <Alert tone="warn" title={help.agreeFirst.title} body={help.agreeFirst.text} action={<Button onClick={() => go('matching')}>{t('toMatching')}</Button>} /> : null}
      {asking === null ? <Refusal error={error} /> : null}
      {handed.length > 0 && ready.length > 0 ? <Alert tone="info" title={t('changedSinceHanded', { n: ready.length })} body={t('changedSinceHandedText')} /> : null}
      {mine.length === 0 ? null : (
        <section className="bc-card bc-flat" aria-label={t('files')}>
          <table className="bc-lines">
            <thead><tr><th scope="col">{t('file')}</th><th scope="col" className="bc-end" style={{ width: 90 }}>{t('documents')}</th><th scope="col" className="bc-end" style={{ width: 80 }}>{t('lines')}</th><th scope="col" className="bc-end" style={{ width: 130 }}>{t('sum')}</th><th scope="col" style={{ width: 190 }}><span className="bc-hidden">{t('state')}</span></th></tr></thead>
            <tbody>
              {[...fresh, ...handed].map((one) => (
                <tr key={one.id}>
                  <td><b>{kindsOf(one, talk.t)}</b><div className="bc-small"><Mono>{one.name}</Mono></div></td>
                  <td className="bc-end bc-f"><Told word={t('documents')}>{count(one.entries, talk.tag)}</Told></td>
                  <td className="bc-end bc-f"><Told word={t('lines')}>{count(one.lines, talk.tag)}</Told></td>
                  <td className="bc-end"><Told word={t('sum')}>{one.sums.map((sum) => <div key={sum.currency}><Money minor={sum.total} currency={sum.currency} decimals={sum.decimals} /></div>)}</Told></td>
                  <td>
                    <div style={{ display: 'grid', gap: 4, justifyItems: 'start' }}>
                      <a className="bc-link" href={doors.fileUrl(one.id)} download={one.name} aria-label={`${t('download')}: ${one.name}`}>{t('download')}</a>
                      {one.handedAt === null ? <span className="bc-mut bc-small">{t('madeOn', { d: talk.dayAt(one.madeAt) })}</span> : <Chip tone="pos" icon="check">{t('handedOn', { d: talk.dayAt(one.handedAt) })}</Chip>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {needs.length === 0 ? null : (
        <Card>
          <Heading title={mine.length === 0 ? t('stillOpen') : t('notInFiles')} text={t('notInFilesText', { n: needs.length })} />
          <Missing entries={needs} service={service} />
          <div className="bc-row bc-wrap"><Button onClick={() => go('documents', 'in', 'needs-you')}>{t('seeWhat')}</Button>{open.data?.more === true ? <span className="bc-mut">{t('maybeMore')}</span> : null}</div>
        </Card>
      )}
      {MonthNote === undefined ? null : <MonthNote company={company.id} month={month} notes={mine.flatMap((one) => one.notes)} />}
      {asking === 'anyway' && !nothing ? (
        <Ask title={t('anywayAsk', { m: talk.month(month), n: Math.max(needs.length, 1) })} icon="circle-alert" tone="warn" yes={t('makeWithout')} no={t('lookAtProblems')} busy={busy === 'make'} error={error} onYes={() => void make(true)} onClose={() => { setAsking(null); go('documents', 'in', 'needs-you'); }}>
          <p style={{ fontSize: 14 }}>{t('anywayText')}</p>
          <Missing entries={needs} service={service} />
        </Ask>
      ) : null}
      {asking === 'handed' ? (
        <Ask
          title={t('handedAsk', { m: talk.month(month) })}
          icon="user-check"
          yes={t('yesHasThem')}
          no={t('notYet')}
          busy={busy === 'handed'}
          error={error}
          onClose={() => setAsking(null)}
          onYes={() => void wish('handed', async () => {
            for (const one of fresh) await doors.handed(one.id);
          }).then(async (went) => {
            await askAll();
            if (went) setAsking(null);
          })}
        >
          <p style={{ fontSize: 14 }}>{t('handedText')}</p>
        </Ask>
      ) : null}
    </Page>
  );
}

function Missing({ entries, service }: { entries: readonly Entry[]; service: BooksService }): ReactNode {
  const talk = useTalk();
  return <Facts facts={entries.slice(0, 8).map((one) => [<div key="w">{whatIs(one, talk)}{one.say === null ? null : <div className="bc-small">{whyNot(service, one, talk.tag)}</div>}</div>, <Money key="m" minor={one.total} currency={one.currency} decimals={one.decimals} />])} />;
}

const FILES: readonly (readonly [string, WordKey])[] = [['takings', 'fileTakings'], ['invoice', 'fileInvoices'], ['payment', 'filePayments']];
/** What stands in a file, in a word or two. */
const kindsOf = (file: BooksFile, t: (key: WordKey) => string): string => FILES.filter(([kind]) => file.kinds.includes(kind)).map(([, word]) => t(word)).join(', ') || t('file');
/** A figure that says itself what it is where the table's head is gone. */
const Told = ({ word, children }: { word: string; children: ReactNode }): ReactNode => <><span className="bc-only-small bc-mut">{word} </span>{children}</>;
