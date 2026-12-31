/**
 * FIND A NUMBER: is this piece here, when did it come, and by which paper did
 * it leave?
 *
 * A number is written on one piece of an item. It comes with a delivery's
 * line and leaves with a use of stock or with a row of an app; both note it by
 * themselves. This page finds it, and puts right by hand what was never noted:
 * a piece that stands here though nobody booked it in, one that has left.
 *
 * A number says nothing about how much is in stock. Where a piece leaves by
 * hand the page therefore asks whether the stock goes down with it, and saves
 * both at once or neither.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { appsIn, type Kit } from '../batch/load.ts';
import { paperOf, papersOf, type Paper } from '../batch/papers.ts';
import { FindOrScan, ITEM_COLUMNS } from '../shared/FindOrScan.tsx';
import { Alert, Button, Card, Dialog, DialogBody, DialogFooter, DialogHeader, EmptyState, Link, RadioCard, RadioGroup, SearchInput, Select, Spinner, Stack, StatusPill, api, asDataError, useAccess, useAppToasts, useLocaleTag, useRead, useRecords, useTreeWrite, useWrite, type AddOnTranslate, type DataRow, type Tone } from '../shared/host.ts';
import { text } from '../shared/amounts.ts';
import { numberOf } from '../shared/numbers.ts';
import { Look } from '../shared/look.tsx';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { refusal } from '../shared/refusal.ts';

const TONE: Readonly<Record<string, Tone>> = { here: 'pos', gone: 'neutral', never_in: 'warn', undone: 'warn' };

interface Found {
  number: string;
  pieces: readonly DataRow[];
  papers: ReadonlyMap<string, Paper>;
  apps: Readonly<Record<string, string>>;
}

/** The two papers of a piece, as rows the reader of papers knows. */
const inPaper = (piece: DataRow): DataRow => ({ source_table: piece['in_table'] ?? null, source_row: piece['in_row'] ?? null });
const outPaper = (piece: DataRow): DataRow => ({ source_table: piece['out_table'] ?? null, source_row: piece['out_row'] ?? null });

