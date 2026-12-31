/** One batch of a place, by its code: as it is scanned, or picked from the list. Two items may both have a batch with that code; then the item is asked for. */
import { useState, type ReactNode } from 'react';

import { Alert, SearchInput, Stack, asDataError, useRead, useRecords, type AddOnTranslate, type DataFilter, type DataRow } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';
import { codeOf } from '../shared/numbers.ts';
import { refusal } from '../shared/refusal.ts';

export interface BatchRef {
  id: string;
  code: string;
  item: string;
}

const COLUMNS = ['id', 'batch_id', 'batch_code', 'item_name'] as const;
/** A batch lies on several shelves, a level each: it is named once. */
const batchesIn = (levels: readonly DataRow[]): BatchRef[] => [...new Map(levels.map((level) => [text(level['batch_id']), { id: text(level['batch_id']), code: text(level['batch_code']), item: text(level['item_name']) }])).values()];
const label = (batch: BatchRef): string => `${batch.code} \u00b7 ${batch.item}`;

export function BatchPick({ t, placeId, disabled, onPick }: { t: AddOnTranslate; placeId: string; disabled: boolean; onPick: (batch: BatchRef) => void }): ReactNode {
  const read = useRead();
  const [typed, setTyped] = useState('');
  const [said, setSaid] = useState<string | null>(null);
  const term = codeOf(typed);
  const here: DataFilter[] = [{ column: 'place_id', op: 'eq', value: placeId }, { column: 'unassigned', op: 'eq', value: false }];
  const listed = useRecords('levels', { filter: [...here, { column: 'batch_code', op: 'contains', value: term }], sort: [{ column: 'batch_code', direction: 'asc' }], pageSize: 25, columns: COLUMNS, enabled: term.length >= 2 && placeId !== '' });
  const offered = term.length >= 2 ? batchesIn(listed.rows).slice(0, 8) : [];
  const submit = (value: string): void => {
    const picked = offered.find((batch) => `batch:${batch.id}` === value);
    if (picked !== undefined) return onPick(picked);
    const code = codeOf(value);
    if (code === '') return;
    setSaid(null);
    read
      .list('levels', { filter: [...here, { column: 'batch_code', op: 'eq', value: code }], pageSize: 100, columns: COLUMNS })
      .then(({ rows }) => {
        const found = batchesIn(rows);
        if (found.length === 1) onPick(found[0] as BatchRef);
        else setSaid(found.length === 0 ? t('counts.batchPick.none', 'No batch in this place has the code {code}', { code }) : t('counts.batchPick.several', 'Several items have a batch {code}: pick one from the list', { code }));
      })
      .catch((caught: unknown) => setSaid(refusal(t, asDataError(caught)).message));
  };
  return (
    <Stack gap="xs">
      <SearchInput value={typed} onChange={(event) => (setSaid(null), setTyped(event.target.value))} onSubmit={submit} options={offered.map((batch) => ({ value: `batch:${batch.id}`, label: label(batch) }))} placeholder={t('counts.start.batch', 'Scan or type the code of the batch')} aria-label={t('counts.start.batch', 'Scan or type the code of the batch')} dir="ltr" disabled={disabled} />
      {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
    </Stack>
  );
}
