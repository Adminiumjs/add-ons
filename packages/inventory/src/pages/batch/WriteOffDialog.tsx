/** Goods of one batch thrown away: how many, where, and why. The one way out for goods that are stopped. */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, Input, Select, Stack, asDataError, lucideByName, useAppToasts, useLocaleTag, useRecords, useWrite, type AddOnTranslate } from '../shared/host.ts';
import { amount, milli, text } from '../shared/amounts.ts';
import { QtyInput } from '../shared/QtyInput.tsx';
import { refusal } from '../shared/refusal.ts';

export interface WriteOffDialogProps {
  t: AddOnTranslate;
  onClose: (done: boolean) => void;
  batch: { id: string; code: string; item: string; itemId: string; unit: string; decimals: number };
  /** Where it lies, shelf by shelf where a place has some, and how much, in thousandths. */
  places: readonly { value: string; placeId: string; spotId: string; label: string; qty: number }[];
}

export function WriteOffDialog({ t, onClose, batch, places }: WriteOffDialogProps): ReactNode {
  const locale = useLocaleTag();
  const toasts = useAppToasts();
  const uses = useWrite('uses');
  const reasons = useRecords('reasons', { filter: [{ column: 'for', op: 'eq', value: 'write_off' }, { column: 'active', op: 'eq', value: true }], sort: [{ column: 'label', direction: 'asc' }], pageSize: 100, columns: ['id', 'label'] });
  const [place, setPlace] = useState(places[0]?.value ?? '');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const Icon = lucideByName('package-x');
  const at = places.find((one) => one.value === place);
  const here = at?.qty ?? 0;
  const wrong = milli(qty) <= 0 ? t('batch.off.howMany', 'Enter how many') : milli(qty) > here ? t('batch.off.tooMany', 'Only {n} lie here', { n: amount(here, locale) }) : null;
  const save = async (): Promise<void> => {
    setAsked(true);
    if (wrong !== null || at === undefined) return;
    setBusy(true);
    setSaid(null);
    try {
      await uses.create({ item_id: batch.itemId, batch_id: batch.id, place_id: at.placeId, ...(at.spotId === '' ? {} : { spot_id: at.spotId }), qty, kind: 'written_off', ...(reason === '' ? {} : { reason_id: reason }), ...(note.trim() === '' ? {} : { note: note.trim() }) });
      toasts.push({ variant: 'success', title: t('batch.off.done', '{n} of batch {code} written off', { n: amount(milli(qty), locale), code: batch.code }) });
      onClose(true);
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught)).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose(false))} size="sm">
      <DialogHeader icon={<Icon className="size-4" />} tone="danger" title={t('batch.off.title', 'Write off batch {code}', { code: batch.code })} subtitle={batch.item} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          <Select label={t('batch.col.place', 'Place')} value={place} disabled={busy} onChange={(event) => setPlace(event.target.value)} options={places.map((one) => ({ value: one.value, label: `${one.label} (${amount(one.qty, locale)})` }))} />
          <QtyInput labelled label={t('batch.off.qty', 'How many')} value={qty} onChange={setQty} decimals={batch.decimals} unit={batch.unit} disabled={busy} {...(asked && wrong !== null ? { error: wrong } : {})} />
          {reasons.rows.length === 0 ? null : <Select label={t('batch.off.reason', 'Reason')} value={reason} disabled={busy} onChange={(event) => setReason(event.target.value)} options={[{ value: '', label: t('batch.off.noReason', 'None') }, ...reasons.rows.map((row) => ({ value: text(row['id']), label: text(row['label']) }))]} />}
          <Input label={t('batch.off.note', 'Note')} value={note} maxLength={200} disabled={busy} onChange={(event) => setNote(event.target.value)} />
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose(false)}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button variant="destructive" loading={busy} disabled={busy} onClick={() => void save()}>
          {t('batch.off.go', 'Write off')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
