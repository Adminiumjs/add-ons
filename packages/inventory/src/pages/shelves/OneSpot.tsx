/**
 * ONE SHELF, OR ONE PALLET: what lies there.
 *
 * On a shelf stand things by themselves and pallets with things on them; the
 * page shows both, apart. From here one goes on: put something here, carry
 * something away, count it, print its label. A shelf is taken out of use only
 * when nothing lies on it, and comes back with one tap.
 */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Card, DataTable, Dialog, DialogBody, DialogFooter, DialogHeader, EmptyState, Figure, Input, Link, NumberInput, Stack, StatusPill, Switch, asDataError, useAccess, useAppToasts, useLocaleTag, useNavigate, useRecord, useRecords, useWrite, type AddOnTranslate, type DataRow, type TableColumn } from '../shared/host.ts';
import { amount, milli, text, yes } from '../shared/amounts.ts';
import { Look } from '../shared/look.tsx';
import { PageFrame } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';
import { PUT_AWAY, SHELVES, SPOT_COLUMNS, isPallet } from '../shared/spots.tsx';
import { useAll } from '../shared/useAll.ts';
import { AREA_MAX, CODE_MAX } from './codes.ts';
import { PrintLabels } from './PrintLabels.tsx';

const LEVEL = ['id', 'spot_id', 'spot_code', 'lies_in_id', 'item_id', 'item_name', 'batch_id', 'batch_code', 'unassigned', 'expires_on', 'qty', 'set_aside', 'held_back'] as const;
const COUNTS = '/add-ons/inventory/inventory-counts';
const BATCH = '/add-ons/inventory/inventory-batch';

