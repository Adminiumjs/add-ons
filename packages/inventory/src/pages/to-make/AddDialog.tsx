/**
 * WHAT WAS MADE GOES INTO STOCK: one row, and the page says before the tap
 * who has it at once.
 *
 * A code that exists already joins its batch, state and all, so the dialog
 * says when that batch is stopped, and that goods still to be checked cannot
 * join one that is on sale. Goods an app books in by itself are warned
 * of, because booked by hand as well they would be there twice.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { Alert, Button, DateInput, Dialog, DialogBody, DialogFooter, DialogHeader, Field, Input, NumberInput, SegmentedControl, Select, Stack, asDataError, lucideByName, useAccess, useAppToasts, useLocaleTag, useMoney, useRead, useRecords, useWrite, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { amount, milli, text, yes } from '../shared/amounts.ts';
import { Touch } from '../shared/look.tsx';
import { QtyInput } from '../shared/QtyInput.tsx';
import { refusal } from '../shared/refusal.ts';
import { NOT_KNOWN, fromApp, type FromApp } from './from-app.ts';
import { whoGets } from './missing.ts';

const CODE_MAX = 40;
/** A code as the books keep it: letters large, no dashes, no spaces. */
export const codeOf = (typed: string): string => typed.toUpperCase().replace(/[\s-]+/g, '');

export interface AddDialogProps {
  t: AddOnTranslate;
  onClose: () => void;
  /** The line it was opened from. */
  itemId?: string;
  placeId?: string;
  usually?: string;
}

