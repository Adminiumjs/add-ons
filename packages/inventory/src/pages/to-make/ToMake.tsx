/**
 * WHAT TO MAKE, beside what is on its way from suppliers.
 *
 * A made item stands here while it is at or below its reorder level or while
 * somebody waits for it; nobody ticks it off, the numbers do. What is bought
 * in stands beside it, because jam waits for sugar: which goes into which is
 * not known here, and the page says so.
 */
import { useState, type ReactNode } from 'react';

import { Button, Card, DataTable, EmptyState, Link, Stack, lucideByName, useAccess, useLocaleTag, useNavigate, useRecords, type AddOnTranslate, type DataFilter, type DataRow } from '../shared/host.ts';
import { amount, milli, text } from '../shared/amounts.ts';
import { Look, usePhone } from '../shared/look.tsx';
import { PageFrame } from '../shared/PageFrame.tsx';
import { AddDialog } from './AddDialog.tsx';
import { missing, together } from './missing.ts';

const PAGE_SIZE = 100;
const ORDERS = 20;
const BATCH = '/add-ons/inventory/inventory-batch';
const POINT = ['id', 'item_id', 'place_id', 'item_name', 'place_name', 'available', 'reorder_level', 'reorder_qty', 'to_order', 'blocked'];
const MADE: readonly DataFilter[] = [{ column: 'source', op: 'eq', value: 'made' }, { column: 'item_active', op: 'eq', value: true }];

