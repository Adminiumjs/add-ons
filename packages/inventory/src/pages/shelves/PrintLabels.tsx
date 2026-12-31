/** LABELS FOR A PLACE'S SHELVES, OR ONE AREA OF IT, OR ITS PALLETS: on sheets of fourteen, or on a roll. */
import { useEffect, useState, type ReactNode } from 'react';

import { Alert, Button, Dialog, DialogBody, DialogFooter, DialogHeader, RadioCard, RadioGroup, Select, Stack, asDataError, listAll, useRead, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';
import { refusal } from '../shared/refusal.ts';
import { inPlace, isPallet } from '../shared/spots.tsx';
import { labelPage, printPage, type Label, type Paper } from './labels.ts';

const under = (spot: DataRow, placeName: string): string => [text(spot['area']), placeName].filter((part) => part !== '').join(' \u00b7 ');
export const labelOf = (spot: DataRow, placeName: string): Label => ({ code: text(spot['code']), under: isPallet(spot) ? placeName : under(spot, placeName) });

export function PrintLabels({ t, placeId, placeName, pallets = false, only, onClose }: { t: AddOnTranslate; placeId: string; placeName: string; pallets?: boolean; /** One shelf alone. */ only?: DataRow; onClose: () => void }): ReactNode {
  const read = useRead();
  const [spots, setSpots] = useState<readonly DataRow[] | null>(only === undefined ? null : [only]);
  const [area, setArea] = useState('');
  const [paper, setPaper] = useState<Paper>(only === undefined ? 'sheet' : 'roll');
  const [said, setSaid] = useState<string | null>(null);
  useEffect(() => {
    if (only !== undefined) return undefined;
    let live = true;
    void listAll(read, 'spots', { filter: [...inPlace(placeId), { column: 'kind', op: 'in', value: pallets ? ['pallet', 'box'] : ['fixed'] }], sort: [{ column: 'walk', direction: 'asc' }, { column: 'code', direction: 'asc' }], columns: ['id', 'code', 'kind', 'area', 'walk'] })
      .then((rows) => (live ? setSpots(rows) : undefined))
      .catch((caught: unknown) => (live ? setSaid(refusal(t, asDataError(caught)).message) : undefined));
    return () => {
      live = false;
    };
    // The shelf itself does not change while its label is printed.
  }, [read, t, placeId, pallets]);
  const areas = [...new Set((spots ?? []).map((spot) => text(spot['area'])).filter((name) => name !== ''))].sort((a, b) => a.localeCompare(b));
  const wanted = (spots ?? []).filter((spot) => area === '' || text(spot['area']) === area);
  return (
    <Dialog open onOpenChange={(next) => (next ? undefined : onClose())} size="md">
      <DialogHeader title={only === undefined ? t('shelves.print', 'Print labels') : t('shelves.printOne', 'Print the label of {code}', { code: text(only['code']) })} subtitle={placeName} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          {areas.length < 2 || pallets || only !== undefined ? null : <Select label={t('shelves.print.which', 'Which shelves')} value={area} onChange={(event) => setArea(event.target.value)} options={[{ value: '', label: t('shelves.print.all', 'All shelves of this place') }, ...areas.map((name) => ({ value: name, label: name }))]} />}
          <RadioGroup value={paper} onValueChange={(value) => setPaper(value === 'roll' ? 'roll' : 'sheet')} aria-label={t('shelves.print.paper', 'Paper')}>
            <RadioCard value="sheet" title={t('shelves.print.sheet', 'A4 sheet, 14 labels')} description={t('shelves.print.sheetBody', 'Each 99 by 38 mm, to peel off or to cut.')} />
            <RadioCard value="roll" title={t('shelves.print.roll', 'Label printer')} description={t('shelves.print.rollBody', 'One label of 100 by 50 mm after the other.')} />
          </RadioGroup>
          {spots === null ? null : <span className="text-body-sm text-fg-muted">{t('shelves.print.count', '{count, plural, one {# label} other {# labels}}', { count: wanted.length })}</span>}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button
          disabled={wanted.length === 0}
          loading={spots === null && said === null}
          onClick={() => {
            printPage(labelPage(t('shelves.print.title', 'Shelf labels'), wanted.map((spot) => labelOf(spot, placeName)), paper));
            onClose();
          }}
        >
          {t('shelves.print.go', 'Print')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