export function Numbers({ t, startId, startNumber }: { t: AddOnTranslate; startId: string; startNumber: string }): ReactNode {
  const access = useAccess();
  const read = useRead();
  const locale = useLocaleTag();
  const [said, say] = useSaid();
  const mayOpen = access.canRead('serials');
  const mayNote = access.canCreate('serial_marks');
  const [typed, setTyped] = useState('');
  const [asking, setAsking] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [act, setAct] = useState<{ what: 'came' | 'left'; piece: DataRow | null } | null>(null);
  const turn = useRef(0);
  const scan = useRef<HTMLInputElement | null>(null);

  const find = (given: string, id = ''): void => {
    const number = numberOf(given);
    if (number === '' && id === '') return;
    const mine = (turn.current += 1);
    setAsking(true);
    setFailed(null);
    (async (): Promise<Found> => {
      const { rows } = await read.list('serials', { filter: [id === '' ? { column: 'number', op: 'eq', value: number } : { column: 'id', op: 'eq', value: id }], sort: [{ column: 'id', direction: 'asc' }], pageSize: 20 });
      const kit: Kit = rows.length === 0 ? {} : await api.get<Kit>('/api/v1/add-ons/inventory/kit').catch((): Kit => ({}));
      const papers = await papersOf(t, read, kit.connectionId ?? '', rows.flatMap((piece) => [inPaper(piece), outPaper(piece)]));
      return { number: number === '' ? text(rows[0]?.['number']) : number, pieces: rows, papers, apps: appsIn(kit) };
    })()
      .then((answer) => {
        if (mine !== turn.current) return;
        setFound(answer);
        setTyped('');
        say(answer.pieces.length === 0 ? t('numbers.none', 'Nobody has booked in the number {number}', { number: answer.number }) : answer.pieces.map((piece) => `${text(piece['item_name'])}: ${stateWords(t, text(piece['state']))}`).join('. '));
      })
      .catch((caught: unknown) => (mine === turn.current ? setFailed(refusal(t, asDataError(caught)).message) : undefined))
      .finally(() => (mine === turn.current ? setAsking(false) : undefined));
  };
  useEffect(() => {
    if (mayOpen && (startId !== '' || startNumber !== '')) find(startNumber, startId);
    // What the page was opened for, once.
  }, [mayOpen, startId, startNumber]);

  const title = t('numbers.title', 'Find a number');
  if (!mayOpen) return <PageFrame t={t} title={title} refused />;
  const when = (value: unknown): string => (text(value) === '' ? '' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', ...(access.timeZone === null || access.timeZone === undefined ? {} : { timeZone: access.timeZone }) }).format(new Date(text(value))));
  const moment = (at: unknown, paper: Paper | undefined, app: unknown): ReactNode => {
    const words = paper?.words ?? found?.apps[text(app)] ?? (['', '-'].includes(text(app)) ? '' : text(app));
    return (
      <>
        {when(at) === '' ? '\u2013' : when(at)}
        {words === '' ? null : (
          <>
            {' \u00b7 '}
            {paper?.to === undefined ? words : <Link to={paper.to}>{words}</Link>}
            {paper?.who === undefined ? null : `, ${paper.who}`}
          </>
        )}
      </>
    );
  };
  return (
    <PageFrame
      t={t}
      title={title}
      status={said}
      width="content"
      testId="inventory-numbers"
    >
      <Look />
      <Card>
        <Stack gap="xs">
          <SearchInput ref={scan} value={typed} onChange={(event) => setTyped(event.target.value)} onSubmit={(value) => find(value)} placeholder={t('numbers.scan', 'Scan or type the number on the piece')} aria-label={t('numbers.scanLabel', 'Number')} kbd="Enter" dir="ltr" autoFocus />
          <span className="text-body-sm text-fg-muted">{t('numbers.hint', 'Capitals, spaces and dashes make no difference.')}</span>
          {/* In the page and not beside the title: on a phone the title would have no room left. */}
          <span className="text-body-sm">
            <Link to="/p/inventory-numbered-pieces">{t('numbers.all', 'All numbered pieces')}</Link>
          </span>
          {asking ? <Spinner size="sm" label={t('shared.scan.asking', 'Looking it up')} /> : null}
          {failed === null ? null : <Alert tone="danger" role="alert" title={failed} />}
        </Stack>
      </Card>
      {found !== null && found.pieces.length === 0 ? (
        <Card>
          <EmptyState
            preset="no-matches"
            title={t('numbers.none', 'Nobody has booked in the number {number}', { number: found.number })}
            body={t('numbers.noneBody', 'Check it for a wrong letter. If the piece stands here, note it.')}
            {...(mayNote ? { actions: <Button onClick={() => setAct({ what: 'came', piece: null })}>{t('numbers.itIsHere', 'It is here')}</Button> } : {})}
          />
        </Card>
      ) : null}
      {(found?.pieces ?? []).map((piece) => {
        const state = text(piece['state']);
        return (
          <Card key={text(piece['id'])}>
            <div className="inb-apart">
              <div>
                <div className="inb-big" dir="ltr">
                  {text(piece['number'])}
                </div>
                <div className="inb-title">{text(piece['item_name'])}</div>
              </div>
              <StatusPill status={state} tone={TONE[state] ?? 'neutral'}>
                {stateWords(t, state)}
              </StatusPill>
            </div>
            <dl className="inb-pairs">
              {text(piece['batch_code']) === '' ? null : (
                <div>
                  <dt>{t('numbers.batch', 'Batch')}</dt>
                  <dd dir="ltr">{text(piece['batch_code'])}</dd>
                </div>
              )}
              <div>
                <dt>{t('numbers.came', 'Came in')}</dt>
                <dd>{state === 'never_in' && text(piece['came_at']) === '' ? t('numbers.neverIn', 'Never booked in') : moment(piece['came_at'], paperOf(found?.papers ?? new Map(), inPaper(piece)), piece['in_app'])}</dd>
              </div>
              {state === 'here' || text(piece['left_at']) === '' ? null : (
                <div>
                  <dt>{t('numbers.left', 'Left')}</dt>
                  <dd>{moment(piece['left_at'], paperOf(found?.papers ?? new Map(), outPaper(piece)), piece['out_app'])}</dd>
                </div>
              )}
            </dl>
            {mayNote ? (
              <div style={{ marginTop: 14 }}>
                {state === 'here' ? (
                  <Button variant="secondary" onClick={() => setAct({ what: 'left', piece })}>
                    {t('numbers.itHasLeft', 'It has left')}
                  </Button>
                ) : (
                  <Button variant="secondary" onClick={() => setAct({ what: 'came', piece })}>
                    {t('numbers.itIsHere', 'It is here')}
                  </Button>
                )}
              </div>
            ) : null}
          </Card>
        );
      })}
      {act === null ? null : (
        <Note
          t={t}
          what={act.what}
          piece={act.piece}
          number={found?.number ?? ''}
          onClose={() => setAct(null)}
          onSaved={() => {
            setAct(null);
            find(found?.number ?? '');
          }}
        />
      )}
    </PageFrame>
  );
}

function stateWords(t: AddOnTranslate, state: string): string {
  switch (state) {
    case 'here':
      return t('numbers.state.here', 'Here');
    case 'gone':
      return t('numbers.state.gone', 'Left');
    case 'never_in':
      return t('numbers.state.neverIn', 'Left, never booked in');
    default:
      return t('numbers.state.undone', 'Its delivery was undone');
  }
}

/** A piece noted by hand: it is here, or it has left, with or without the stock. */
function Note({ t, what, piece, number, onClose, onSaved }: { t: AddOnTranslate; what: 'came' | 'left'; piece: DataRow | null; number: string; onClose: () => void; onSaved: () => void }): ReactNode {
  const access = useAccess();
  const read = useRead();
  const toasts = useAppToasts();
  const marks = useWrite('serial_marks');
  const uses = useTreeWrite('uses');
  const mayUse = access.canCreate('uses');
  const [item, setItem] = useState<DataRow | null>(null);
  const [stock, setStock] = useState<'sold' | 'used' | 'none'>(mayUse ? 'sold' : 'none');
  const [placeId, setPlaceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const itemId = piece === null ? text(item?.['id']) : text(piece['item_id']);
  const points = useRecords('stock_points', { filter: [{ column: 'item_id', op: 'eq', value: itemId }, { column: 'on_hand', op: 'gt', value: 0 }], sort: [{ column: 'place_name', direction: 'asc' }], pageSize: 100, columns: ['id', 'place_id', 'place_name', 'on_hand'], enabled: what === 'left' && stock !== 'none' && itemId !== '' });
  const place = placeId !== '' ? placeId : text(points.rows[0]?.['place_id']);

  const save = async (): Promise<void> => {
    setSaid(null);
    if (itemId === '') {
      setSaid(t('numbers.note.chooseItem', 'Say which item it is'));
      return;
    }
    if (what === 'left' && stock !== 'none' && place === '') {
      setSaid(points.loading ? t('numbers.note.reading', 'Looking up where it is in stock. Try again in a moment.') : t('numbers.note.noStock', 'The books hold none of it in any place. Note the number alone, and count the item.'));
      return;
    }
    setBusy(true);
    try {
      if (what === 'left' && stock !== 'none') {
        const code = text(piece?.['batch_code']);
        const batch = code === '' ? undefined : (await read.list('batches', { filter: [{ column: 'item_id', op: 'eq', value: itemId }, { column: 'code', op: 'eq', value: code }], pageSize: 1, columns: ['id'] })).rows[0];
        await uses.create({ values: { item_id: itemId, qty: '1', place_id: place, kind: stock, ...(batch === undefined ? {} : { batch_id: text(batch['id']) }) }, children: { serial_marks: [{ values: { how: 'use', item_id: itemId, number } }] } });
      } else await marks.create({ how: what, item_id: itemId, number });
      toasts.push({ variant: 'success', title: what === 'came' ? t('numbers.noted.here', '{number} is here', { number }) : t('numbers.noted.left', '{number} has left', { number }) });
      onSaved();
    } catch (caught) {
      setSaid(refusal(t, asDataError(caught)).message);
      setBusy(false);
    }
  };
  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())} size="md">
      <DialogHeader title={what === 'came' ? t('numbers.note.here', '{number} is here', { number }) : t('numbers.note.left', '{number} has left', { number })} {...(piece === null ? {} : { subtitle: text(piece['item_name']) })} closeLabel={t('shared.close', 'Close')} />
      <DialogBody>
        <Stack gap="md">
          {said === null ? null : <Alert tone="danger" role="alert" title={said} />}
          {piece !== null ? null : item === null ? (
            <FindOrScan t={t} onFound={setItem} columns={ITEM_COLUMNS} where={[{ column: 'active', op: 'eq', value: true }, { column: 'asks_number', op: 'in', value: ['out', 'in_out'] }]} hint={t('numbers.note.which', 'Which item is it? Only items that ask for a number are listed.')} />
          ) : (
            <Stack direction="row" gap="sm" align="center">
              <span className="inb-title">{text(item['name'])}</span>
              <Button variant="link" size="sm" disabled={busy} onClick={() => setItem(null)}>
                {t('numbers.note.another', 'Another item')}
              </Button>
            </Stack>
          )}
          {what === 'came' ? <span>{t('numbers.note.hereBody', 'This notes the number and nothing else. If the piece is not in stock yet either, receive it as a delivery instead.')}</span> : null}
          {what === 'left' ? (
            <>
              <RadioGroup value={stock} onValueChange={(value) => setStock(value === 'sold' || value === 'used' ? value : 'none')} aria-label={t('numbers.note.stock', 'And the stock?')}>
                {mayUse ? <RadioCard value="sold" title={t('numbers.note.sold', 'Sold: take one out of stock')} disabled={busy} /> : null}
                {mayUse ? <RadioCard value="used" title={t('numbers.note.used', 'Used here: take one out of stock')} disabled={busy} /> : null}
                <RadioCard value="none" title={t('numbers.note.none', 'Note the number alone')} description={t('numbers.note.noneBody', 'The stock was booked already, by a till or by hand.')} disabled={busy} />
              </RadioGroup>
              {stock === 'none' || points.rows.length < 2 ? null : <Select label={t('numbers.note.place', 'Out of which place')} value={place} disabled={busy} onChange={(event) => setPlaceId(event.target.value)} options={points.rows.map((row) => ({ value: text(row['place_id']), label: text(row['place_name']) }))} />}
            </>
          ) : null}
        </Stack>
      </DialogBody>
      <DialogFooter>
        <Button variant="secondary" disabled={busy} onClick={() => onClose()}>
          {t('shared.cancel', 'Cancel')}
        </Button>
        <Button loading={busy} disabled={busy} onClick={() => void save()}>
          {what === 'came' ? t('numbers.itIsHere', 'It is here') : t('numbers.itHasLeft', 'It has left')}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