export function OneSpot({ t, spotId }: { t: AddOnTranslate; spotId: string }): ReactNode {
  const access = useAccess();
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const locale = useLocaleTag();
  const mayOpen = access.canRead('spots');
  const mayMove = access.canCreate('spot_moves');
  const mayEdit = access.canUpdate('spots');
  const mayCount = access.canCreate('counts');
  const found = useRecord('spots', mayOpen ? spotId : null);
  const spot = found.row;
  const pallet = spot !== null && isPallet(spot);
  const placeId = text(spot?.['place_id']);
  const places = useRecords('places', { filter: [{ column: 'id', op: 'eq', value: placeId }], pageSize: 1, columns: ['id', 'name'], enabled: placeId !== '' });
  const here = useAll('levels', { filter: [{ column: 'spot_id', op: 'eq', value: spotId }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'item_name', direction: 'asc' }, { column: 'expires_on', direction: 'asc' }], columns: LEVEL }, spot !== null);
  const pallets = useAll('spots', { filter: [{ column: 'lies_in_id', op: 'eq', value: spotId }, { column: 'state', op: 'eq', value: 'in_use' }], sort: [{ column: 'code', direction: 'asc' }], columns: SPOT_COLUMNS }, spot !== null && !pallet);
  const onPallets = useAll('levels', { filter: [{ column: 'lies_in_id', op: 'eq', value: spotId }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'item_name', direction: 'asc' }], columns: LEVEL }, spot !== null && !pallet);
  const shelfId = text(spot?.['lies_in_id']);
  const shelf = useRecords('spots', { filter: [{ column: 'id', op: 'eq', value: shelfId }], pageSize: 1, columns: ['id', 'code'], enabled: shelfId !== '' });
  const itemIds = [...new Set([...here.rows, ...onPallets.rows].map((level) => text(level['item_id'])))];
  const items = useRecords('items', { filter: [{ column: 'id', op: 'in', value: itemIds }], pageSize: 199, columns: ['id', 'unit', 'source', 'owner_name'], enabled: itemIds.length > 0 });
  const palletMoves = useWrite('pallet_moves');
  const [dialog, setDialog] = useState<'edit' | 'print' | 'away' | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const title = spot === null ? t('shelves.col.shelf', 'Shelf') : pallet ? (text(spot['kind']) === 'box' ? t('shelves.one.box', 'Box {code}', { code: text(spot['code']) }) : t('floor.spot.pallet', 'Pallet {code}', { code: text(spot['code']) })) : t('shelves.one.shelf', 'Shelf {code}', { code: text(spot['code']) });
  if (!mayOpen) return <PageFrame t={t} title={title} backTo={SHELVES} refused />;
  if (found.loading) return <PageFrame t={t} title={title} backTo={SHELVES} loading />;
  if (spot === null) {
    return (
      <PageFrame t={t} title={title} backTo={SHELVES} error={found.error} onRetry={found.refetch}>
        <EmptyState title={t('shelves.gone.title', 'This shelf is not there')} body={t('shelves.gone.body', 'It may have been removed, or you may not be able to see it.')} />
      </PageFrame>
    );
  }
  const placeName = text(places.rows[0]?.['name']);
  const area = text(spot['area']);
  const outOfUse = text(spot['state']) === 'gone';
  // Empty only once all of it was read.
  const known = !here.loading && !pallets.loading && here.error === null && pallets.error === null;
  const empty = known && here.rows.length === 0 && pallets.rows.length === 0;
  const itemOf = (level: DataRow): DataRow | undefined => items.rows.find((item) => text(item['id']) === text(level['item_id']));
  const day = (value: unknown): string => (text(value) === '' ? '\u2013' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(`${text(value).slice(0, 10)}T00:00:00Z`)));
  const anyBatch = [...here.rows, ...onPallets.rows].some((level) => !yes(level['unassigned']));
  const columns: TableColumn[] = [
    {
      key: 'item_name',
      label: t('shelves.one.item', 'Item'),
      sortable: false,
      render: (level) => (
        <Stack gap="xs">
          <span className="font-semibold text-fg">{text(level['item_name'])}</span>
          {text(itemOf(level)?.['source']) === 'theirs' ? <span className="text-body-sm text-fg-muted">{t('floor.belongs', 'Belongs to {owner}', { owner: text(itemOf(level)?.['owner_name']) || t('floor.somebody', 'somebody else') })}</span> : null}
        </Stack>
      ),
    },
    ...(anyBatch
      ? [
          {
            key: 'batch_code',
            label: t('shelves.one.batch', 'Batch'),
            sortable: false,
            render: (level: DataRow) =>
              yes(level['unassigned']) ? (
                '\u2013'
              ) : (
                <Stack direction="row" gap="xs" align="center" wrap>
                  <Link to={`${BATCH}/${text(level['batch_id'])}`}>
                    <span dir="ltr">{text(level['batch_code'])}</span>
                  </Link>
                  {yes(level['held_back']) ? <StatusPill status="stopped" tone="danger">{t('shelves.one.stopped', 'Stopped')}</StatusPill> : null}
                </Stack>
              ),
          },
          { key: 'expires_on', label: t('shelves.one.expires', 'Expires'), sortable: false, render: (level: DataRow) => day(level['expires_on']) },
        ]
      : []),
    {
      key: 'qty',
      label: t('shelves.one.qty', 'Quantity'),
      align: 'end',
      sortable: false,
      render: (level) => (
        <Stack gap="xs" align="end">
          <Figure>
            {amount(milli(level['qty']), locale)} {text(itemOf(level)?.['unit'])}
          </Figure>
          {milli(level['set_aside']) > 0 ? <span className="text-body-sm text-fg-muted">{t('shelves.one.aside', '{qty} set aside', { qty: amount(milli(level['set_aside']), locale) })}</span> : null}
        </Stack>
      ),
    },
  ];

  const setState = async (state: 'gone' | 'in_use'): Promise<void> => {
    setDialog(null);
    setProblem(null);
    setBusy(true);
    try {
      if (!pallet) await palletMoves.create({ pallet_id: spotId, place_id: placeId, gone: state === 'gone' });
      else if (state === 'gone') await palletMoves.create({ pallet_id: spotId, place_id: placeId, gone: true });
      else await palletMoves.create({ code: text(spot['code']), kind: text(spot['kind']), place_id: placeId });
      toasts.push({ variant: 'success', title: state === 'gone' ? t('shelves.one.away', '{code} is out of use', { code: text(spot['code']) }) : t('shelves.one.back', '{code} is in use again', { code: text(spot['code']) }) });
      if (state === 'gone') await navigate({ to: SHELVES, search: { place: placeId } });
      else found.refetch();
    } catch (caught) {
      const error = asDataError(caught);
      setProblem(error.code === 'POSTING_REFUSED' && error.details?.['reason'] === 'not-allowed' ? t('shelves.one.notEmpty', 'Something still lies there: move it first.') : refusal(t, error).message);
    } finally {
      setBusy(false);
    }
  };
  const mayAway = pallet ? mayMove : mayEdit;
  const table = (rows: readonly DataRow[], loading: boolean, nothing: ReactNode): ReactNode => <DataTable columns={columns} rows={rows} loading={loading} cardsBelow={560} empty={nothing} />;
  return (
    <PageFrame
      t={t}
      title={title}
      subtitle={[placeName, area].filter((part) => part !== '').join(' \u00b7 ')}
      backTo={`${SHELVES}?place=${encodeURIComponent(placeId)}`}
      error={here.error ?? pallets.error ?? onPallets.error}
      onRetry={() => (here.refetch(), pallets.refetch(), onPallets.refetch())}
      testId="inventory-shelf"
      actions={
        <>
          <Button variant="secondary" onClick={() => setDialog('print')}>
            {t('shelves.one.print', 'Print label')}
          </Button>
          {mayEdit && !pallet && !outOfUse ? (
            <Button variant="secondary" onClick={() => setDialog('edit')}>
              {t('shelves.one.edit', 'Change')}
            </Button>
          ) : null}
        </>
      }
    >
      <Look />
      {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
      {outOfUse ? (
        <Alert
          tone="warn"
          title={t('shelves.one.outOfUse', 'This is out of use: nothing can be put here.')}
          {...(mayAway
            ? {
                action: (
                  <Button variant="secondary" size="sm" loading={busy} onClick={() => void setState('in_use')}>
                    {t('shelves.one.useAgain', 'Use it again')}
                  </Button>
                ),
              }
            : {})}
        />
      ) : null}
      <Card>
        <div className="inb-figures">
          <div className="inb-figure">
            <div className="inb-name">{pallet ? t('shelves.col.standsOn', 'Stands on') : t('shelves.col.area', 'Area')}</div>
            <div className="inb-big" dir="auto">
              {pallet ? shelfId === '' ? t('shelves.noShelf', 'No shelf') : <Link to={`${SHELVES}/${shelfId}`}>{text(shelf.rows[0]?.['code'])}</Link> : area === '' ? '\u2013' : area}
            </div>
          </div>
          <div className="inb-figure">
            <div className="inb-name">{t('shelves.one.items', 'Items')}</div>
            <div className="inb-big">{itemIds.length}</div>
          </div>
          {pallet ? null : (
            <div className="inb-figure">
              <div className="inb-name">{t('shelves.one.pallets', 'Pallets and boxes')}</div>
              <div className="inb-big">{pallets.rows.length}</div>
            </div>
          )}
          <div className="inb-figure">
            <div className="inb-name">{t('shelves.col.order', 'Taken from')}</div>
            <div className="inb-big">{yes(spot['first']) ? t('shelves.first', 'First') : text(spot['walk']) === '' ? '\u2013' : t('shelves.one.walk', 'No. {n}', { n: text(spot['walk']) })}</div>
            <div className="inb-small">{yes(spot['first']) ? t('shelves.one.firstSmall', 'before all other shelves') : text(spot['walk']) === '' ? null : t('shelves.one.walkSmall', 'on the walk through this place')}</div>
          </div>
        </div>
        {outOfUse ? null : (
          <div style={{ marginTop: 18 }}>
            <Stack direction="row" gap="sm" wrap>
              {mayMove ? <Button onClick={() => void navigate({ to: PUT_AWAY, search: { place: placeId, to: spotId } })}>{pallet ? t('shelves.one.putOn', 'Put something on it') : t('shelves.one.putHere', 'Put something here')}</Button> : null}
              {mayMove && (pallet || !empty) ? (
                <Button variant="secondary" onClick={() => void navigate({ to: PUT_AWAY, search: { place: placeId, from: spotId } })}>
                  {pallet ? t('shelves.one.move', 'Move it') : t('shelves.one.take', 'Move something from here')}
                </Button>
              ) : null}
              {mayCount ? (
                <Button variant="secondary" onClick={() => void navigate({ to: COUNTS, search: { start: '1', place: placeId, shelf: spotId } })}>
                  {t('shelves.one.count', 'Count what lies here')}
                </Button>
              ) : null}
              {mayAway ? (
                <Button variant="ghost" loading={busy} disabled={!empty} onClick={() => setDialog('away')}>
                  {t('shelves.one.takeAway', 'Take out of use')}
                </Button>
              ) : null}
            </Stack>
          </div>
        )}
      </Card>
      <Card title={pallet ? t('shelves.col.onIt', 'What lies on it') : t('shelves.one.byItself', 'On the shelf')} padded={false}>
        {table(here.rows, here.loading, <EmptyState compact title={t('shelves.empty', 'Empty')} body={pallet ? t('shelves.one.emptyPallet', 'Nothing lies on it.') : t('shelves.one.emptyShelf', 'Nothing lies here by itself.')} />)}
      </Card>
      {pallets.rows.map((one) => (
        <Card
          key={text(one['id'])}
          title={text(one['kind']) === 'box' ? t('shelves.one.box', 'Box {code}', { code: text(one['code']) }) : t('floor.spot.pallet', 'Pallet {code}', { code: text(one['code']) })}
          padded={false}
          actions={
            <Button variant="ghost" size="sm" onClick={() => void navigate({ to: `${SHELVES}/${text(one['id'])}` })}>
              {t('shelves.one.open', 'Open')}
            </Button>
          }
        >
          {table(onPallets.rows.filter((level) => text(level['spot_id']) === text(one['id'])), onPallets.loading, <EmptyState compact title={t('shelves.empty', 'Empty')} body={t('shelves.one.emptyPallet', 'Nothing lies on it.')} />)}
        </Card>
      ))}
      {dialog === 'edit' ? <EditShelf t={t} spot={spot} pallets={pallets.rows} onClose={() => setDialog(null)} onSaved={() => (setDialog(null), found.refetch())} /> : null}
      {dialog === 'print' ? <PrintLabels t={t} placeId={placeId} placeName={placeName} only={spot} onClose={() => setDialog(null)} /> : null}
      <Dialog open={dialog === 'away'} onOpenChange={(next) => (next ? undefined : setDialog(null))} size="sm">
        <DialogHeader title={t('shelves.away.title', 'Take {code} out of use?', { code: text(spot['code']) })} closeLabel={t('shared.close', 'Close')} />
        <DialogBody>{t('shelves.away.body', 'Nothing can be put there any more. What was booked there stays on record, and you can use it again later.')}</DialogBody>
        <DialogFooter>
          <Button variant="secondary" autoFocus onClick={() => setDialog(null)}>
            {t('shared.cancel', 'Cancel')}
          </Button>
          <Button onClick={() => void setState('gone')}>{t('shelves.one.takeAway', 'Take out of use')}</Button>
        </DialogFooter>
      </Dialog>
    </PageFrame>
  );
}

