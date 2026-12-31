/**
 * THE SHELVES OF A PLACE, AND ITS PALLETS.
 *
 * A place is kept by shelves from the moment somebody says so here. From then
 * on its goods lie on a shelf, on a pallet, or are not put away yet, and this
 * page says how many of each. A manager sets the shelves up a row at a time
 * and prints their labels; everybody else finds what lies where.
 */
import { useMemo, useState, type ReactNode } from 'react';

import { FindOrScan } from '../shared/FindOrScan.tsx';
import { Alert, Button, Card, DataTable, EmptyState, Figure, Pagination, SegmentedControl, Select, Stack, StatusPill, Tag, asDataError, useAccess, useAppToasts, useNavigate, useRead, useRecords, useWrite, type AddOnTranslate, type DataRow, type TableColumn } from '../shared/host.ts';
import { text, yes } from '../shared/amounts.ts';
import { Look, usePhone } from '../shared/look.tsx';
import { PageFrame } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { PUT_AWAY, SHELVES, SPOT_COLUMNS, inPlace } from '../shared/spots.tsx';
import { useAll } from '../shared/useAll.ts';
import { AddShelves } from './AddShelves.tsx';
import { NewPallet } from './NewPallet.tsx';
import { PrintLabels } from './PrintLabels.tsx';

const PAGE_SIZE = 50;

