/**
 * WHERE A BATCH CAME FROM AND WHERE IT WENT: every movement, a page at a
 * time, with the paper it was written for. A move between two places is two
 * movements of the books and one line here.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { Card, DataTable, EmptyState, Figure, Link, Pagination, SegmentedControl, Stack, lucideByName, useLocaleTag, useRead, useRecords, type AddOnTranslate, type DataFilter, type DataRow, type TableColumn } from '../shared/host.ts';
import { amount, milli, signed, text } from '../shared/amounts.ts';
import { unsorted } from '../shared/look.tsx';
import type { Unnamed } from './figures.ts';
import { CAME, WENT } from './load.ts';
import { paperOf, papersOf, type Paper } from './papers.ts';

const PAGE_SIZE = 25;
type Which = 'all' | 'in' | 'out' | 'moved';
const KINDS: Readonly<Record<Which, readonly string[]>> = { all: [...CAME, ...WENT, 'moved_out'], in: CAME, out: WENT, moved: ['moved_out'] };

const ICON: Readonly<Record<string, string>> = { opening: 'package-plus', received: 'package-plus', made: 'package-plus', sold: 'arrow-up-right', used: 'arrow-up-right', consumed: 'arrow-up-right', returned: 'undo-2', written_off: 'package-x', sent_back: 'undo-2', adjusted: 'clipboard-check', moved_out: 'arrow-right-left' };

export function kindWords(t: AddOnTranslate, kind: string): string {
  switch (kind) {
    case 'opening':
      return t('batch.kind.opening', 'Opening stock');
    case 'received':
      return t('batch.kind.received', 'Received');
    case 'made':
      return t('batch.kind.made', 'Made');
    case 'sold':
      return t('batch.kind.sold', 'Sold');
    case 'returned':
      return t('batch.kind.returned', 'Put back');
    case 'used':
      return t('batch.kind.used', 'Used');
    case 'consumed':
      return t('batch.kind.consumed', 'Used to make');
    case 'written_off':
      return t('batch.kind.writtenOff', 'Written off');
    case 'sent_back':
      return t('batch.kind.sentBack', 'Sent back');
    case 'adjusted':
      return t('batch.kind.adjusted', 'Count difference');
    default:
      return t('batch.kind.moved', 'Moved');
  }
}

/** What an app is called here: its name where Adminium says it, else its key, shown as one; '-' is a table no app made. */
export function appWords(t: AddOnTranslate, apps: Readonly<Record<string, string>>, key: string): string {
  if (key === '-') return t('batch.paper.ownTable', 'A table of your own');
  return apps[key] ?? t('batch.paper.appKey', 'The app “{key}”', { key });
}

export interface MovementsProps {
  t: AddOnTranslate;
  /** Its levels, by key, and the place each lies in. */
  places: ReadonlyMap<string, string>;
  /** How many movements of each kind there are. */
  count: Readonly<Record<string, number>>;
  /** Those that name no paper, by app; and what the apps are called. */
  unnamed: Unnamed;
  apps: Readonly<Record<string, string>>;
  connectionId: string;
  when: (value: unknown) => string;
  phone: boolean;
}

