/** A PALLET OR A BOX WITH A NUMBER OF ITS OWN: the next number is offered, and it may stand on a shelf at once. */
import { useEffect, useState, type ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, Input, SegmentedControl, Stack, asDataError, useRead, useWrite, type AddOnTranslate } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';
import { refusal } from '../shared/refusal.ts';
import { SpotField, openSpotWords, useOpenSpots, findSpot, type SpotRef } from '../shared/spots.tsx';
import { CODE_MAX, nextCode } from './codes.ts';

export function NewPallet({ t, placeId, onClose, onMade }: { t: AddOnTranslate; placeId: string; onClose: () => void; onMade: (spot: SpotRef) => void }): ReactNode {
  const read = useRead();
  const moves = useWrite('pallet_moves');
  const [kind, setKind] = useState<'pallet' | 'box'>('pallet');
  const [code, setCode] = useState<string | null>(null);
  const [offered, setOffered] = useState('');
  const [shelf, setShelf] = useState<SpotRef | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // Its number is its own in every place, or a pallet could not be carried to another: the last of all of them counts.
    void read
      .list('spots', { filter: [{ column: 'kind', op: 'eq', value: kind }], sort: [{ column: 'id', direction: 'desc' }], pageSize: 50, columns: ['id', 'code'] })
      .then(({ rows }) => (live ? setOffered(nextCode(rows.map((row) => text(row['code'])), kind === 'box' ? 'B-0001' : 'P-0001')) : undefined))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [read, kind]);
  const value = code ?? offered;
  const openSpots = useOpenSpots();

  const save = async (): Promise<void> => {
    const wanted = value.trim();
    if (wanted === '') {
      setSaid(t('shelves.pallet.noCode', 'Give it a number'));
      return;
    }
    if (openSpots.any()) {
      setSaid(openSpotWords(t));
      return;
    }
    setBusy(true);
    setSaid(null);
    try {
      await moves.create({ code: wanted, kind, place_id: placeId, ...(shelf === null ? {} : { to_spot_id: shelf.id }) });
      const made = await findSpot(read, placeId, wanted);
      if (made === null) onClose();
      else onMade({ id: text(made['id']), code: text(made['code']) });
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught)).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size="sm">
      <DialogHeader title={t('shelves.newPallet', 'New pallet')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          <SegmentedControl aria-label={t('shelves.col.kind', 'Kind')} value={kind} disabled={busy} onValueChange={(next) => (setKind(next === 'box' ? 'box' : 'pallet'), setCode(null))} options={[{ value: 'pallet', label: t('shelves.kind.pallet', 'Pallet') }, { value: 'box', label: t('shelves.kind.box', 'Box') }]} />
          <Input label={t('shelves.pallet.code', 'Number')} hint={t('shelves.pallet.codeHint', 'Print it as a label, or type the number that is already on it.')} value={value} dir="ltr" maxLength={CODE_MAX} disabled={busy} required onChange={(event) => setCode(event.target.value)} />
          <SpotField t={t} placeId={placeId} value={shelf} onChange={setShelf} onOpen={openSpots.mark('shelf')} label={t('shelves.pallet.shelf', 'Stands on shelf (optional)')} disabled={busy} />
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button loading={busy} disabled={busy} onClick={() => void save()}>
          {t('shelves.pallet.go', 'Make it')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
