/**
 * PUT AWAY AND MOVE: scan the thing, scan the shelf, done.
 *
 * Made for a phone or a hand scanner in the aisle. One field takes every scan
 * and knows what it was: an item is what to move, a shelf where to, a pallet
 * goes as it stands with all that lies on it. What is not put away yet stands
 * under the field, to be tapped where nothing can be scanned.
 *
 * What lies where is read from Adminium before the tap and again after it. A
 * shelf that holds more than the books say is counted, not moved: the page
 * never moves more than is there.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { ITEM_COLUMNS } from '../shared/FindOrScan.tsx';
import { Alert, Button, Card, EmptyState, Figure, RadioCard, RadioGroup, SearchInput, Select, Spinner, Stack, Tag, asDataError, listAll, lucideByName, useAccess, useAppToasts, useLocaleTag, useNavigate, useRead, useRecords, useTreeWrite, useWrite, type AddOnTranslate, type DataRow } from '../shared/host.ts';
import { amount, measured, milli, text, yes } from '../shared/amounts.ts';
import { Look } from '../shared/look.tsx';
import { PageFrame, useSaid } from '../shared/PageFrame.tsx';
import { QtyInput } from '../shared/QtyInput.tsx';
import { refusal } from '../shared/refusal.ts';
import { SHELVES, SPOT_COLUMNS, findSpot, inPlace, isPallet, spotLabel, type SpotRef } from '../shared/spots.tsx';
import { NewPallet } from '../shelves/NewPallet.tsx';
import { LEVEL_COLUMNS, carried, lotsOf, sent, type Lot } from './lots.ts';

const LOOSE_PAGE = 50;

type What = { kind: 'item'; item: DataRow; lots: Lot[] } | { kind: 'pallet'; spot: DataRow; levels: DataRow[] };

export function PutAway({ t, startPlace, startFrom, startTo, startItem }: { t: AddOnTranslate; startPlace: string; startFrom: string; startTo: string; startItem: string }): ReactNode {
  const access = useAccess();
  const read = useRead();
  const navigate = useNavigate();
  const toasts = useAppToasts();
  const locale = useLocaleTag();
  const [said, say] = useSaid();
  const mayOpen = access.canCreate('spot_moves') && access.canRead('levels');
  const places = useRecords('places', { filter: [{ column: 'active', op: 'eq', value: true }], sort: [{ column: 'name', direction: 'asc' }], pageSize: 199, columns: ['id', 'name', 'shelves'], enabled: mayOpen });
  const kept = places.rows.filter((row) => yes(row['shelves']));
  const [chosen, setChosen] = useState(startPlace);
  const place = kept.some((row) => text(row['id']) === chosen) ? chosen : text(kept[0]?.['id']);

  const [typed, setTyped] = useState('');
  const [asking, setAsking] = useState(false);
  const [missing, setMissing] = useState<string | null>(null);
  const [what, setWhat] = useState<What | null>(null);
  const [lotKey, setLotKey] = useState('');
  const [qty, setQty] = useState('');
  const [to, setTo] = useState<SpotRef | null>(null);
  /** For a pallet: the place it is carried to. Its own is where it stands. */
  const [toPlace, setToPlace] = useState('');
  /** A pallet taken off its shelf and left standing in the place. */
  const [toFloor, setToFloor] = useState(false);
  /** A shelf scanned before anything else: what lies on it is offered. */
  const [from, setFrom] = useState<SpotRef | null>(null);
  const [making, setMaking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const scan = useRef<HTMLInputElement | null>(null);
  const go = useRef<HTMLDivElement | null>(null);
  const turn = useRef(0);

  /** Where the thing in hand is now: a pallet stands where its own row says, whichever place the page shows. */
  const home = what?.kind === 'pallet' ? text(what.spot['place_id']) : place;
  const target = what?.kind === 'pallet' && toPlace !== '' ? toPlace : home;
  const term = typed.trim();
  const asks = mayOpen && place !== '' && term.length >= 2;
  const itemHits = useRecords('items', { filter: [{ column: 'active', op: 'eq', value: true }, { column: 'name', op: 'contains', value: term }], sort: [{ column: 'name', direction: 'asc' }], pageSize: 5, columns: ITEM_COLUMNS, enabled: asks });
  const spotHits = useRecords('spots', { filter: [...inPlace(target), { column: 'code', op: 'contains', value: term }], sort: [{ column: 'code', direction: 'asc' }], pageSize: 5, columns: SPOT_COLUMNS, enabled: asks });
  const waiting = useRecords('levels', {
    filter: [{ column: 'place_id', op: 'eq', value: place }, from === null ? { column: 'spot_id', op: 'empty' } : { column: 'spot_id', op: 'eq', value: from.id }, { column: 'qty', op: 'gt', value: 0 }],
    sort: [{ column: 'item_name', direction: 'asc' }, { column: 'expires_on', direction: 'asc' }],
    pageSize: LOOSE_PAGE,
    columns: LEVEL_COLUMNS,
    enabled: mayOpen && place !== '' && what === null,
  });
  const listedItems = [...new Set(waiting.rows.map((level) => text(level['item_id'])))];
  const listedUnits = useRecords('items', { filter: [{ column: 'id', op: 'in', value: listedItems }], pageSize: LOOSE_PAGE, columns: ['id', 'unit'], enabled: what === null && listedItems.length > 0 });
  const unitOf = (id: string): string => text(listedUnits.rows.find((row) => text(row['id']) === id)?.['unit']);
  const n = (thousandths: number): string => amount(thousandths, locale);

  const reset = (): void => {
    setWhat(null);
    setLotKey('');
    setQty('');
    setTo(null);
    setToPlace('');
    setToFloor(false);
    setProblem(null);
    setMissing(null);
    scan.current?.focus();
  };

  const takeItem = async (item: DataRow, wanted?: { lot?: string; spot?: string | null }): Promise<void> => {
    const lots = lotsOf(await listAll(read, 'levels', { filter: [{ column: 'item_id', op: 'eq', value: text(item['id']) }, { column: 'place_id', op: 'eq', value: place }, { column: 'qty', op: 'gt', value: 0 }], columns: LEVEL_COLUMNS }));
    const lot = lots.find((one) => one.key === wanted?.lot) ?? (wanted?.spot === undefined ? undefined : lots.find((one) => one.spotId === wanted.spot)) ?? lots[0];
    setWhat({ kind: 'item', item, lots });
    setLotKey(lot?.key ?? '');
    setQty(lot === undefined ? '' : sent(lot.able));
    setProblem(null);
    say(t('stow.said.item', '{item}. Now the shelf.', { item: text(item['name']) }));
  };
  const takePallet = async (spot: DataRow): Promise<void> => {
    const levels = await listAll(read, 'levels', { filter: [{ column: 'spot_id', op: 'eq', value: text(spot['id']) }, { column: 'qty', op: 'gt', value: 0 }], columns: LEVEL_COLUMNS });
    setWhat({ kind: 'pallet', spot, levels });
    setTo(null);
    setToPlace('');
    setToFloor(false);
    setProblem(null);
    say(t('stow.said.pallet', 'Pallet {code}. Now the shelf.', { code: text(spot['code']) }));
  };
  /** A shelf was scanned, or a pallet: which part it plays depends on what is chosen already. */
  const takeSpot = async (spot: DataRow): Promise<void> => {
    if (what === null) {
      if (isPallet(spot)) return takePallet(spot);
      setFrom({ id: text(spot['id']), code: text(spot['code']) });
      return;
    }
    if (what.kind === 'pallet' && isPallet(spot)) {
      setProblem(t('stow.err.onPallet', 'A pallet stands on a shelf, not on another pallet'));
      return;
    }
    setTo({ id: text(spot['id']), code: text(spot['code']) });
    setToFloor(false);
    setProblem(null);
    say(t('stow.said.shelf', 'To {code}', { code: text(spot['code']) }));
  };

  const ask = async (code: string): Promise<void> => {
    const spot = await findSpot(read, target, code);
    if (spot !== null) return takeSpot(spot);
    if (what === null) {
      // A pallet carried to a place without shelves is found from here, or nobody could bring it back.
      const { rows } = await read.list('spots', { filter: [{ column: 'kind', op: 'in', value: ['pallet', 'box'] }, { column: 'state', op: 'eq', value: 'in_use' }, { column: 'code', op: 'in', value: [...new Set([code, code.toUpperCase()])] }], pageSize: 2, columns: SPOT_COLUMNS });
      if (rows.length === 1) return takePallet(rows[0] as DataRow);
    }
    for (const column of ['barcode', 'sku']) {
      const { rows } = await read.list('items', { filter: [{ column: 'active', op: 'eq', value: true }, { column, op: 'eq', value: code }], pageSize: 1, columns: ITEM_COLUMNS });
      if (rows[0] !== undefined) return takeItem(rows[0], from === null ? {} : { spot: from.id });
    }
    const { rows, hasMore } = await read.list('items', { filter: [{ column: 'active', op: 'eq', value: true }, { column: 'name', op: 'contains', value: code }], pageSize: 5, columns: ITEM_COLUMNS });
    const hit = rows.find((row) => text(row['name']).toLowerCase() === code.toLowerCase()) ?? (rows.length === 1 && !hasMore ? rows[0] : undefined);
    if (hit !== undefined) return takeItem(hit, from === null ? {} : { spot: from.id });
    setMissing(code);
  };
  const run = (work: () => Promise<void>): void => {
    const mine = (turn.current += 1);
    setAsking(true);
    setMissing(null);
    setProblem(null);
    work()
      .catch((caught: unknown) => (mine === turn.current ? setProblem(refusal(t, asDataError(caught)).message) : undefined))
      .finally(() => (mine === turn.current ? setAsking(false) : undefined));
  };
  const submit = (value: string): void => {
    const [kind, id] = value.startsWith('item:') || value.startsWith('spot:') ? value.split(':') : ['', ''];
    const row = kind === 'item' ? itemHits.rows.find((one) => text(one['id']) === id) : kind === 'spot' ? spotHits.rows.find((one) => text(one['id']) === id) : undefined;
    if (row === undefined && value.trim() === '') return;
    setTyped('');
    run(() => (row === undefined ? ask(value.trim()) : kind === 'item' ? takeItem(row, from === null ? {} : { spot: from.id }) : takeSpot(row)));
  };

  // Where the page was opened for something already: a shelf to put on, one to take from, a pallet, an item.
  const began = useRef(false);
  useEffect(() => {
    if (began.current || place === '' || (startFrom === '' && startTo === '' && startItem === '')) return;
    began.current = true;
    run(async () => {
      if (startTo !== '') {
        const spot = await read.get('spots', startTo);
        if (spot !== null && text(spot['place_id']) === place && text(spot['state']) === 'in_use') setTo({ id: text(spot['id']), code: text(spot['code']) });
      }
      if (startFrom !== '') {
        const spot = await read.get('spots', startFrom);
        if (spot !== null) {
          if (isPallet(spot)) await takePallet(spot);
          else setFrom({ id: text(spot['id']), code: text(spot['code']) });
        }
      }
      if (startItem !== '') {
        const { rows } = await read.list('items', { filter: [{ column: 'id', op: 'eq', value: startItem }], pageSize: 1, columns: ITEM_COLUMNS });
        if (rows[0] !== undefined) await takeItem(rows[0]);
      }
    });
    // Only once, when the place is known.
  }, [place]);

  const moves = useWrite('spot_moves');
  const palletMoves = useTreeWrite('pallet_moves');
  const lot = what?.kind === 'item' ? what.lots.find((one) => one.key === lotKey) : undefined;
  const unit = what?.kind === 'item' ? text(what.item['unit']) : '';
  const placeName = (id: string): string => text(places.rows.find((row) => text(row['id']) === id)?.['name']);
  const elsewhere = what?.kind === 'pallet' && toPlace !== '' && toPlace !== home;

  const ready = what === null ? false : what.kind === 'item' ? lot !== undefined && to !== null : to !== null || elsewhere || toFloor;
  // Everything is said: Enter, or the scanner's own, does it.
  useEffect(() => {
    if (ready) go.current?.querySelector('button')?.focus();
  }, [ready, to]);

  const save = async (): Promise<void> => {
    if (what === null) return;
    setProblem(null);
    if (what.kind === 'item') {
      if (lot === undefined || to === null) return;
      if (milli(qty) <= 0) return setProblem(t('stow.err.qty', 'Enter how many you are moving'));
      if (milli(qty) > lot.able) return setProblem(t('stow.err.more', 'Only {n} can be moved from there. If there are more, count that shelf.', { n: measured(n(lot.able), unit) }));
      if (lot.spotId === to.id) return setProblem(t('stow.err.same', 'It lies on {code} already', { code: to.code }));
    }
    setBusy(true);
    try {
      if (what.kind === 'item' && lot !== undefined && to !== null) {
        const move = { item_id: lot.itemId, batch_id: lot.batchId, qty, place_id: place, to_place_id: place, from_spot_id: lot.spotId, to_spot_id: to.id };
        await moves.create(move);
        const back = { ...move, from_spot_id: move.to_spot_id, to_spot_id: move.from_spot_id };
        toasts.push({
          variant: 'success',
          title: t('stow.done', '{n} {item} on {code}', { n: measured(n(milli(qty)), unit), item: lot.itemName, code: to.code }),
          action: {
            label: t('stow.undo', 'Move back'),
            onAction: () =>
              void moves
                .create(back)
                .then(() => toasts.push({ variant: 'success', title: t('stow.undone', 'Moved back') }))
                .catch((caught: unknown) => toasts.push({ variant: 'error', title: refusal(t, asDataError(caught)).message })),
          },
        });
      } else if (what.kind === 'pallet') {
        const id = text(what.spot['id']);
        const goal = elsewhere ? toPlace : home;
        const lines = elsewhere ? carried(await listAll(read, 'levels', { filter: [{ column: 'spot_id', op: 'eq', value: id }, { column: 'qty', op: 'gt', value: 0 }], columns: LEVEL_COLUMNS }), id, home, goal) : [];
        await palletMoves.create({ values: { pallet_id: id, from_place_id: home, place_id: goal, ...(to === null ? {} : { to_spot_id: to.id }) }, ...(lines.length === 0 ? {} : { children: { spot_moves: lines.map((values) => ({ values })) } }) });
        toasts.push({ variant: 'success', title: to !== null ? t('stow.donePallet', '{pallet} stands on {code}', { pallet: text(what.spot['code']), code: to.code }) : t('stow.doneElsewhere', '{pallet} is in {place}', { pallet: text(what.spot['code']), place: placeName(goal) }) });
      }
      reset();
    } catch (caught) {
      const error = asDataError(caught);
      const left = text(error.details?.['left']);
      // Somebody may have carried the pallet off meanwhile: another shelf would not help then.
      const refused = error.code === 'POSTING_REFUSED' && error.details?.['reason'] === 'not-allowed' && what.kind === 'pallet';
      const stands = refused ? await read.get('spots', text(what.spot['id'])).catch(() => null) : null;
      const changed = refused && (elsewhere || stands === null || text(stands['state']) !== 'in_use' || text(stands['place_id']) !== home);
      setProblem(
        error.code !== 'POSTING_REFUSED'
          ? refusal(t, error).message
          : error.details?.['reason'] === 'out-of-stock'
            ? what.kind === 'pallet'
              ? t('stow.err.aside', 'Something on it is set aside for somebody and stays in this place')
              : t('stow.err.more', 'Only {n} can be moved from there. If there are more, count that shelf.', { n: measured(n(milli(left)), unit) })
            : error.details?.['reason'] === 'not-allowed'
              ? changed
                ? t('stow.err.changed', 'Something on this pallet has changed, or it stands somewhere else by now. Choose it again.')
                : t('stow.err.wrong', 'This cannot be moved there. Scan the shelf again.')
              : refusal(t, error).message,
      );
    } finally {
      setBusy(false);
    }
  };

  const suggestions = useMemo(
    () => (!asks ? [] : [...spotHits.rows.map((row) => ({ value: `spot:${text(row['id'])}`, label: spotLabel(t, row) })), ...(what?.kind === 'pallet' ? [] : itemHits.rows.map((row) => ({ value: `item:${text(row['id'])}`, label: text(row['sku']) === '' ? text(row['name']) : `${text(row['name'])} \u00b7 ${text(row['sku'])}` })))]),
    [asks, spotHits.rows, itemHits.rows, what, t],
  );

  const title = t('stow.title', 'Put away and move');
  if (!mayOpen) return <PageFrame t={t} title={title} backTo={SHELVES} refused />;
  if (places.error !== null) return <PageFrame t={t} title={title} backTo={SHELVES} error={places.error} onRetry={places.refetch} />;
  if (places.loading) return <PageFrame t={t} title={title} backTo={SHELVES} loading />;
  if (place === '') {
    return (
      <PageFrame t={t} title={title} backTo={SHELVES}>
        <EmptyState title={t('shelves.none.title', 'No place is kept by shelves yet')} body={t('stow.none', 'Set up the shelves of a place first.')} actions={<Button onClick={() => void navigate({ to: SHELVES })}>{t('floor.shelves', 'Shelves')}</Button>} />
      </PageFrame>
    );
  }

  const lotWords = (one: Lot): string => [one.spotId === null ? t('stow.loose', 'Not put away yet') : one.spot, one.batch === '' ? '' : t('stow.batch', 'Batch {code}', { code: one.batch })].filter((part) => part !== '').join(' \u00b7 ');
  const [Arrow, Close] = [lucideByName('arrow-right'), lucideByName('x')];
  const step = what === null ? (to === null ? t('stow.step.what', 'What do you want to move?') : t('stow.step.whatTo', 'What goes on {code}?', { code: to.code })) : to === null && !elsewhere && !toFloor ? t('stow.step.where', 'Where to?') : t('stow.step.ready', 'Ready');
  const goLabel =
    what?.kind === 'pallet'
      ? to !== null
        ? t('stow.go.pallet', 'Put {pallet} on {code}', { pallet: text(what.spot['code']), code: to.code })
        : elsewhere
          ? t('stow.go.elsewhere', 'Bring {pallet} to {place}', { pallet: text(what.spot['code']), place: placeName(toPlace) })
          : t('stow.go.floor', 'Take {pallet} off its shelf', { pallet: text(what.spot['code']) })
      : to === null
        ? t('stow.go.none', 'Scan a shelf')
        : t('stow.go', 'Put {n} on {code}', { n: measured(n(milli(qty)), unit), code: to.code });

  return (
    <PageFrame t={t} title={title} backTo={`${SHELVES}?place=${encodeURIComponent(place)}`} status={said} width="content" testId="inventory-put-away">
      <Look />
      <Card title={step}>
        <Stack gap="md">
          {kept.length > 1 && what === null ? (
            <Select
              label={t('stow.in', 'In')}
              value={place}
              onChange={(event) => {
                setChosen(event.target.value);
                setFrom(null);
                setTo(null);
              }}
              options={kept.map((row) => ({ value: text(row['id']), label: text(row['name']) }))}
            />
          ) : null}
          <SearchInput
            ref={scan}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            onSubmit={submit}
            options={suggestions}
            placeholder={what === null ? t('stow.scan.what', 'Scan an item, a pallet or a shelf') : t('stow.scan.where', 'Scan the shelf')}
            aria-label={t('stow.scan', 'Scan or type')}
            kbd="Enter"
            dir="ltr"
            autoFocus
            disabled={busy}
          />
          {asking ? <Spinner size="sm" label={t('shared.scan.asking', 'Looking it up')} /> : null}
          {missing === null ? null : <Alert tone="danger" role="alert" title={t('stow.unknown', 'Nothing here has this code \u00b7 {code}', { code: missing })} body={t('stow.unknownBody', 'It is no shelf or pallet of this place, and no item.')} />}
          {what !== null && what.kind === 'item' ? (
            <div className="inb-box">
              <div className="inb-apart">
                <div>
                  <div className="inb-title inb-much">{text(what.item['name'])}</div>
                  {text(what.item['sku']) === '' ? null : (
                    <span dir="ltr" className="text-fg-muted">
                      {text(what.item['sku'])}
                    </span>
                  )}
                </div>
                <Button variant="ghost" size="sm" disabled={busy} iconLeft={<Close className="size-4" />} onClick={reset}>
                  {t('stow.other', 'Something else')}
                </Button>
              </div>
              {what.lots.length === 0 ? (
                <p>{t('stow.nothingHere', 'The books hold none of it in this place that can be moved.')}</p>
              ) : (
                <Stack gap="md">
                  {what.lots.length === 1 && lot !== undefined ? (
                    <p>
                      {lotWords(lot)}: <Figure>{measured(n(lot.able), unit)}</Figure>
                    </p>
                  ) : (
                    <RadioGroup
                      value={lotKey}
                      onValueChange={(key) => {
                        setLotKey(key);
                        const next = what.lots.find((one) => one.key === key);
                        if (next !== undefined) setQty(sent(next.able));
                      }}
                      aria-label={t('stow.from', 'From')}
                    >
                      {what.lots.slice(0, 12).map((one) => (
                        <RadioCard key={one.key} value={one.key} title={measured(n(one.able), unit)} description={lotWords(one)} disabled={busy} />
                      ))}
                    </RadioGroup>
                  )}
                  {lot?.stopped === true ? <Tag tone="danger">{t('stow.stopped', 'Stopped: it stays stopped on the other shelf')}</Tag> : null}
                  {lot !== undefined && lot.aside > 0 ? <span className="text-fg-muted">{t('stow.aside', '{n} more are set aside for somebody and stay there.', { n: n(lot.aside) })}</span> : null}
                  <QtyInput labelled label={t('stow.qty', 'How many')} value={qty} onChange={setQty} decimals={Number(what.item['decimals'] ?? 0)} unit={unit} disabled={busy} />
                </Stack>
              )}
            </div>
          ) : null}
          {what !== null && what.kind === 'pallet' ? (
            <div className="inb-box">
              <div className="inb-apart">
                <div>
                  <div className="inb-title inb-much">{spotLabel(t, what.spot)}</div>
                  <span className="text-fg-muted">{what.levels.length === 0 ? t('stow.palletEmpty', 'Nothing lies on it') : t('stow.palletHolds', 'With all that lies on it: {items}', { items: [...new Set(what.levels.map((level) => text(level['item_name'])))].slice(0, 6).join(', ') })}</span>
                </div>
                <Button variant="ghost" size="sm" disabled={busy} iconLeft={<Close className="size-4" />} onClick={reset}>
                  {t('stow.other', 'Something else')}
                </Button>
              </div>
              <div style={{ marginTop: 12 }}>
                <Stack gap="md">
                  {places.rows.length > 1 ? (
                    <Select
                      label={t('stow.toPlace', 'To which place')}
                      value={toPlace === '' ? home : toPlace}
                      disabled={busy}
                      onChange={(event) => {
                        setToPlace(event.target.value === home ? '' : event.target.value);
                        setTo(null);
                        setToFloor(false);
                      }}
                      options={places.rows.map((row) => ({ value: text(row['id']), label: text(row['id']) === home ? t('stow.stays', '{place} (it stays here)', { place: text(row['name']) }) : text(row['name']) }))}
                    />
                  ) : null}
                  {!elsewhere && text(what.spot['lies_in_id']) !== '' && to === null ? (
                    <Button variant="link" size="sm" disabled={busy} onClick={() => setToFloor(!toFloor)}>
                      {toFloor ? t('stow.toShelf', 'Put it on another shelf') : t('stow.floor', 'Take it off its shelf, onto no other')}
                    </Button>
                  ) : null}
                </Stack>
              </div>
            </div>
          ) : null}
          {to !== null ? (
            <div className="inb-row" data-part="stow-to">
              <Arrow aria-hidden="true" />
              <span className="inb-big" dir="ltr">
                {to.code}
              </span>
              <Button variant="link" size="sm" disabled={busy} onClick={() => setTo(null)}>
                {t('stow.otherShelf', 'Another shelf')}
              </Button>
            </div>
          ) : what !== null && what.kind === 'item' && what.lots.length > 0 ? (
            <Stack direction="row">
              <Button variant="link" size="sm" disabled={busy} onClick={() => setMaking(true)}>
                {t('stow.ontoNew', 'Onto a new pallet')}
              </Button>
            </Stack>
          ) : null}
          {problem === null ? null : <Alert tone="danger" role="alert" title={problem} />}
        </Stack>
      </Card>
      {what === null ? null : (
        <div className="inb-bottom" ref={go}>
          <Button size="lg" loading={busy} disabled={busy || !ready} onClick={() => void save()}>
            {goLabel}
          </Button>
        </div>
      )}
      {what !== null ? null : (
        <Card
          title={from === null ? t('stow.waiting', 'Not put away yet') : t('stow.on', 'On {code}', { code: from.code })}
          {...(from === null
            ? {}
            : {
                actions: (
                  <Button variant="link" size="sm" onClick={() => setFrom(null)}>
                    {t('stow.showLoose', 'Show what is not put away')}
                  </Button>
                ),
              })}
          padded={false}
        >
          {waiting.rows.length === 0 && !waiting.loading ? (
            <EmptyState compact preset="all-caught-up" title={from === null ? t('stow.allAway', 'Everything here is put away') : t('stow.shelfEmpty', 'Nothing lies there by itself')} {...(from === null ? { body: t('stow.allAwayBody', 'What comes in with the next delivery stands here until it has a shelf.') } : {})} />
          ) : (
            lotsOf(waiting.rows).map((one) => (
              <div key={one.key} className="inb-item">
                <div className="inb-apart">
                  <div>
                    <div className="inb-title">{one.itemName}</div>
                    <span className="text-fg-muted">
                      {one.batch === '' ? null : `${t('stow.batch', 'Batch {code}', { code: one.batch })} \u00b7 `}
                      <Figure>{n(one.able)}</Figure> {unitOf(one.itemId)}
                    </span>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={t('stow.moveItem', 'Move {item}', { item: one.itemName })}
                    onClick={() =>
                      run(async () => {
                        const { rows } = await read.list('items', { filter: [{ column: 'id', op: 'eq', value: one.itemId }], pageSize: 1, columns: ITEM_COLUMNS });
                        if (rows[0] !== undefined) await takeItem(rows[0], { lot: one.key });
                        scan.current?.focus();
                      })
                    }
                  >
                    {t('stow.move', 'Move')}
                  </Button>
                </div>
              </div>
            ))
          )}
          {waiting.hasMore ? <div className="inb-pad text-fg-muted">{t('stow.more', 'There are more: scan one, or type its name.')}</div> : null}
        </Card>
      )}
      {making ? (
        <NewPallet
          t={t}
          placeId={place}
          onClose={() => setMaking(false)}
          onMade={(made) => {
            setMaking(false);
            setTo(made);
          }}
        />
      ) : null}
    </PageFrame>
  );
}
