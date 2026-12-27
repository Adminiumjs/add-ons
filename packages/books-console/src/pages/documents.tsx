/** DOCUMENTS: every one, list by list, page by page. What needs the person comes first. */
import { useEffect, useState, type ReactNode } from 'react';

import { useAsk } from '../ask.ts';
import { useDoors, type Entry, type ListName } from '../doors.ts';
import { Button, DataTable, EmptyState, SegmentedControl, type TableColumn } from '../kit.ts';
import type { BooksService } from '../service.ts';
import { OpenGate, Page, useGo, useWhere, type OpenView } from '../parts/gate.tsx';
import { Card, Icon, Money, Mono, Refusal, StateChip, useWish } from '../parts/parts.tsx';
import { useTalk } from '../parts/talk.tsx';
import { whatIs } from '../parts/words-of.tsx';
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
  const go = useGo(service);
  const first = LISTS.find(([list]) => company.counts[list] > 0 && list !== 'changed')?.[0] ?? 'sent';
  const list = LISTS.find(([one]) => one === wanted)?.[0] ?? first;
  const found = useAsk(`entries ${list} ${company.id}`, () => doors.entries(company.id, list));
  const [more, setMore] = useState<{ entries: readonly Entry[]; after: string | null } | null>(null);
  const { busy, error, wish } = useWish();
  // The pages behind the first belong to one reading of the list: a new first page ends them.
  const reading = `${list} ${String(found.data?.entries[0]?.id)} ${String(found.data?.after)} ${String(company.counts[list])}`;
  useEffect(() => setMore(null), [reading]);
  const after = more === null ? (found.data?.after ?? null) : more.after;
  const rows = found.data === undefined ? undefined : [...found.data.entries, ...(more?.entries ?? [])];
  const columns: readonly TableColumn<Entry>[] = [
    { key: 'day', label: t('day'), render: (one) => <span className="bc-nw">{talk.dayShort(one.day)}</span> },
    { key: 'what', label: t('what'), render: (one) => <div style={{ minWidth: 160 }}><b>{whatIs(one, talk)}</b>{one.say === null ? null : <div className="bc-mut bc-small" style={{ whiteSpace: 'normal' }}>{one.say}</div>}</div> },
    { key: 'number', label: t('number'), render: (one) => <Mono>{one.number}</Mono> },
    { key: 'total', label: t('sum'), align: 'end', render: (one) => <Money minor={one.total} currency={one.currency} /> },
    { key: 'state', label: t('state'), render: (one) => <div className="bc-row bc-wrap" style={{ gap: 8 }}><StateChip entry={one} />{one.sentAt === null ? null : <span className="bc-mut bc-small bc-nw">{t('at', { d: talk.dayAt(one.sentAt), t: talk.timeAt(one.sentAt) })}</span>}</div> },
  ];
  const [, , empty] = LISTS.find(([one]) => one === list)!;
  return (
    <Page title={t('documents')} sub={t('sinceStart', { d: talk.day(company.startDay) })} actions={<Button onClick={() => go('documents', 'compare')} iconLeft={<Icon name="scale" size={15} />}>{t('compare')}</Button>}>
      <div className="bc-scroll">
        <SegmentedControl
          aria-label={t('whichDocuments')}
          value={list}
          onValueChange={(to) => go('documents', 'in', to)}
          options={LISTS.map(([value, word]) => ({ value, label: `${t(word)} ${new Intl.NumberFormat(tag).format(company.counts[value])}` }))}
        />
      </div>
      {list === 'left-out' ? <p className="bc-mut">{t('outText')}</p> : list === 'changed' ? <p className="bc-mut">{t('changedText')}</p> : null}
      {found.error !== undefined && found.data === undefined ? (
        <Card><EmptyState title={t('noAnswer')} body={t('noAnswerText')} actions={<Button onClick={() => void found.again()}>{t('tryAgain')}</Button>} /></Card>
      ) : (
        <DataTable columns={columns} rows={rows} rowKey={(one) => one.id} loading={rows === undefined} cardsBelow={680} onRowClick={(one) => go('documents', 'entry', one.id)} empty={<EmptyState preset={list === 'needs-you' ? 'all-caught-up' : 'no-data'} title={t(empty)} />} />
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