function EditShelf({ t, spot, pallets, onClose, onSaved }: { t: AddOnTranslate; spot: DataRow; pallets: readonly DataRow[]; onClose: () => void; onSaved: () => void }): ReactNode {
  const writes = useWrite('spots');
  const [code, setCode] = useState(text(spot['code']));
  const [area, setArea] = useState(text(spot['area']));
  const [walk, setWalk] = useState(text(spot['walk']));
  const [first, setFirst] = useState(yes(spot['first']));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const save = async (): Promise<void> => {
    if (code.trim() === '') {
      setSaid(t('shelves.edit.noCode', 'A shelf needs a code'));
      return;
    }
    setBusy(true);
    setSaid(null);
    try {
      const turn = { area: area.trim() === '' ? null : area.trim(), walk: walk === '' ? null : walk, first };
      await writes.update(text(spot['id']), { code: code.trim(), ...turn });
      // A pallet is taken from in its shelf's turn: what changes for the shelf changes for the pallets on it.
      if (pallets.length > 0) await writes.updateEach(pallets.map((one) => text(one['id'])), turn);
      onSaved();
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught)).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size="sm">
      <DialogHeader title={t('shelves.one.shelf', 'Shelf {code}', { code: text(spot['code']) })} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          <Input label={t('shelves.edit.code', 'Code')} value={code} dir="ltr" maxLength={CODE_MAX} disabled={busy} required {...(code.trim() === text(spot['code']) ? {} : { hint: t('shelves.edit.codeHint', 'Its label has the old code on it: print a new one.') })} onChange={(event) => setCode(event.target.value)} />
          <Input label={t('shelves.add.area', 'Area (optional)')} value={area} maxLength={AREA_MAX} disabled={busy} onChange={(event) => setArea(event.target.value)} />
          <NumberInput label={t('shelves.edit.walk', 'Number on the walk')} hint={t('shelves.edit.walkHint', 'Goods are taken, and counted, in this order.')} value={walk} whole disabled={busy} onChange={setWalk} />
          <Switch label={t('shelves.edit.first', 'Take from this shelf before all others')} checked={first} disabled={busy} onCheckedChange={setFirst} />
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button loading={busy} disabled={busy} onClick={() => void save()}>
          {t('shelves.edit.save', 'Save')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