export function AddDialog({ t, onClose, itemId = '', placeId = '', usually = '' }: AddDialogProps): ReactNode {
  const access = useAccess();
  const read = useRead();
  const toasts = useAppToasts();
  const locale = useLocaleTag();
  const cash = useMoney();
  const makings = useWrite('makings');
  const seesCost = access.canRead('items', ['cost_avg']) && access.canRead('makings', ['unit_cost']);
  const mayTakeBack = access.canUpdate('makings');
  const items = useRecords('items', { filter: [{ column: 'source', op: 'eq', value: 'made' }, { column: 'active', op: 'eq', value: true }], sort: [{ column: 'name', direction: 'asc' }], pageSize: 199, columns: ['id', 'name', 'unit', 'decimals', 'tracks_batches', ...(seesCost ? ['cost_avg'] : [])] });
  const places = useRecords('places', { filter: [{ column: 'active', op: 'eq', value: true }], sort: [{ column: 'name', direction: 'asc' }], pageSize: 199, columns: ['id', 'name'] });
  const settings = useRecords('settings', { pageSize: 1, columns: ['default_place_id'] });
  const [chosen, setChosen] = useState(itemId);
  const [placed, setPlaced] = useState(placeId);
  const [qty, setQty] = useState(usually);
  const [cost, setCost] = useState('');
  const [code, setCode] = useState('');
  const [expires, setExpires] = useState('');
  const [state, setState] = useState<'clear' | 'waiting'>('clear');
  const [app, setApp] = useState<FromApp>(NOT_KNOWN);
  const [asked, setAsked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [Icon, Check] = [lucideByName('package-plus'), lucideByName('check')];

  const item: DataRow | undefined = items.rows.find((row) => text(row['id']) === chosen);
  const place = placed !== '' ? placed : text(settings.rows[0]?.['default_place_id']);
  const placeName = text(places.rows.find((row) => text(row['id']) === place)?.['name']);
  const batches = yes(item?.['tracks_batches']);
  const kept = codeOf(code);
  const known = useRecords('batches', { filter: [{ column: 'item_id', op: 'eq', value: chosen }, { column: 'code', op: 'eq', value: kept }], pageSize: 1, columns: ['id', 'code', 'state', 'expires_on'], enabled: batches && chosen !== '' && kept !== '' });
  const batch = batches && kept !== '' ? known.rows.find((row) => text(row['code']) === kept) : undefined;
  const joined = batch === undefined ? null : text(batch['state']);
  const date = text(batch?.['expires_on']).slice(0, 10);
  const here = chosen !== '' && place !== '';
  const points = useRecords('stock_points', { filter: [{ column: 'item_id', op: 'eq', value: chosen }, { column: 'place_id', op: 'eq', value: place }], pageSize: 1, columns: ['id', 'available'], enabled: here });
  const pointId = text(points.rows[0]?.['id']);
  // One place can be stopped while the batch is good, and the other way round: what lies here says it, and only without that the batch.
  const lies = useRecords('levels', { filter: [{ column: 'batch_id', op: 'eq', value: text(batch?.['id']) }, { column: 'stock_point_id', op: 'eq', value: pointId }], pageSize: 1, columns: ['id', 'held_back'], enabled: batch !== undefined && pointId !== '' });
  const level = batch === undefined || pointId === '' ? undefined : lies.rows[0];
  const stops = level === undefined ? joined !== null && joined !== 'clear' : yes(level['held_back']);
  const held = !stops ? null : joined === 'waiting' ? 'waiting' : 'blocked';
  // Goods that wait for a check never join goods on sale: they would be sold with them.
  const apart = batch !== undefined && held === null && state === 'waiting';
  const ownCode = t('made.joins.good', 'Batch {code} is good to use. Goods that wait for a check need a code of their own.', { code: kept });
  const waits = useRecords('reservations', { filter: [{ column: 'stock_point_id', op: 'eq', value: pointId }, { column: 'state', op: 'in', value: ['waiting', 'ordered'] }, { column: 'qty', op: 'gt', value: 0 }], sort: [{ column: 'id', direction: 'asc' }], pageSize: 100, columns: ['id', 'for_label', 'qty', 'aside'], enabled: here && pointId !== '' && access.canRead('reservations') });

  useEffect(() => {
    setApp(NOT_KNOWN);
    if (chosen === '' || !access.canRead('movements')) return;
    let live = true;
    void fromApp(read, chosen)
      .then((found) => (live ? setApp(found) : undefined))
      .catch(() => undefined);
    return () => {
      live = false;
    };
    // What the reader may read does not change while the dialog is open.
  }, [read, chosen]);

  const n = (thousandths: number): string => amount(thousandths, locale);
  const gets = useMemo(() => whoGets(milli(qty), milli(points.rows[0]?.['available']), waits.rows.filter((row) => yes(row['aside']))), [qty, points.rows, waits.rows]);
  const same = batch === undefined ? undefined : app.batches.get(text(batch['id']));
  const warns = same !== undefined || app.last;
  const wrong = { item: chosen === '', place: place === '', qty: milli(qty) <= 0, code: batches && kept === '', apart };

  const takeBack = async (id: string): Promise<void> => {
    try {
      await makings.update(id, { voided_at: new Date().toISOString() });
      toasts.push({ variant: 'success', title: t('made.takenBack', 'Taken back: it is not in stock any more') });
    } catch (caught) {
      toasts.push({ variant: 'error', title: refusal(t, asDataError(caught)).message });
    }
  };
  const save = async (): Promise<void> => {
    setAsked(true);
    setSaid(null);
    if (Object.values(wrong).some(Boolean)) return;
    setBusy(true);
    try {
      const { row } = await makings.create({
        item_id: chosen,
        place_id: place,
        qty,
        state: held === null ? state : 'clear',
        ...(batches ? { batch_code: kept, ...((date || expires) === '' ? {} : { expires_on: date || expires }) } : {}),
        ...(seesCost && cost !== '' ? { unit_cost: cost } : {}),
      });
      const first = held === null && state === 'clear' ? gets.got[0] : undefined;
      toasts.push({
        variant: 'success',
        title: t('made.done', '{n} are in stock in {place}', { n: n(milli(qty)), place: placeName }),
        ...(first === undefined ? {} : { description: t('made.doneFor', '{n} set aside for {order}.', { n: n(first.qty), order: first.label || t('made.somebody', 'an order') }) }),
        ...(mayTakeBack ? { action: { label: t('made.takeBack', 'Take back'), onAction: () => void takeBack(text(row['id'])) } } : {}),
      });
      onClose();
    } catch (caught) {
      const error = asDataError(caught);
      // Asked for no code though one was typed: that batch was let go, or begun, a moment ago.
      setSaid(kept !== '' && state === 'waiting' && error.details?.['reason'] === 'needs-batch' ? ownCode : refusal(t, error).message);
      setBusy(false);
    }
  };

  const unit = text(item?.['unit']);
  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size="lg">
      <DialogHeader icon={<Icon className="size-4" />} tone="accent" title={t('made.add', 'Add to stock')} subtitle={t('made.addSubtitle', 'What you have made goes into stock')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          {held === null ? null : (
            <Alert
              tone={held === 'waiting' ? 'warn' : 'danger'}
              title={held === 'waiting' ? t('made.joins.waiting', 'Batch {code} is waiting for a check', { code: kept }) : t('made.joins.stopped', 'Batch {code} is stopped', { code: kept })}
              body={held === 'waiting' ? t('made.joins.waitingBody', 'What you add to it waits as well.') : t('made.joins.stoppedBody', 'What you add to it is stopped as well. Give it a new code if it is good.')}
            />
          )}
          {!warns ? null : (
            <Alert
              tone="warn"
              title={same !== undefined ? t('made.app.batch', 'Batch {code} already came from an app, {n} on {day}', { code: kept, n: n(same.qty), day: same.at === '' ? '\u2013' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(same.at)) }) : t('made.app.last', 'Goods of this item last came from an app')}
              body={t('made.app.anyway', 'Book by hand anyway?')}
            />
          )}
          <div className="inb-two">
            <Select label={t('made.item', 'Item')} value={chosen} disabled={busy} onChange={(event) => setChosen(event.target.value)} options={[{ value: '', label: t('made.chooseItem', 'Choose an item') }, ...items.rows.map((row) => ({ value: text(row['id']), label: text(row['name']) }))]} {...(asked && wrong.item ? { error: t('made.chooseItem', 'Choose an item') } : {})} />
            <Select label={t('made.place', 'Place')} value={place} disabled={busy} onChange={(event) => setPlaced(event.target.value)} options={[{ value: '', label: t('made.choosePlace', 'Choose a place') }, ...places.rows.map((row) => ({ value: text(row['id']), label: text(row['name']) }))]} {...(asked && wrong.place ? { error: t('made.choosePlace', 'Choose a place') } : {})} />
            <QtyInput labelled label={t('made.qty', 'How many')} value={qty} onChange={setQty} decimals={Number(item?.['decimals'] ?? 0)} {...(unit === '' ? {} : { unit })} disabled={busy} {...(asked && wrong.qty ? { error: t('made.howMany', 'Enter how many') } : {})} />
            {seesCost ? <NumberInput label={t('made.cost', 'Cost of one')} value={cost} onChange={setCost} decimals={4} disabled={busy} {...(milli(item?.['cost_avg']) > 0 ? { hint: t('made.costHint', 'Left empty, the average of {cost} stands.', { cost: cash(item?.['cost_avg']) }) } : {})} /> : null}
            {!batches ? null : (
              <>
                <Input label={t('made.batch', 'Batch')} value={code} maxLength={CODE_MAX} disabled={busy} onChange={(event) => setCode(event.target.value)} {...(apart ? { error: ownCode } : asked && wrong.code ? { error: t('made.batchMissing', 'Enter a code for the batch') } : { hint: t('made.batchHint', 'A code that exists already adds to that batch.') })} />
                <Field label={t('made.expires', 'Expires on')}>
                  <DateInput value={date || expires} disabled={busy || date !== ''} onChange={(event) => setExpires(event.target.value)} />
                </Field>
              </>
            )}
          </div>
          <Field label={t('made.itIs', 'It is')}>
            {held !== null ? (
              <span className="inb-title">{held === 'waiting' ? t('made.itIs.waitingToo', 'Waiting for a check, as the batch is') : t('made.itIs.stoppedToo', 'Stopped, as the batch is')}</span>
            ) : (
              <SegmentedControl aria-label={t('made.itIs', 'It is')} value={state} disabled={busy} onValueChange={(value) => setState(value === 'waiting' ? 'waiting' : 'clear')} options={[{ value: 'clear', label: t('made.itIs.good', 'Good to use') }, { value: 'waiting', label: t('made.itIs.waiting', 'Waiting for a check') }]} />
            )}
          </Field>
          {milli(qty) <= 0 || !here ? null : (
            <div className="inb-box" aria-live="polite">
              {held !== null || state === 'waiting' ? (
                <Touch icon="hourglass" tone="warn" title={held === null ? t('made.box.notYet', 'Not for sale until it is checked') : t('made.box.notUntil', 'Not for sale until the batch is let go')}>
                  {gets.got[0] === undefined ? null : t('made.box.waitsOn', '{order} goes on waiting for {n}.', { order: gets.got[0].label || t('made.somebodyBig', 'An order'), n: n(gets.got[0].qty) })}
                </Touch>
              ) : gets.got.length === 0 ? (
                <Touch icon="store" tone="pos" title={t('made.box.sale', '{n} more can be sold', { n: n(gets.rest) })} />
              ) : (
                gets.got.map((one, index) => (
                  <Touch key={one.label} icon="archive" tone="pos" title={t('made.box.aside', '{n} are set aside for {order} at once', { n: n(one.qty), order: one.label || t('made.somebody', 'an order') })}>
                    {index === gets.got.length - 1 ? t('made.box.rest', '{n} more can be sold.', { n: n(gets.rest) }) : null}
                  </Touch>
                ))
              )}
            </div>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button loading={busy} disabled={busy} iconLeft={<Check className="size-4" />} onClick={() => void save()}>
          {warns ? t('made.app.go', 'Book anyway') : t('made.add', 'Add to stock')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