export function Shelves({ t, startPlace }: { t: AddOnTranslate; startPlace: string }): ReactNode {
  const access = useAccess();
  const read = useRead();
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const mayOpen = access.canRead('spots');
  const mayAdd = access.canCreate('spots');
  const mayMove = access.canCreate('spot_moves');
  const mayStart = access.canUpdate('places');
  const places = useRecords('places', { filter: [{ column: 'active', op: 'eq', value: true }], sort: [{ column: 'name', direction: 'asc' }], pageSize: 199, columns: ['id', 'name', 'shelves'], enabled: mayOpen });
  const placeWrites = useWrite('places');
  const kept = places.rows.filter((row) => yes(row['shelves']));
  const [chosen, setChosen] = useState(startPlace);
  const phone = usePhone();
  const [show, setShow] = useState<'fixed' | 'pallet'>('fixed');
  const [page, setPage] = useState(1);
  const [dialog, setDialog] = useState<'add' | 'pallet' | 'print' | null>(null);
  const [toStart, setToStart] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const place = kept.some((row) => text(row['id']) === chosen) ? chosen : text(kept[0]?.['id']);
  const placeName = text(kept.find((row) => text(row['id']) === place)?.['name']);
  const spots = useRecords('spots', {
    filter: [...inPlace(place), { column: 'kind', op: 'in', value: show === 'fixed' ? ['fixed'] : ['pallet', 'box'] }],
    sort: show === 'fixed' ? [{ column: 'walk', direction: 'asc' }, { column: 'code', direction: 'asc' }] : [{ column: 'code', direction: 'asc' }],
    page,
    pageSize: PAGE_SIZE,
    columns: SPOT_COLUMNS,
    enabled: place !== '',
  });
  const ids = spots.rows.map((row) => text(row['id']));
  // What lies on the shelves on show, and on the pallets that stand on them.
  const on = useAll('levels', { filter: [{ column: 'spot_id', op: 'in', value: ids }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'id', direction: 'asc' }], columns: ['id', 'spot_id', 'item_id'] }, ids.length > 0);
  const standing = useAll('spots', { filter: [{ column: 'lies_in_id', op: 'in', value: ids }, { column: 'state', op: 'eq', value: 'in_use' }], sort: [{ column: 'code', direction: 'asc' }], columns: ['id', 'code', 'lies_in_id'] }, show === 'fixed' && ids.length > 0);
  const under = [...new Set(spots.rows.map((row) => text(row['lies_in_id'])).filter((id) => id !== ''))];
  const shelvesUnder = useRecords('spots', { filter: [{ column: 'id', op: 'in', value: under }], pageSize: PAGE_SIZE, columns: ['id', 'code'], enabled: show === 'pallet' && under.length > 0 });
  const loose = useRecords('levels', { filter: [{ column: 'place_id', op: 'eq', value: place }, { column: 'spot_id', op: 'empty' }, { column: 'qty', op: 'gt', value: 0 }], pageSize: 100, columns: ['id', 'item_id'], enabled: place !== '' });
  const items = useMemo(() => {
    const out = new Map<string, Set<string>>();
    for (const level of on.rows) out.set(text(level['spot_id']), (out.get(text(level['spot_id'])) ?? new Set()).add(text(level['item_id'])));
    return out;
  }, [on.rows]);

  const title = t('shelves.title', 'Shelves');
  if (!mayOpen) return <PageFrame t={t} title={title} refused />;
  if (places.error !== null) return <PageFrame t={t} title={title} error={places.error} onRetry={places.refetch} />;
  if (places.loading) return <PageFrame t={t} title={title} loading />;

  const start = async (): Promise<void> => {
    if (toStart === '') return;
    setBusy(true);
    setProblem(null);
    try {
      await placeWrites.update(toStart, { shelves: true });
      setChosen(toStart);
      toasts.push({ variant: 'success', title: t('shelves.started', '{place} is kept by shelves now', { place: text(places.rows.find((row) => text(row['id']) === toStart)?.['name']) }) });
      setToStart('');
    } catch (caught) {
      setProblem(refusal(t, asDataError(caught)).message);
    } finally {
      setBusy(false);
    }
  };
  if (kept.length === 0) {
    return (
      <PageFrame t={t} title={title} testId="inventory-shelves">
        <Look />
        <Card>
          <EmptyState title={t('shelves.none.title', 'No place is kept by shelves yet')} body={t('shelves.none.body', 'With shelves, Inventory knows where in a place each thing lies: on a shelf, on a pallet, or not put away yet. What is in stock now stays as it is and counts as not put away.')} />
          {mayStart ? (
            <Stack gap="md" align="center">
              <div className="inb-start"><Select label={t('shelves.none.which', 'Which place has shelves?')} value={toStart} disabled={busy} onChange={(event) => setToStart(event.target.value)} options={[{ value: '', label: t('shelves.choosePlace', 'Choose a place') }, ...places.rows.map((row) => ({ value: text(row['id']), label: text(row['name']) }))]} /></div>
              {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
              <Button loading={busy} disabled={busy || toStart === ''} onClick={() => void start()}>
                {t('shelves.none.go', 'Keep it by shelves')}
              </Button>
            </Stack>
          ) : null}
        </Card>
      </PageFrame>
    );
  }

  const count = (id: string): number => items.get(id)?.size ?? 0;
  const holds = (row: DataRow): ReactNode => {
    if (on.loading || standing.loading || on.error !== null || standing.error !== null) return <span className="text-fg-muted">{'\u2026'}</span>;
    const n = count(text(row['id']));
    const pallets = standing.rows.filter((one) => text(one['lies_in_id']) === text(row['id']));
    return (
      <Stack direction="row" gap="xs" align="center" wrap>
        {n === 0 && pallets.length === 0 ? <span className="text-fg-muted">{t('shelves.empty', 'Empty')}</span> : null}
        {n > 0 ? <span>{t('shelves.items', '{count, plural, one {# item} other {# items}}', { count: n })}</span> : null}
        {pallets.slice(0, 3).map((one) => (
          <Tag key={text(one['id'])} tone="info">
            {text(one['code'])}
          </Tag>
        ))}
        {pallets.length > 3 ? <span className="text-fg-muted">+{pallets.length - 3}</span> : null}
      </Stack>
    );
  };
  const code = { key: 'code', label: show === 'fixed' ? t('shelves.col.shelf', 'Shelf') : t('shelves.col.pallet', 'Pallet'), sortable: false, render: (row: DataRow) => <span dir="ltr" className="inb-title"><Figure>{text(row['code'])}</Figure></span> };
  const columns: TableColumn[] =
    show === 'fixed'
      ? [
          code,
          { key: 'area', label: t('shelves.col.area', 'Area'), sortable: false, render: (row) => text(row['area']) || '\u2013' },
          { key: 'holds', label: t('shelves.col.holds', 'What lies there'), sortable: false, render: holds },
          { key: 'first', label: t('shelves.col.order', 'Taken from'), sortable: false, render: (row) => (yes(row['first']) ? <StatusPill status="first" tone="accent">{t('shelves.first', 'First')}</StatusPill> : text(row['walk']) === '' ? '\u2013' : t('shelves.walkNo', 'No. {n} on the walk', { n: text(row['walk']) })) },
        ]
      : [
          code,
          { key: 'kind', label: t('shelves.col.kind', 'Kind'), sortable: false, render: (row) => (text(row['kind']) === 'box' ? t('shelves.kind.box', 'Box') : t('shelves.kind.pallet', 'Pallet')) },
          { key: 'holds', label: t('shelves.col.onIt', 'What lies on it'), sortable: false, render: holds },
          { key: 'lies_in_id', label: t('shelves.col.standsOn', 'Stands on'), sortable: false, render: (row) => (text(row['lies_in_id']) === '' ? <span className="text-fg-muted">{t('shelves.noShelf', 'No shelf')}</span> : <span dir="ltr">{text(shelvesUnder.rows.find((one) => text(one['id']) === text(row['lies_in_id']))?.['code'])}</span>) },
        ];
  const looseItems = new Set(loose.rows.map((row) => text(row['item_id']))).size;
  const open = (row: DataRow): void => void navigate({ to: `${SHELVES}/${text(row['id'])}` });
  const addButton = show === 'fixed' ? (mayAdd ? <Button onClick={() => setDialog('add')}>{t('shelves.add', 'Add shelves')}</Button> : null) : mayMove ? <Button onClick={() => setDialog('pallet')}>{t('shelves.newPallet', 'New pallet')}</Button> : null;

  // On a phone the table is a list of cards itself.
  const table = (
    <DataTable
      columns={columns}
      rows={spots.rows}
      loading={spots.loading}
      cardsBelow={640}
      onRowClick={open}
      empty={
        show === 'fixed' ? (
          <EmptyState title={t('shelves.list.title', 'No shelves here yet')} body={mayAdd ? t('shelves.list.body', 'Add them a row at a time, print their labels, and stick them on.') : t('shelves.list.ask', 'A stock manager sets them up.')} {...(addButton === null ? {} : { actions: addButton })} />
        ) : (
          <EmptyState title={t('shelves.pallets.title', 'No pallets here')} body={t('shelves.pallets.body', 'A pallet or a box has a number of its own. What lies on it moves with it.')} {...(addButton === null ? {} : { actions: addButton })} />
        )
      }
    />
  );
  return (
    <PageFrame
      t={t}
      title={title}
      error={spots.error ?? on.error ?? standing.error}
      onRetry={() => (spots.refetch(), on.refetch(), standing.refetch())}
      testId="inventory-shelves"
      actions={addButton}
      ways={
        <>
          <Button variant="secondary" onClick={() => setDialog('print')}>
            {t('shelves.print', 'Print labels')}
          </Button>
          {mayMove ? (
            <Button variant="secondary" onClick={() => void navigate({ to: PUT_AWAY, search: { place } })}>
              {t('shelves.putAway', 'Put away and move')}
            </Button>
          ) : null}
        </>
      }
    >
      <Look />
      <Card>
        <div className="inb-two">
          <Select
            label={t('shelves.place', 'Place')}
            value={place}
            onChange={(event) => {
              setChosen(event.target.value);
              setPage(1);
            }}
            options={kept.map((row) => ({ value: text(row['id']), label: text(row['name']) }))}
          />
          <div className="inb-beside"><FindOrScan t={t} table="spots" name="code" codes={['code']} columns={SPOT_COLUMNS} where={inPlace(place)} onFound={open} hint={t('shelves.scan.hint', 'Scan the label of a shelf or a pallet to see what lies there.')} missing={(typed) => t('floor.spot.unknown', 'No shelf here has the code {code}', { code: typed })} /></div>
        </div>
      </Card>
      {looseItems === 0 ? null : (
        <Alert
          tone="info"
          title={loose.hasMore ? t('shelves.loose.many', 'More than {count} items here are not put away yet', { count: looseItems }) : t('shelves.loose', '{count, plural, one {# item} other {# items}} in this place not put away yet', { count: looseItems })}
          {...(mayMove
            ? {
                action: (
                  <Button variant="secondary" size="sm" onClick={() => void navigate({ to: PUT_AWAY, search: { place } })}>
                    {t('shelves.loose.go', 'Put away')}
                  </Button>
                ),
              }
            : {})}
        />
      )}
      <SegmentedControl
        aria-label={t('shelves.show', 'Show')}
        value={show}
        onValueChange={(value) => {
          setShow(value === 'pallet' ? 'pallet' : 'fixed');
          setPage(1);
        }}
        options={[
          { value: 'fixed', label: title },
          { value: 'pallet', label: t('shelves.pallets', 'Pallets and boxes') },
        ]}
      />
      {phone ? table : <Card padded={false}>{table}</Card>}
      {page > 1 || spots.hasMore ? <Pagination page={page} pageCount={spots.hasMore ? page + 1 : page} onPageChange={setPage} label={t('shelves.pages', 'Pages of shelves')} previousLabel={t('shared.previous', 'Previous')} nextLabel={t('shared.next', 'Next')} pageLabel={(n) => t('shared.pageN', 'Page {n}', { n })} /> : null}
      {dialog === 'add' ? <AddShelves t={t} read={read} placeId={place} placeName={placeName} onClose={() => setDialog(null)} /> : null}
      {dialog === 'pallet' ? <NewPallet t={t} placeId={place} onClose={() => setDialog(null)} onMade={(made) => void navigate({ to: `${SHELVES}/${made.id}` })} /> : null}
      {dialog === 'print' ? <PrintLabels t={t} placeId={place} placeName={placeName} pallets={show === 'pallet'} onClose={() => setDialog(null)} /> : null}
    </PageFrame>
  );
}
