/**
 * FOUND BESIDE THE LIST: goods that lie on a shelf where the books hold none.
 *
 * A count's lines are what the books know. What somebody finds beside them is
 * written here with its shelf and its batch, and goes into the books together
 * with the count, as a difference like any other.
 *
 * Two things are asked before anything is written. Do the books hold this very
 * thing here after all? Then it becomes a line of the count. And do they hold
 * some of it that was never put away? Then it is most likely the same goods,
 * and counting it as more would book it twice.
 */
import { useState, type ReactNode } from 'react';

import { FindOrScan, ITEM_COLUMNS } from '../shared/FindOrScan.tsx';
import { Alert, Button, Card, DateInput, Dialog, DialogBody, DialogFooter, DialogHeader, Field, Figure, IconButton, Input, Stack, asDataError, lucideByName, useLocaleTag, useNavigate, useRead, useRecords, useWrite, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { amount, measured, milli, text, yes } from '../shared/amounts.ts';
import { codeOf } from '../shared/numbers.ts';
import { QtyInput } from '../shared/QtyInput.tsx';
import { refusal } from '../shared/refusal.ts';
import { useAll } from '../shared/useAll.ts';
import { PUT_AWAY, SpotField, type SpotRef } from '../shared/spots.tsx';

export interface FoundBesideProps {
  t: AddOnTranslate;
  countId: string;
  placeId: string;
  /** The place is kept by shelves: a find names the one it lies on. */
  shelved: boolean;
  /** The one shelf this count is about, where it is. */
  spot: SpotRef | null;
  /** Lines and finds can still be written. */
  open: boolean;
  asking: boolean;
  onAsk: (open: boolean) => void;
  onLine: (line: DataRow) => void;
  onChanged: () => void;
}

export function FoundBeside({ t, countId, placeId, shelved, spot, open, asking, onAsk, onLine, onChanged }: FoundBesideProps): ReactNode {
  const locale = useLocaleTag();
  const finds = useAll('finds', { filter: [{ column: 'count_id', op: 'eq', value: countId }], sort: [{ column: 'id', direction: 'asc' }], columns: ['id', 'item_id', 'batch_code', 'expires_on', 'spot_id', 'counted', 'status'] });
  const items = [...new Set(finds.rows.map((row) => text(row['item_id'])))];
  const names = useRecords('items', { filter: [{ column: 'id', op: 'in', value: items }], pageSize: 199, columns: ['id', 'name', 'unit'], enabled: items.length > 0 });
  const spots = [...new Set(finds.rows.map((row) => text(row['spot_id'])).filter((id) => id !== ''))];
  const codes = useRecords('spots', { filter: [{ column: 'id', op: 'in', value: spots }], pageSize: 199, columns: ['id', 'code'], enabled: spots.length > 0 });
  const writes = useWrite('finds');
  const [said, setSaid] = useState<string | null>(null);
  const Close = lucideByName('x');
  const remove = (id: string): void => {
    setSaid(null);
    writes
      .remove(id)
      .then(() => {
        finds.refetch();
        onChanged();
      })
      .catch((caught: unknown) => setSaid(refusal(t, asDataError(caught)).message));
  };
  return (
    <>
      {finds.rows.length === 0 ? null : (
        <Card title={t('counts.found.title', 'Found beside the list')} padded={false}>
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          {finds.rows.map((find) => {
            const item = names.rows.find((row) => text(row['id']) === text(find['item_id']));
            const where = text(codes.rows.find((row) => text(row['id']) === text(find['spot_id']))?.['code']);
            return (
              <div key={text(find['id'])} className="inb-item inb-apart">
                <div>
                  <div className="inb-title">{text(item?.['name'])}</div>
                  <span className="text-fg-muted">{[where, text(find['batch_code']) === '' ? '' : t('counts.batch', 'Batch {code}', { code: text(find['batch_code']) })].filter((part) => part !== '').join(' \u00b7 ')}</span>
                </div>
                <span className="inb-row">
                  <Figure>
                    <span dir="ltr">+{amount(milli(find['counted']), locale)}</span> {text(item?.['unit'])}
                  </Figure>
                  {open ? (
                    <IconButton label={t('counts.found.remove', 'Remove {item}', { item: text(item?.['name']) })} variant="ghost" onClick={() => remove(text(find['id']))}>
                      <Close />
                    </IconButton>
                  ) : null}
                </span>
              </div>
            );
          })}
        </Card>
      )}
      {asking ? (
        <FindDialog
          t={t}
          countId={countId}
          placeId={placeId}
          shelved={shelved}
          spot={spot}
          finds={finds.rows}
          onClose={() => onAsk(false)}
          onLine={(line) => {
            onAsk(false);
            onLine(line);
          }}
          onFound={() => {
            onAsk(false);
            finds.refetch();
            onChanged();
          }}
        />
      ) : null}
    </>
  );
}

const LEVEL = ['id', 'batch_code', 'unassigned', 'spot_id', 'qty'] as const;

function FindDialog({ t, countId, placeId, shelved, spot, finds: found, onClose, onLine, onFound }: { t: AddOnTranslate; countId: string; placeId: string; shelved: boolean; spot: SpotRef | null; finds: readonly DataRow[]; onClose: () => void; onLine: (line: DataRow) => void; onFound: () => void }): ReactNode {
  const read = useRead();
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const finds = useWrite('finds');
  const lines = useWrite('count_lines');
  const marks = useWrite('count_marks');
  const [item, setItem] = useState<DataRow | null>(null);
  const [where, setWhere] = useState<SpotRef | null>(spot);
  const [batch, setBatch] = useState('');
  const [expires, setExpires] = useState('');
  const [qty, setQty] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const batches = yes(item?.['tracks_batches']);
  // What the books hold of it in this place, all of it: a find is only what they do not know of.
  const held = useAll('levels', { filter: [{ column: 'item_id', op: 'eq', value: text(item?.['id']) }, { column: 'place_id', op: 'eq', value: placeId }, { column: 'in_use', op: 'eq', value: 1 }], sort: [{ column: 'id', direction: 'asc' }], columns: LEVEL }, item !== null);
  const levels = held.rows;
  const unit = text(item?.['unit']);
  const loose = shelved ? levels.filter((level) => text(level['spot_id']) === '' && milli(level['qty']) > 0).reduce((sum, level) => sum + milli(level['qty']), 0) : 0;

  const take = (row: DataRow): void => {
    setSaid(null);
    setItem(row);
  };
  const save = async (): Promise<void> => {
    setSaid(null);
    if (item === null) return setSaid(t('counts.found.chooseItem', 'Say what you found'));
    if (milli(qty) <= 0) return setSaid(t('counts.found.howMany', 'Enter how many lie there'));
    if (shelved && where === null) return setSaid(t('counts.found.whichShelf', 'Say which shelf it lies on'));
    const code = batches ? codeOf(batch) : '';
    // The books hold this very thing on this very shelf: it is a line that was left out, not a find.
    const known = levels.find((level) => text(level['spot_id']) === (where?.id ?? '') && (code === '' ? yes(level['unassigned']) : !yes(level['unassigned']) && text(level['batch_code']) === code));
    if (found.some((find) => text(find['item_id']) === text(item['id']) && text(find['spot_id']) === (where?.id ?? '') && text(find['batch_code']) === code)) return setSaid(t('counts.found.twice', 'It is noted beside the list already. Remove that note first, then enter the full amount.'));
    setBusy(true);
    try {
      if (known !== undefined) {
        const had = await read.list('count_lines', { filter: [{ column: 'count_id', op: 'eq', value: countId }, { column: 'level_id', op: 'eq', value: text(known['id']) }], pageSize: 1, columns: ['id', 'item_id', 'item_name'] });
        const line = had.rows[0] ?? (await lines.create({ count_id: countId, level_id: text(known['id']) })).row;
        // A line somebody counted already keeps its figure; it is opened, not overwritten.
        if (had.rows[0] === undefined) await marks.create({ count_line_id: text(line['id']), counted: qty });
        onLine(line);
        return;
      }
      await finds.create({ count_id: countId, item_id: text(item['id']), counted: qty, ...(where === null ? {} : { spot_id: where.id }), ...(code === '' ? {} : { batch_code: code }), ...(code === '' || expires === '' ? {} : { expires_on: expires }) });
      onFound();
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught)).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size="md">
      <DialogHeader title={t('counts.found.ask', 'Something that is not on the list')} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          {item === null ? (
            <FindOrScan t={t} onFound={take} columns={ITEM_COLUMNS} hint={t('counts.found.what', 'What is it? Scan it or type its name.')} />
          ) : (
            <Stack direction="row" gap="sm" align="center">
              <span className="inb-title">{text(item['name'])}</span>
              <Button variant="link" size="sm" disabled={busy} onClick={() => setItem(null)}>
                {t('counts.found.another', 'Another item')}
              </Button>
            </Stack>
          )}
          {held.error === null ? null : (
            <Alert
              tone="danger"
              role="alert"
              title={held.error.message}
              action={
                <Button variant="secondary" size="sm" onClick={held.refetch}>
                  {t('shared.retry', 'Retry')}
                </Button>
              }
            />
          )}
          {item === null ? null : (
            <>
              {shelved ? <SpotField t={t} placeId={placeId} value={where} onChange={setWhere} label={t('counts.found.shelf', 'Shelf')} disabled={busy} /> : null}
              {loose === 0 ? null : (
                <Alert
                  tone="warn"
                  title={t('counts.found.loose', '{n} of it are here and not put away yet', { n: measured(amount(loose, locale), unit) })}
                  body={t('counts.found.looseBody', 'If these are the same goods, put them away. Counted here, they would be in the books twice.')}
                  action={
                    <Button variant="secondary" size="sm" onClick={() => void navigate({ to: PUT_AWAY, search: { place: placeId, item: text(item['id']), ...(where === null ? {} : { to: where.id }) } })}>
                      {t('counts.found.putAway', 'Put away')}
                    </Button>
                  }
                />
              )}
              <QtyInput labelled label={t('counts.found.qty', 'How many lie there')} value={qty} onChange={setQty} decimals={Number(item['decimals'] ?? 0)} unit={unit} disabled={busy} />
              {batches ? <Input label={t('counts.found.batch', 'Batch, if it has one')} value={batch} maxLength={40} dir="ltr" disabled={busy} onChange={(event) => setBatch(event.target.value)} /> : null}
              {batches && codeOf(batch) !== '' ? (
                <Field label={t('counts.found.expires', 'Expires on')}>
                  <DateInput value={expires} disabled={busy} onChange={(event) => setExpires(event.target.value)} />
                </Field>
              ) : null}
            </>
          )}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button loading={busy || held.loading} disabled={busy || held.loading || held.error !== null} onClick={() => void save()}>
          {t('counts.found.go', 'Add to this count')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}

