/** SHELVES SET UP A ROW AT A TIME: the first code, the last, and how many levels one stands high. */
import { useState, type ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, Input, NumberInput, Stack, Switch, asDataError, useAppToasts, useWrite, type AddOnTranslate, type Reads } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';
import { refusal } from '../shared/refusal.ts';
import { AREA_MAX, CODE_MAX, ROW_MAX, rowOf } from './codes.ts';

export function AddShelves({ t, read, placeId, placeName, onClose }: { t: AddOnTranslate; read: Reads; placeId: string; placeName: string; onClose: () => void }): ReactNode {
  const spots = useWrite('spots');
  const toasts = useAppToasts();
  const [area, setArea] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [levels, setLevels] = useState('');
  const [take, setTake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const row = rowOf(first, last, Number(levels) || 0);
  const wrong = row.ok
    ? null
    : row.why === 'empty'
      ? t('shelves.row.empty', 'Enter the code of the first shelf')
      : row.why === 'backwards'
        ? t('shelves.row.backwards', 'The last shelf comes before the first')
        : row.why === 'many'
          ? t('shelves.row.many', 'That is more than {max} shelves: add them in parts', { max: ROW_MAX })
          : row.why === 'long'
            ? t('shelves.row.long', 'A code can have up to {max} letters', { max: CODE_MAX })
            : t('shelves.row.apart', 'The two codes must end in a number and be the same before it, like A-01 and A-24');

  const save = async (): Promise<void> => {
    if (!row.ok) {
      setSaid(wrong);
      return;
    }
    setBusy(true);
    setSaid(null);
    try {
      // The walk goes on where the last shelf of this place ends it.
      const { rows } = await read.list('spots', { filter: [{ column: 'place_id', op: 'eq', value: placeId }, { column: 'walk', op: 'gt', value: 0 }], sort: [{ column: 'walk', direction: 'desc' }], pageSize: 1, columns: ['id', 'walk'] });
      const walked = Number(rows[0]?.['walk'] ?? 0);
      const made = await spots.createEach(row.codes.map((code, index) => ({ place_id: placeId, code, ...(area.trim() === '' ? {} : { area: area.trim() }), walk: walked + index + 1, first: take })));
      const missed = row.codes.filter((_code, index) => made[index]?.ok !== true);
      if (missed.length < row.codes.length) toasts.push({ variant: 'success', title: t('shelves.added', '{count, plural, one {# shelf} other {# shelves}} added', { count: row.codes.length - missed.length }) });
      if (missed.length === 0) onClose();
      else {
        const refused = made.find((one) => 'error' in one && !one.ok);
        const why = refused !== undefined && 'error' in refused ? refusal(t, refused.error).message : '';
        setSaid(t('shelves.missed', 'Not added: {codes}. {why}', { codes: `${missed.slice(0, 8).join(', ')}${missed.length > 8 ? ' \u2026' : ''}`, why }));
      }
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught)).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size="md">
      <DialogHeader title={t('shelves.add', 'Add shelves')} subtitle={placeName} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          <Input label={t('shelves.add.area', 'Area (optional)')} hint={t('shelves.add.areaHint', 'A hall, an aisle or a cold room. One area can be counted by itself.')} value={area} maxLength={AREA_MAX} disabled={busy} onChange={(event) => setArea(event.target.value)} />
          <div className="inb-two">
            <Input label={t('shelves.add.first', 'First shelf')} value={first} placeholder="A-01" dir="ltr" maxLength={CODE_MAX} disabled={busy} required onChange={(event) => setFirst(event.target.value)} />
            <Input label={t('shelves.add.last', 'Last shelf (optional)')} value={last} placeholder="A-24" dir="ltr" maxLength={CODE_MAX} disabled={busy} onChange={(event) => setLast(event.target.value)} />
          </div>
          <NumberInput label={t('shelves.add.levels', 'Levels on each, if you count them apart')} hint={t('shelves.add.levelsHint', 'With 4 levels, A-01 becomes A-01-1 to A-01-4.')} value={levels} whole disabled={busy} onChange={setLevels} />
          <Switch label={t('shelves.add.take', 'Take from these shelves before all others')} checked={take} disabled={busy} onCheckedChange={setTake} />
          {first.trim() === '' ? null : (
            <div className="inb-box" aria-live="polite" data-part="row-of-shelves">
              {row.ok ? (
                <>
                  <span className="inb-title">{t('shelves.add.count', '{count, plural, one {# shelf} other {# shelves}}', { count: row.codes.length })}</span>{' '}
                  <span dir="ltr">{row.codes.length > 6 ? `${row.codes.slice(0, 4).join(', ')} \u2026 ${text(row.codes.at(-1))}` : row.codes.join(', ')}</span>
                </>
              ) : (
                wrong
              )}
            </div>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button loading={busy} disabled={busy} onClick={() => void save()}>
          {row.ok && row.codes.length > 1 ? t('shelves.add.go', 'Add {count} shelves', { count: row.codes.length }) : t('shelves.add.one', 'Add the shelf')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