export function Movements({ t, places, count, unnamed, apps, connectionId, when, phone }: MovementsProps): ReactNode {
  const locale = useLocaleTag();
  const read = useRead();
  const [which, setWhich] = useState<Which>('all');
  const [page, setPage] = useState(1);
  const levels = [...places.keys()];
  const of: DataFilter[] = [{ column: 'level_id', op: 'in', value: levels }, { column: 'kind', op: 'in', value: [...KINDS[which]] }];
  const list = useRecords('movements', { filter: of, sort: [{ column: 'id', direction: 'desc' }], page, pageSize: PAGE_SIZE, columns: ['id', 'level_id', 'kind', 'qty', 'by_app', 'source_table', 'source_row', 'note', 'by', 'at'], enabled: levels.length > 0 });
  const total = KINDS[which].reduce((sum, kind) => sum + (count[kind] ?? 0), 0);
  // The other half of each move on show, and the papers: read once the rows are here, never held open.
  const [into, setInto] = useState<ReadonlyMap<string, string>>(new Map());
  const [papers, setPapers] = useState<ReadonlyMap<string, Paper>>(new Map());
  const shown = list.rows.map((row) => text(row['id'])).join(',');
  useEffect(() => {
    if (shown === '') return;
    let live = true;
    const moved = list.rows.filter((row) => text(row['kind']) === 'moved_out').map((row) => text(row['id']));
    if (moved.length > 0) {
      void read
        .list('movements', { filter: [{ column: 'level_id', op: 'in', value: levels }, { column: 'pair_id', op: 'in', value: moved }], pageSize: PAGE_SIZE, columns: ['id', 'pair_id', 'level_id'] })
        .then(({ rows }) => (live ? setInto(new Map(rows.map((row) => [text(row['pair_id']), places.get(text(row['level_id'])) ?? '']))) : undefined))
        .catch(() => undefined);
    }
    void papersOf(t, read, connectionId, list.rows).then((found) => (live ? setPapers(found) : undefined));
    return () => {
      live = false;
    };
    // `shown` stands for the rows: they are a new list on every draw.
  }, [shown, connectionId, read, t]);

  const placeOf = (row: DataRow): string => {
    const from = places.get(text(row['level_id'])) ?? '';
    const to = into.get(text(row['id']));
    return text(row['kind']) !== 'moved_out' || to === undefined || to === '' ? from : t('batch.move.places', '{from} to {to}', { from, to });
  };
  const kindOf = (row: DataRow): ReactNode => {
    const Icon = lucideByName(ICON[text(row['kind'])] ?? 'arrow-right-left');
    return (
      <span className="inb-row">
        <Icon />
        {text(row['kind']) === 'made' && milli(row['qty']) < 0 ? t('batch.kind.takenBack', 'Taken back') : kindWords(t, text(row['kind']))}
      </span>
    );
  };
  const sumOf = (row: DataRow): ReactNode => <Figure>{text(row['kind']) === 'moved_out' ? amount(Math.abs(milli(row['qty'])), locale) : signed(milli(row['qty']), locale)}</Figure>;
  const paperIn = (row: DataRow): ReactNode => {
    const paper = paperOf(papers, row);
    const app = text(row['by_app']);
    // The row says which app it was, and that the number is there: never as if there were nothing behind it.
    if (paper === undefined && text(row['source_row']) !== '') return t('batch.paper.unread', 'Paper can\u2019t be shown');
    if (paper === undefined) return app === '' ? '\u2013' : t('batch.paper.kept', '{app}, number kept there', { app: appWords(t, apps, app) });
    return (
      <>
        {paper.to === undefined ? paper.words : <Link to={paper.to}>{paper.words}</Link>}
        {paper.who === undefined ? null : `, ${paper.who}`}
      </>
    );
  };
  const columns: TableColumn[] = [
    { key: 'at', label: t('batch.col.when', 'When'), render: (row) => when(row['at']) },
    {
      key: 'kind',
      label: t('batch.col.what', 'What'),
      render: kindOf,
    },
    { key: 'qty', label: t('batch.col.amount', 'Amount'), align: 'end', render: sumOf },
    { key: 'level_id', label: t('batch.col.place', 'Place'), render: placeOf },
    {
      key: 'source_row',
      label: t('batch.col.paper', 'Paper'),
      render: paperIn,
    },
    { key: 'by', label: t('batch.col.by', 'By'), render: (row) => text(row['by']) || '\u2013' },
  ];
  const from = (page - 1) * PAGE_SIZE + 1;
  // Whoever calls a batch back must not take this list for all there is to know.
  const all = amount(KINDS.all.reduce((sum, kind) => sum + (count[kind] ?? 0), 0) * 1000, locale);
  const sumOfN = (rows: Unnamed): string => amount(rows.reduce((sum, one) => sum + one.n, 0) * 1000, locale);
  const kept = unnamed.filter((one) => one.app !== null);
  const early = unnamed.filter((one) => one.app === null);
  const gaps = [
    ...(kept.length === 0 ? [] : [t('batch.moves.kept', 'No number shown for {count} of {all} movements: {apps}. The number is kept there: look it up by day and amount.', { count: sumOfN(kept), all, apps: kept.map((one) => `${appWords(t, apps, one.app ?? '-')} (${amount(one.n * 1000, locale)})`).join(', ') })]),
    ...(early.length === 0 ? [] : [t('batch.moves.early', 'No paper noted for {count} of {all} movements: Inventory did not write it down yet.', { count: sumOfN(early), all })]),
  ];
  const choice = (
    <SegmentedControl
      aria-label={t('batch.moves.which', 'Which movements')}
      value={which}
      onValueChange={(next) => {
        setWhich(next as Which);
        setPage(1);
      }}
      options={[
        { value: 'all', label: t('batch.moves.all', 'Everything') },
        { value: 'in', label: t('batch.moves.in', 'Came in') },
        { value: 'out', label: t('batch.moves.out', 'Went out') },
        { value: 'moved', label: t('batch.moves.moved', 'Moved') },
      ]}
    />
  );
  return (
    <Card
      title={t('batch.moves.title', 'Where it came from, where it went')}
      padded={false}
      {...(phone ? {} : { actions: choice })}
    >
      {phone ? <div className="inb-pad inb-scroll">{choice}</div> : null}
      {gaps.length === 0 ? null : (
        <div className="inb-pad">
          {gaps.map((gap) => (
            <p key={gap} style={{ fontSize: 13 }}>
              {gap}
            </p>
          ))}
        </div>
      )}
      {phone && list.rows.length > 0 ? (
        list.rows.map((row) => (
          <div key={text(row['id'])} className="inb-item">
            <div className="inb-apart">
              {kindOf(row)}
              {sumOf(row)}
            </div>
            {paperOf(papers, row) === undefined && text(row['by_app']) === '' ? null : <div>{paperIn(row)}</div>}
            <div className="inb-small">
              {placeOf(row)} · {when(row['at'])}
            </div>
          </div>
        ))
      ) : (
        <DataTable columns={unsorted(columns)} rows={list.rows} loading={list.loading} cardsBelow={600} empty={<EmptyState compact title={t('batch.moves.none', 'Nothing here')} />} />
      )}
      {list.rows.length === 0 ? null : (
        <div className="inb-foot">
          <Stack direction="row" gap="md" align="center" justify="between" wrap>
            <span className="inb-small">{total >= from + list.rows.length - 1 ? t('batch.moves.range', '{from} to {to} of {all}', { from: amount(from * 1000, locale), to: amount((from + list.rows.length - 1) * 1000, locale), all: amount(total * 1000, locale) }) : null}</span>
            {page > 1 || list.hasMore ? <Pagination page={page} pageCount={Math.max(Math.ceil(total / PAGE_SIZE), list.hasMore ? page + 1 : page)} onPageChange={setPage} label={t('batch.moves.pages', 'Pages of movements')} previousLabel={t('shared.previous', 'Previous')} nextLabel={t('shared.next', 'Next')} pageLabel={(n) => t('shared.pageN', 'Page {n}', { n })} /> : null}
          </Stack>
        </div>
      )}
    </Card>
  );
}