export function ToMake({ t, startOpen, startItem }: { t: AddOnTranslate; startOpen: boolean; startItem: string }): ReactNode {
  const access = useAccess();
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const phone = usePhone();
  const mayOpen = access.canRead('stock_points') && access.canRead('items');
  const mayAdd = access.canCreate('makings');
  const seesOrders = access.canRead('po_lines') && access.canRead('purchase_orders');
  const [adding, setAdding] = useState<{ itemId?: string; placeId?: string; usually?: string } | null>(startOpen && mayAdd ? { itemId: startItem } : null);

  const byName = [{ column: 'item_name', direction: 'asc' as const }];
  const low = useRecords('stock_points', { filter: [...MADE, { column: 'low', op: 'eq', value: 1 }, { column: 'reorder_paused', op: 'eq', value: false }], sort: byName, pageSize: PAGE_SIZE, columns: POINT, enabled: mayOpen });
  const wanted = useRecords('stock_points', { filter: [...MADE, { column: 'to_order', op: 'gt', value: 0 }], sort: byName, pageSize: PAGE_SIZE, columns: POINT, enabled: mayOpen });
  const rows = together(low.rows, wanted.rows);
  const ids = rows.map((row) => text(row['id']));
  const waiting = useRecords('reservations', { filter: [{ column: 'stock_point_id', op: 'in', value: ids }, { column: 'state', op: 'in', value: ['waiting', 'ordered'] }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'id', direction: 'asc' }], pageSize: 199, columns: ['id', 'stock_point_id', 'for_label', 'qty'], enabled: mayOpen && ids.length > 0 && access.canRead('reservations') });
  const stoppedIn = rows.filter((row) => milli(row['blocked']) > 0).map((row) => text(row['id']));
  const stopped = useRecords('levels', { filter: [{ column: 'stock_point_id', op: 'in', value: stoppedIn }, { column: 'held_back', op: 'eq', value: true }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'id', direction: 'asc' }], pageSize: 199, columns: ['id', 'stock_point_id', 'batch_id', 'batch_code'], enabled: mayOpen && stoppedIn.length > 0 });
  const nothing = mayOpen && !low.loading && !wanted.loading && rows.length === 0;
  const anyMade = useRecords('items', { filter: [{ column: 'source', op: 'eq', value: 'made' }], pageSize: 1, columns: ['id'], enabled: nothing });

  const orders = useRecords('po_lines', { filter: [{ column: 'open_qty', op: 'gt', value: 0 }, { column: 'order_status', op: 'in', value: ['draft', 'sent', 'part_received'] }], sort: [{ column: 'id', direction: 'desc' }], pageSize: ORDERS, columns: ['id', 'po_id', 'item_id', 'item_name', 'open_qty', 'order_status', 'order_place_id'], enabled: mayOpen && seesOrders });
  const orderIds = [...new Set(orders.rows.map((row) => text(row['po_id'])))];
  const heads = useRecords('purchase_orders', { filter: [{ column: 'id', op: 'in', value: orderIds }], pageSize: ORDERS, columns: ['id', 'number', 'expected_on'], enabled: orderIds.length > 0 });
  const bought = useRecords('stock_points', { filter: [{ column: 'item_id', op: 'in', value: [...new Set(orders.rows.map((row) => text(row['item_id'])))] }], pageSize: 199, columns: ['id', 'item_id', 'place_id', 'available'], enabled: orders.rows.length > 0 });

  const title = t('made.title', 'To make');
  if (!mayOpen) return <PageFrame t={t} title={title} refused />;
  const n = (thousandths: number): string => amount(thousandths, locale);
  const PackagePlus = lucideByName('package-plus');
  const Stopped = lucideByName('octagon-x');
  const under = (row: DataRow): ReactNode => {
    const waits = waiting.rows.filter((hold) => text(hold['stock_point_id']) === text(row['id']));
    const first = waits[0];
    const sum = waits.filter((hold) => text(hold['for_label']) === text(first?.['for_label'])).reduce((all, hold) => all + milli(hold['qty']), 0);
    const others = new Set(waits.map((hold) => text(hold['for_label']))).size - 1;
    if (first !== undefined) {
      const order = text(first['for_label']) || t('made.somebodyBig', 'An order');
      return others > 0 ? t('made.waitsMore', '{order} waits for {n}, and {others, plural, one {# more} other {# more}}', { order, n: n(sum), others }) : t('made.waits', '{order} waits for {n}', { order, n: n(sum) });
    }
    return milli(row['available']) <= 0 ? t('made.none', 'None left') : t('made.low', 'Running low');
  };
  const stoppedLine = (row: DataRow): ReactNode =>
    milli(row['blocked']) <= 0 ? null : (
      <div className="inb-row">
        <span className="inb-tag inb-danger">
          <Stopped />
          {t('made.stoppedHere', '{n} more lie here, stopped:', { n: n(milli(row['blocked'])) })}
        </span>
        {stopped.rows
          .filter((level) => text(level['stock_point_id']) === text(row['id']))
          .slice(0, 3)
          .map((level) => (
            <Link key={text(level['id'])} to={`${BATCH}/${text(level['batch_id'])}`}>
              {text(level['batch_code'])}
            </Link>
          ))}
      </div>
    );
  const track = (row: DataRow): ReactNode => {
    const [has, level] = [Math.max(0, milli(row['available'])), milli(row['reorder_level'])];
    return level <= 0 ? null : (
      <div className="inb-track" aria-hidden="true">
        <div className="inb-fill" style={{ width: `${String(Math.min(100, Math.round((has / level) * 100)))}%` }} />
      </div>
    );
  };
  const usual = (row: DataRow): ReactNode => (milli(row['reorder_qty']) > 0 ? t('made.usually', 'usually {n}', { n: n(milli(row['reorder_qty'])) }) : null);
  const addButton = (row: DataRow): ReactNode => (
    <Button size="sm" variant="secondary" iconLeft={<PackagePlus className="size-4" />} onClick={() => setAdding({ itemId: text(row['item_id']), placeId: text(row['place_id']), usually: milli(row['reorder_qty']) > 0 ? String(milli(row['reorder_qty']) / 1000) : '' })}>
      {t('made.add', 'Add to stock')}
    </Button>
  );
  /** One item on a phone: its name and what is missing, the bar, and the button across. */
  const onPhone = (row: DataRow): ReactNode => (
    <div key={text(row['id'])} className="inb-item">
      <div className="inb-apart">
        <div>
          <div className="inb-title">{text(row['item_name'])}</div>
          <div className="inb-small">{text(row['place_name'])}</div>
        </div>
        <div className="inb-end">
          <div className="inb-title inb-much">{n(missing(row))}</div>
          <div className="inb-small">{t('made.missing', 'Missing')}</div>
        </div>
      </div>
      <div>{milli(row['reorder_level']) > 0 ? t('made.level', '{a} available, reorder level {b}', { a: n(Math.max(0, milli(row['available']))), b: n(milli(row['reorder_level'])) }) : t('made.orders.available', '{n} available', { n: n(Math.max(0, milli(row['available']))) })}</div>
      {track(row)}
      <div className="inb-row inb-small">
        <span>{under(row)}</span>
        <span>{usual(row)}</span>
      </div>
      {stoppedLine(row)}
      {mayAdd ? <div className="inb-wide">{addButton(row)}</div> : null}
    </div>
  );
  const add = mayAdd ? (
    <Button iconLeft={<PackagePlus className="size-4" />} onClick={() => setAdding({})}>
      {t('made.add', 'Add to stock')}
    </Button>
  ) : null;
  /** Drawn here and not with the kit's table: its columns are all as wide, and what an item says of itself needs more than a number does. */
  const table = (
    <table className="inb-table">
      <thead>
        <tr>
          <th scope="col">{t('made.item', 'Item')}</th>
          <th scope="col">{t('made.available', 'Available')}</th>
          <th scope="col" className="inb-end">
            {t('made.missing', 'Missing')}
          </th>
          {mayAdd ? (
            <th scope="col">
              <span className="sr-only">{t('made.add', 'Add to stock')}</span>
            </th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const [has, level] = [Math.max(0, milli(row['available'])), milli(row['reorder_level'])];
          return (
            <tr key={text(row['id'])}>
              <td>
                <div className="inb-title">{text(row['item_name'])}</div>
                <div className="inb-small">
                  {text(row['place_name'])} · {under(row)}
                </div>
                {stoppedLine(row)}
              </td>
              <td>
                {level > 0 ? t('made.of', '{a} of {b}', { a: n(has), b: n(level) }) : n(has)}
                {track(row)}
              </td>
              <td className="inb-end">
                <div className="inb-title inb-much">{n(missing(row))}</div>
                <div className="inb-small">{usual(row)}</div>
              </td>
              {mayAdd ? <td className="inb-end">{addButton(row)}</td> : null}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
  const due = (value: unknown): string => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${text(value).slice(0, 10)}T00:00:00Z`));
  const noneMade = nothing && !anyMade.loading && anyMade.rows.length === 0;

  return (
    <PageFrame
      t={t}
      title={title}
      subtitle={t('made.subtitle', 'Items you make yourselves')}
      backTo={access.canUpdate('settings') ? '/p/inventory-overview' : BATCH}
      error={low.error ?? wanted.error}
      onRetry={() => {
        low.refetch();
        wanted.refetch();
      }}
      testId="inventory-to-make"
      actions={phone ? null : add}
    >
      <Look />
      <div className="inb-side">
        <Card title={t('made.list', 'Make it')} description={t('made.listBody', 'Made here, at or below the reorder level')} padded={false}>
          {rows.length > 0 && !low.loading && !wanted.loading ? (
            phone ? rows.map(onPhone) : table
          ) : (
            <DataTable
              columns={[]}
              rows={[]}
              loading={low.loading || wanted.loading}
              empty={
                noneMade ? (
                  <EmptyState title={t('made.nothing', 'Nothing to make')} body={t('made.nothing.noItem', 'No item is set to "Made here" yet. You choose it on the item.')} actions={<Button variant="secondary" onClick={() => void navigate({ to: '/p/inventory-items' })}>{t('made.openItems', 'Open items')}</Button>} />
                ) : (
                  <EmptyState title={t('made.nothing', 'Nothing to make')} body={t('made.nothing.body', 'Every item you make is above its reorder level, and nobody waits for one.')} />
                )
              }
            />
          )}
        </Card>
        {!seesOrders ? null : (
          <Card title={t('made.orders', 'On order from suppliers')}>
            <Stack gap="none">
              {orders.rows.length === 0 ? <span className="inb-small">{t('made.orders.none', 'Nothing is on order.')}</span> : null}
              {orders.rows.map((line) => {
                const head = heads.rows.find((row) => text(row['id']) === text(line['po_id']));
                const draft = text(line['order_status']) === 'draft';
                const has = bought.rows.filter((row) => text(row['item_id']) === text(line['item_id'])).reduce((sum, row) => sum + Math.max(0, milli(row['available'])), 0);
                return (
                  <div key={text(line['id'])} className="inb-line">
                    <div>
                      <b>{text(line['item_name'])}</b>
                      <span className="inb-small">{t('made.orders.available', '{n} available', { n: n(has) })} · </span>
                      <Link to={`/p/inventory-purchase-orders/r/${text(line['po_id'])}`}>{text(head?.['number']) || t('made.orders.open', 'Open the order')}</Link>
                    </div>
                    <div className="inb-end">
                      <b>{draft ? '\u2013' : `+${n(milli(line['open_qty']))}`}</b>
                      {draft ? <span className="inb-warn">{t('made.orders.draft', 'Not sent yet')}</span> : text(head?.['expected_on']) === '' ? null : t('made.orders.due', 'due {day}', { day: due(head?.['expected_on']) })}
                    </div>
                  </div>
                );
              })}
              <div className="inb-line inb-small">{t('made.orders.note', 'What you buy in. Which of it goes into an item is not known here.')}</div>
            </Stack>
          </Card>
        )}
      </div>
      {!phone || add === null ? null : <div className="inb-bottom">{add}</div>}
      {adding === null ? null : <AddDialog t={t} onClose={() => setAdding(null)} {...adding} />}
    </PageFrame>
  );
}
