/**
 * THE BATCHES, AND ONE LOOKED UP BY ITS CODE.
 *
 * One line a batch and place, as the shelf has it. Whoever holds a jar in the
 * hand types what is printed on it; whoever opens the page from the overview
 * sees what expires soon, or what is stopped.
 */
import { useState, type ReactNode } from 'react';

import { Button, DataTable, EmptyState, Input, Link, Pagination, SegmentedControl, Stack, useAccess, useLocaleTag, useNavigate, useRecords, type AddOnTranslate, type DataFilter, type DataRow, type TableColumn } from '../shared/host.ts';
import { amount, milli, text, yes } from '../shared/amounts.ts';
import { Look, unsorted } from '../shared/look.tsx';
import { PageFrame } from '../shared/PageFrame.tsx';
import { FloorButtons } from '../shared/spots.tsx';
import { StateTag } from './state.tsx';

export const BATCHES = '/add-ons/inventory/inventory-batch';
export const TO_MAKE = '/add-ons/inventory/inventory-to-make';
export type Cut = 'here' | 'soon' | 'held';
const PAGE_SIZE = 50;
const SOON_DAYS = 30;

const day = (from: Date, days: number): string => {
  const at = new Date(from.getFullYear(), from.getMonth(), from.getDate() + days);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}-${String(at.getDate()).padStart(2, '0')}`;
};

function filterOf(cut: Cut, code: string): DataFilter[] {
  const named: DataFilter = { column: 'unassigned', op: 'eq', value: false };
  // A code typed is looked for among all of them, the used-up ones too: a recall asks for those.
  if (code !== '') return [named, { column: 'batch_code', op: 'contains', value: code.toUpperCase().replace(/[\s-]+/g, '') }];
  if (cut === 'held') return [named, { column: 'held_back', op: 'eq', value: true }];
  const here: DataFilter = { column: 'qty', op: 'gt', value: 0 };
  return cut === 'soon' ? [named, here, { column: 'expires_on', op: 'lte', value: day(new Date(), SOON_DAYS) }] : [named, here];
}

export function Batches({ t, start }: { t: AddOnTranslate; start: Cut }): ReactNode {
  const access = useAccess();
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const mayOpen = access.canRead('levels') && access.canRead('batches');
  const [cut, setCut] = useState<Cut>(start);
  const [code, setCode] = useState('');
  const [page, setPage] = useState(1);
  const levels = useRecords('levels', { filter: filterOf(cut, code.trim()), sort: [{ column: 'expires_on', direction: 'asc' }, { column: 'id', direction: 'asc' }], page, pageSize: PAGE_SIZE, columns: ['id', 'batch_id', 'batch_code', 'item_name', 'place_name', 'spot_id', 'spot_code', 'qty', 'set_aside', 'expires_on', 'held_back'], enabled: mayOpen });
  const ids = [...new Set(levels.rows.map((row) => text(row['batch_id'])))];
  // A place may be stopped alone: the line says what holds there, in the batch's word where it has one.
  const batches = useRecords('batches', { filter: [{ column: 'id', op: 'in', value: ids }], pageSize: PAGE_SIZE, columns: ['id', 'state'], enabled: mayOpen && ids.length > 0 });
  const stateOf = (row: DataRow): string => {
    if (!yes(row['held_back'])) return 'clear';
    const state = text(batches.rows.find((batch) => text(batch['id']) === text(row['batch_id']))?.['state']);
    return state === 'waiting' ? 'waiting' : 'blocked';
  };
  if (!mayOpen) return <PageFrame t={t} title={t('batch.list.title', 'Batches')} refused />;
  const date = (value: unknown): string => (text(value) === '' ? '\u2013' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${text(value).slice(0, 10)}T00:00:00Z`)));
  const figure = (value: unknown): string => (milli(value) === 0 ? '\u2013' : amount(milli(value), locale));
  const columns: TableColumn[] = [
    { key: 'batch_code', label: t('batch.col.batch', 'Batch'), render: (row) => <span className="inb-title">{text(row['batch_code'])}</span> },
    { key: 'item_name', label: t('batch.col.item', 'Item') },
    { key: 'place_name', label: t('batch.col.place', 'Place'), render: (row) => (text(row['spot_id']) === '' ? text(row['place_name']) : `${text(row['place_name'])} \u00b7 ${text(row['spot_code'])}`) },
    { key: 'qty', label: t('batch.col.here', 'Here'), align: 'end', render: (row) => figure(row['qty']) },
    { key: 'set_aside', label: t('batch.col.aside', 'Set aside'), align: 'end', render: (row) => figure(row['set_aside']) },
    { key: 'expires_on', label: t('batch.col.expires', 'Expires on'), render: (row) => date(row['expires_on']) },
    { key: 'held_back', label: t('batch.col.state', 'State'), render: (row) => <StateTag t={t} state={stateOf(row)} /> },
  ];
  return (
    <PageFrame t={t} title={t('batch.list.title', 'Batches')} error={levels.error} onRetry={levels.refetch} testId="inventory-batches" ways={<FloorButtons t={t} />} actions={access.canCreate('makings') ? <Button variant="secondary" onClick={() => void navigate({ to: TO_MAKE })}>{t('batch.list.toMake', 'To make')}</Button> : null}>
      <Look />
      <Stack direction="row" gap="md" align="end" justify="between" wrap>
        <div className="inb-scroll">
          <SegmentedControl
            aria-label={t('batch.list.which', 'Which batches')}
            value={cut}
            onValueChange={(next) => {
              setCut(next as Cut);
              setPage(1);
            }}
            options={[
              { value: 'here', label: t('batch.list.here', 'With stock') },
              { value: 'soon', label: t('batch.list.soon', 'Expiring within 30 days') },
              { value: 'held', label: t('batch.list.held', 'Not for sale') },
            ]}
          />
        </div>
        <Input
          aria-label={t('batch.list.find', 'Find a batch code')}
          placeholder={t('batch.list.find', 'Find a batch code')}
          value={code}
          onChange={(event) => {
            setCode(event.target.value);
            setPage(1);
          }}
        />
      </Stack>
      <DataTable
        columns={unsorted(columns)}
        rows={levels.rows}
        loading={levels.loading}
        cardsBelow={720}
        onRowClick={(row) => void navigate({ to: `${BATCHES}/${text(row['batch_id'])}` })}
        empty={<EmptyState title={code.trim() === '' ? t('batch.list.empty', 'No batch here') : t('batch.list.unknown', 'No batch has this code')} body={t('batch.list.emptyBody', 'Items marked "Kept in batches" get one with each delivery, or when you make them.')} />}
      />
      {page > 1 || levels.hasMore ? <Pagination page={page} pageCount={levels.hasMore ? page + 1 : page} onPageChange={setPage} label={t('batch.list.pages', 'Pages of batches')} previousLabel={t('shared.previous', 'Previous')} nextLabel={t('shared.next', 'Next')} pageLabel={(n) => t('shared.pageN', 'Page {n}', { n })} /> : null}
      <div className="inb-more">
        <Link to="/p/inventory-batches">{t('batch.list.more', 'More filters, and export')}</Link>
      </div>
    </PageFrame>
  );
}
