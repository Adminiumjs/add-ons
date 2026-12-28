/** DOCUMENTS: every one, list by list, page by page. What needs the person comes first. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { useAsk, useAskAll, useWatch } from '../ask.ts';
import { useDoors, type Entry, type ListName } from '../doors.ts';
import { count } from '../format.ts';
import { Button, EmptyState, Link, SegmentedControl, Skeleton } from '../kit.ts';
import type { BooksService } from '../service.ts';
import { OpenGate, Page, useGo, usePath, useWhere, type OpenView } from '../parts/gate.tsx';
import { Card, Icon, Money, Mono, Refusal, StateChip, useWish } from '../parts/parts.tsx';
import { HeadWord } from '../parts/look.tsx';
import { LookingAgain } from '../parts/again.tsx';
import { useTalk } from '../parts/talk.tsx';
import { whatIs, whyNot } from '../parts/words-of.tsx';
import type { WordKey } from '../words/index.ts';
import { ComparePage } from './compare.tsx';
import { EntryPage } from './entry.tsx';

export function DocumentsPage({ service }: { service: BooksService }): ReactNode {
  const { t } = useTalk();
  const [where, which] = useWhere();
  return (
    <OpenGate service={service} title={t('documents')}>
      {(view) => (where === 'entry' && which !== undefined ? <EntryPage key={which} {...view} id={which} /> : where === 'compare' ? <ComparePage {...view} month={which} /> : <List {...view} {...(where === 'in' ? { wanted: which } : {})} />)}
    </OpenGate>
  );
}

const LISTS: readonly (readonly [ListName, WordKey, WordKey])[] = [
  ['needs-you', 'listNeeds', 'emptyNeeds'],
  ['waiting', 'listWaiting', 'emptyWaiting'],
  ['on-its-way', 'listMoving', 'emptyMoving'],
  ['sent', 'listSent', 'emptySent'],
  ['changed', 'listChanged', 'emptyChanged'],
  ['left-out', 'listOut', 'emptyOut'],
];

function List({ service, company, wanted }: OpenView & { wanted?: string | undefined }): ReactNode {
  const talk = useTalk();
  const { t, tag } = talk;
  const doors = useDoors();
  const askAll = useAskAll();
  const go = useGo(service);
  const path = usePath(service);
  const first = LISTS.find(([list]) => company.counts[list] > 0 && list !== 'changed')?.[0] ?? 'sent';
  const list = LISTS.find(([one]) => one === wanted)?.[0] ?? first;
  const found = useAsk(`entries ${list} ${company.id}`, () => doors.entries(company.id, list));
  const [more, setMore] = useState<{ entries: readonly Entry[]; after: string | null } | null>(null);
  const { busy, error, wish } = useWish();
  // The pages behind the first belong to one reading of the list: a new first page ends them.
  const reading = `${list} ${String(found.data?.entries[0]?.id)} ${String(found.data?.after)} ${String(company.counts[list])}`;
  useEffect(() => setMore(null), [reading]);
  useWatch(company.counts['on-its-way'] > 0 && !company.byFile, askAll, 20);
  const tabs = useRef<HTMLDivElement>(null);
  // On a phone the lists stand in a strip wider than the page: the chosen one is brought into sight.
  // Nothing is handed back: in a newer browser scrolling answers with a promise, and React would call it on the way out.
  useEffect(() => void tabs.current?.querySelector('[aria-checked="true"]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' }), [list]);
  const after = more === null ? (found.data?.after ?? null) : more.after;
  const rows = found.data === undefined ? undefined : [...found.data.entries, ...(more?.entries ?? [])];
  const [, , empty] = LISTS.find(([one]) => one === list)!;
  return (
    <Page title={t('documents')} sub={t('sinceStart', { d: talk.day(company.startDay) })} actions={<Button onClick={() => go('documents', 'compare')} iconLeft={<Icon name="scale" size={15} />}><HeadWord>{t('compare')}</HeadWord></Button>}>
      <div className="bc-scroll" ref={tabs}>
        <SegmentedControl
          aria-label={t('whichDocuments')}
          value={list}
          onValueChange={(to) => go('documents', 'in', to)}
          options={LISTS.map(([value, word]) => ({ value, label: `${t(company.byFile && value === 'on-its-way' ? 'markFile' : word)} ${count(company.counts[value], tag)}` }))}
        />
      </div>
      <LookingAgain company={company} />
      {list === 'left-out' ? <p className="bc-mut">{t('outText')}</p> : list === 'changed' ? <p className="bc-mut">{t('changedText')}</p> : null}
      {found.error !== undefined && found.data === undefined ? (
        <Card><EmptyState title={t('noAnswer')} body={t('noAnswerText')} actions={<Button onClick={() => void found.again()}>{t('tryAgain')}</Button>} /></Card>
      ) : (
        <section className="bc-card bc-flat" {...(rows === undefined ? { 'aria-busy': true } : {})}>
          {rows === undefined ? (
            <div className="bc-pad"><Skeleton height={18} /><br /><Skeleton height={18} width="70%" /></div>
          ) : rows.length === 0 ? (
            <div className="bc-pad"><EmptyState preset={list === 'needs-you' ? 'all-caught-up' : 'no-data'} title={t(company.byFile && list === 'on-its-way' ? 'emptyFile' : empty)} /></div>
          ) : (
            <table className="bc-lines bc-docs">
              <thead><tr><th scope="col">{t('day')}</th><th scope="col">{t('what')}</th><th scope="col">{t('number')}</th><th scope="col" className="bc-end">{t('sum')}</th><th scope="col">{t('state')}</th></tr></thead>
              <tbody>
                {rows.map((one) => (
                  <tr key={one.id}>
                    <td className="bc-nw">{talk.dayShort(one.day)}</td>
                    <td><Link to={path('documents', 'entry', one.id)}><b>{whatIs(one, talk)}</b></Link>{one.say === null ? null : <div className="bc-mut bc-small">{whyNot(service, one, tag)}</div>}</td>
                    <td><Mono>{one.number}</Mono></td>
                    <td className="bc-end bc-nw"><Money minor={one.total} currency={one.currency} decimals={one.decimals} /></td>
                    <td><div className="bc-row bc-wrap" style={{ gap: 8 }}><StateChip entry={one} byFile={company.byFile} />{one.sentAt === null ? null : <span className="bc-mut bc-small bc-nw">{t('at', { d: talk.dayAtShort(one.sentAt), t: talk.timeAt(one.sentAt) })}</span>}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      <Refusal error={error} />
      {after === null ? null : (
        <div>
          <Button
            loading={busy === 'more'}
            onClick={() => void wish('more', async () => {
              const next = await doors.entries(company.id, list, after);
              setMore((held) => ({ entries: [...(held?.entries ?? []), ...next.entries], after: next.after }));
            })}
          >
            {t('showMore')}
          </Button>
        </div>
      )}
    </Page>
  );
}
