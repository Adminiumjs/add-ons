/**
 * ONE BATCH: what it is, where it lies, where it went, and the one button
 * that takes it off sale.
 *
 * Opened in a hurry when something is wrong with a jar in somebody's hand,
 * so what the page needs first is read together and shown together; the
 * movements follow in pages of their own. A stopped batch keeps its ways
 * out: written off, counted, or sent back to whoever delivered it.
 */
import { useCallback, useEffect, useState, type ReactNode } from 'react';

import { Alert, Button, Card, DataTable, EmptyState, Link, Stack, asDataError, lucideByName, useAccess, useLocaleTag, useMoney, useNavigate, useRead, type AddOnTranslate, type DataError, type DataRow, type TableColumn } from '../shared/host.ts';
import { amount, milli, text, yes } from '../shared/amounts.ts';
import { Look, unsorted, usePhone } from '../shared/look.tsx';
import { PageFrame } from '../shared/PageFrame.tsx';
import { ActDialog, type Before } from './ActDialog.tsx';
import { BATCHES } from './Batches.tsx';
import { figuresOf, type Part } from './figures.ts';
import { loadBatch, loadFacts, type Loaded } from './load.ts';
import { Movements } from './BatchMovements.tsx';
import { paperOf, papersOf, type Paper } from './papers.ts';
import { StateTag } from './state.tsx';
import { WriteOffDialog } from './WriteOffDialog.tsx';
import type { Facts } from './touches.ts';

const COUNTS = '/add-ons/inventory/inventory-counts';
/** The grey steps of what is gone; what is here is in the accent, or in red when it is stopped. */
const SHADE: Readonly<Record<Part, string>> = {
  sold: 'var(--fg-muted)',
  used: 'color-mix(in srgb, var(--fg-muted) 75%, var(--surface))',
  off: 'color-mix(in srgb, var(--fg-muted) 50%, var(--surface))',
  back: 'color-mix(in srgb, var(--fg-muted) 40%, var(--surface))',
  gone: 'color-mix(in srgb, var(--fg-muted) 30%, var(--surface))',
  found: 'color-mix(in srgb, var(--accent) 45%, var(--surface))',
};

function partWords(t: AddOnTranslate, part: Part): string {
  switch (part) {
    case 'sold':
      return t('batch.kind.sold', 'Sold');
    case 'used':
      return t('batch.kind.used', 'Used');
    case 'off':
      return t('batch.kind.writtenOff', 'Written off');
    case 'back':
      return t('batch.kind.sentBack', 'Sent back');
    case 'gone':
      return t('batch.figure.gone', 'Missing in counts');
    default:
      return t('batch.figure.found', 'Found in counts');
  }
}

export function Batch({ t, batchId }: { t: AddOnTranslate; batchId: string }): ReactNode {
  const access = useAccess();
  const read = useRead();
  const navigate = useNavigate();
  const locale = useLocaleTag();
  const phone = usePhone();
  const cash = useMoney();
  const mayOpen = access.canRead('batches') && access.canRead('levels');
  const mayStop = access.canCreate('batch_marks');
  // Whoever may change a batch may let one go: the stockroom may neither, and Adminium refuses it there as well.
  const mayLetGo = mayStop && access.canUpdate('batches');
  const [turn, setTurn] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null | undefined>(undefined);
  const [error, setError] = useState<DataError | null>(null);
  const [papers, setPapers] = useState<ReadonlyMap<string, Paper>>(new Map());
  const [act, setAct] = useState<'stop' | 'go' | null>(null);
  const [facts, setFacts] = useState<Facts | null>(null);
  const [writingOff, setWritingOff] = useState(false);

  const can = access.canRead;
  useEffect(() => {
    if (!mayOpen) return;
    let live = true;
    void loadBatch(read, { canRead: can }, batchId)
      .then((found) => {
        if (!live) return;
        setLoaded(found);
        setError(null);
        if (found !== null) void papersOf(t, read, found.connectionId, [...found.held, ...(found.first === null ? [] : [found.first])]).then((names) => (live ? setPapers(names) : undefined));
      })
      .catch((caught: unknown) => (live ? setError(asDataError(caught)) : undefined));
    return () => {
      live = false;
    };
    // What the reader may read does not change while the page is open.
  }, [read, t, batchId, mayOpen, turn]);

  const again = useCallback(() => setTurn((n) => n + 1), []);
  const itemId = text(loaded?.batch['item_id']);
  const ask = (what: 'stop' | 'go'): void => {
    setAct(what);
    setFacts(null);
    void loadFacts(read, access, itemId, loaded?.levels ?? [])
      .then(setFacts)
      .catch(() => undefined);
  };

  const title = t('batch.title', 'Batch');
  if (!mayOpen) return <PageFrame t={t} title={title} backTo={BATCHES} refused />;
  if (error !== null) return <PageFrame t={t} title={title} backTo={BATCHES} error={error} onRetry={again} />;
  if (loaded === undefined) return <PageFrame t={t} title={title} backTo={BATCHES} loading />;
  if (loaded === null) {
    return (
      <PageFrame t={t} title={title} backTo={BATCHES}>
        <EmptyState title={t('batch.gone.title', 'This batch is not there')} body={t('batch.gone.body', 'It may have been taken back when a delivery was undone.')} actions={<Button onClick={() => void navigate({ to: BATCHES })}>{t('batch.gone.open', 'Open batches')}</Button>} />
      </PageFrame>
    );
  }

  const { batch, item, levels, marks, held, sums, first } = loaded;
  const zone = access.timeZone ?? undefined;
  const n = (thousandths: number): string => amount(thousandths, locale);
  const when = (value: unknown): string => (text(value) === '' ? '\u2013' : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', ...(zone === undefined ? {} : { timeZone: zone }) }).format(new Date(text(value))));
  const day = (value: unknown): string => new Intl.DateTimeFormat(locale, { dateStyle: 'medium', ...(zone === undefined ? {} : { timeZone: zone }) }).format(new Date(text(value)));
  const date = (value: unknown): string => (text(value) === '' ? '\u2013' : new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(`${text(value).slice(0, 10)}T00:00:00Z`)));

  const code = text(batch['code']);
  const name = text(item?.['name']);
  const state = text(batch['state']) || 'clear';
  const here = levels.filter((level) => milli(level['qty']) > 0);
  const total = levels.reduce((sum, level) => sum + milli(level['qty']), 0);
  const stoppedAt = here.filter((level) => yes(level['held_back']));
  const stoppedQty = stoppedAt.reduce((sum, level) => sum + milli(level['qty']), 0);
  const wholly = state !== 'clear';
  const partly = !wholly && stoppedAt.length > 0;
  const aside = levels.reduce((sum, level) => sum + milli(level['set_aside']), 0);
  const placeName = (id: unknown): string => text(levels.find((level) => text(level['place_id']) === text(id))?.['place_name']);
  const markOf = (place: string | null): DataRow | undefined => marks.find((mark) => (place === null ? text(mark['place_id']) === '' : ['', place].includes(text(mark['place_id']))));
  const stoppedPlace = partly ? text(stoppedAt[0]?.['place_id']) : null;
  const mark = markOf(stoppedPlace);
  /** The word of one place: a place stopped alone has the word it was stopped with. */
  const stateAt = (level: DataRow): string => {
    if (!yes(level['held_back'])) return 'clear';
    if (wholly) return state;
    return text(markOf(text(level['place_id']))?.['state']) === 'waiting' ? 'waiting' : 'blocked';
  };
  const noticeState = partly ? stateAt(stoppedAt[0] as DataRow) : state;
  const why = wholly ? text(batch['state_note']) || text(mark?.['note']) : text(mark?.['note']);
  const before: Before | null = !wholly && !partly ? null : { note: why, by: text(mark?.['by']), when: when(mark?.['at'] ?? batch['state_at']), state: noticeState };

  const figures = figuresOf(sums.qty);
  const sold = figures.parts.find((part) => part.part === 'sold')?.qty ?? 0;
  const bar = [{ key: 'here', qty: wholly ? 0 : total - stoppedQty, colour: 'var(--accent)' }, { key: 'stopped', qty: wholly ? total : stoppedQty, colour: 'var(--danger)' }, ...figures.parts.filter((part) => part.part !== 'found').map((part) => ({ key: part.part as string, qty: part.qty, colour: SHADE[part.part] }))].filter((one) => one.qty > 0);
  const delivery = first !== null && text(first['kind']) === 'received' ? paperOf(papers, first)?.to : undefined;
  /** What is set aside from a stopped place can't go out; from another place of the same batch it can. */
  const stuck = (hold: DataRow): boolean => wholly || stoppedAt.some((level) => text(level['id']) === text(hold['level_id']));
  const mayWriteOff = access.canCreate('uses') && here.length > 0;
  const mayCount = access.canCreate('counts') && here.length > 0;
  const [Stop, Go, Aside] = [lucideByName('octagon-x'), lucideByName('lock-open'), lucideByName('archive')];

  const onShelf = here.some((level) => text(level['spot_id']) !== '');
  /** The place, and the shelf where it has one. */
  const lies = (level: DataRow): string => (text(level['spot_id']) === '' ? text(level['place_name']) : `${text(level['place_name'])} \u00b7 ${text(level['spot_code'])}`);
  const placeColumns: TableColumn[] = [
    { key: 'place_name', label: t('batch.col.place', 'Place') },
    ...(onShelf ? [{ key: 'spot_code', label: t('batch.col.shelf', 'Shelf'), render: (row: DataRow) => (text(row['spot_id']) === '' ? '\u2013' : text(row['spot_code'])) }] : []),
    { key: 'qty', label: t('batch.col.here', 'Here'), align: 'end', render: (row) => n(milli(row['qty'])) },
    { key: 'set_aside', label: t('batch.col.aside', 'Set aside'), align: 'end', render: (row) => (milli(row['set_aside']) === 0 ? '\u2013' : n(milli(row['set_aside']))) },
    { key: 'held_back', label: t('batch.col.state', 'State'), render: (row) => <StateTag t={t} state={stateAt(row)} /> },
  ];
  const about: { name: string; value: ReactNode }[] = [
    { name: t('batch.col.item', 'Item'), value: item === null ? '\u2013' : <Link to={`/p/inventory-items/r/${itemId}`}>{name}</Link> },
    { name: t('batch.col.expires', 'Expires on'), value: date(batch['expires_on']) },
    ...(access.canRead('items', ['cost_avg']) && text(item?.['cost_avg']) !== '' ? [{ name: t('batch.about.cost', 'Cost of one'), value: cash(item?.['cost_avg']) }] : []),
    { name: t('batch.about.by', 'Put in by'), value: text(first?.['by']) || '\u2013' },
  ];

  const heading = noticeState === 'waiting' ? (partly ? t('batch.notice.waitingPlace', 'Waiting for a check: {n} in {place}, not for sale', { n: n(stoppedQty), place: [...new Set(stoppedAt.map((level) => text(level['place_name'])))].join(', ') }) : t('batch.notice.waiting', 'Waiting for a check: {n} here, not for sale', { n: n(total) })) : partly ? t('batch.notice.stoppedPlace', 'Stopped: {n} in {place}, not for sale', { n: n(stoppedQty), place: [...new Set(stoppedAt.map((level) => text(level['place_name'])))].join(', ') }) : t('batch.notice.stopped', 'Stopped: {n} here, not for sale', { n: n(total) });
  const notice =
    !wholly && !partly ? null : (
      <Alert
        tone={noticeState === 'waiting' ? 'warn' : 'danger'}
        title={heading}
        body={
          <Stack gap="sm">
            {why === '' ? null : <span>{why}</span>}
            {mark === undefined ? null : <span className="inb-small">{t('batch.notice.by', 'Set by {who}, {when}', { who: text(mark['by']) || '\u2013', when: when(mark['at']) })}</span>}
            <Stack direction="row" gap="sm" align="center" wrap>
              {mayLetGo && !phone ? (
                <Button size="sm" iconLeft={<Go className="size-4" />} onClick={() => ask('go')}>
                  {t('batch.go.go', 'Let it go again')}
                </Button>
              ) : null}
              {mayWriteOff ? (
                <Button size="sm" variant="secondary" onClick={() => setWritingOff(true)}>
                  {t('batch.off.go', 'Write off')}
                </Button>
              ) : null}
              {mayCount ? (
                <Button size="sm" variant="secondary" onClick={() => void navigate({ to: COUNTS, search: { start: '1', place: text((partly ? stoppedAt : here)[0]?.['place_id']) } })}>
                  {t('batch.count', 'Count')}
                </Button>
              ) : null}
              {mayLetGo && delivery !== undefined ? (
                <Button size="sm" variant="secondary" onClick={() => void navigate({ to: delivery })}>
                  {t('batch.sendBack', 'Send back to the supplier')}
                </Button>
              ) : null}
              {mayStop && !mayLetGo ? <span className="inb-small">{t('batch.onlyManager', 'Only a manager can let it go again.')}</span> : null}
            </Stack>
          </Stack>
        }
      />
    );

  const stopButton =
    mayStop && !wholly ? (
      <Button variant="secondary" iconLeft={<Stop className="size-4 inb-danger" />} onClick={() => ask('stop')}>
        <span className="inb-danger">{t('batch.stop.go', 'Stop this batch')}</span>
      </Button>
    ) : null;
  const goButton =
    mayLetGo && (wholly || partly) ? (
      <Button iconLeft={<Go className="size-4" />} onClick={() => ask('go')}>
        {t('batch.go.go', 'Let it go again')}
      </Button>
    ) : null;
  const checks =
    marks.length === 0 ? null : (
      <Card title={t('batch.checks.title', 'Checks')}>
        {marks.map((one) => (
          <div key={text(one['id'])} className="inb-check">
            <div className="inb-row">
              <StateTag t={t} state={text(one['state'])} />
              {text(one['place_id']) === '' ? null : <span className="inb-small">{t('batch.checks.only', 'only in {place}', { place: placeName(one['place_id']) })}</span>}
            </div>
            {text(one['note']) === '' ? null : <p>{text(one['note'])}</p>}
            <span className="inb-small">{t('batch.checks.by', '{who}, {when}', { who: text(one['by']) || '\u2013', when: when(one['at']) })}</span>
          </div>
        ))}
      </Card>
    );
  const moves = access.canRead('movements') ? <Movements t={t} phone={phone} places={new Map(levels.map((level) => [text(level['id']), lies(level)]))} count={sums.count} unnamed={loaded.unnamed} apps={loaded.apps} connectionId={loaded.connectionId} when={when} /> : null;

  return (
    <PageFrame
      t={t}
      title={t('batch.titleOf', 'Batch {code}', { code })}
      {...(name === '' ? {} : { subtitle: name })}
      backTo={BATCHES}
      {...(phone || partly ? {} : { beside: <StateTag t={t} state={state} /> })}
      testId="inventory-batch"
      actions={
        phone ? null : stopButton
      }
    >
      <Look />
      {notice}
      <Card>
        <div className="inb-figures">
          <Of name={figures.made ? t('batch.figure.made', 'Made here') : t('batch.figure.received', 'Received')} value={n(figures.came)}>
            {text(first?.['at']) === '' ? null : t('batch.figure.on', 'on {day}', { day: day(first?.['at']) })}
          </Of>
          <Of name={wholly ? t('batch.figure.stopped', 'Here, not for sale') : t('batch.figure.here', 'Here')} value={n(total)} colour={wholly ? 'var(--danger)' : 'var(--accent)'}>
            {partly ? (
              <span className="inb-tag inb-keyed">
                <span className="inb-dot" style={{ background: 'var(--danger)' }} aria-hidden="true" />
                {t('batch.figure.partly', '{n} of them not for sale', { n: n(stoppedQty) })}
              </span>
            ) : aside > 0 ? t('batch.figure.aside', '{n} set aside', { n: n(aside) }) : null}
          </Of>
          {figures.parts.map((part) => (
            <Of key={part.part} name={partWords(t, part.part)} value={n(part.qty)} colour={SHADE[part.part]} />
          ))}
        </div>
        {bar.length === 0 ? null : (
          <div className="inb-bar" aria-hidden="true">
            {bar.map((one) => (
              <div key={one.key} className="inb-part" style={{ flexGrow: one.qty, flexBasis: 0, background: one.colour }} />
            ))}
          </div>
        )}
      </Card>
      <div className="inb-side">
        <Stack gap="lg">
          <Card title={t('batch.where.title', 'Where it lies')} padded={false}>
            {phone && here.length > 0 ? (
              here.map((level) => (
                <div key={text(level['id'])} className="inb-item inb-apart">
                  <span>{lies(level)}</span>
                  <span className="inb-row">
                    <StateTag t={t} state={stateAt(level)} />
                    <b>{n(milli(level['qty']))}</b>
                  </span>
                </div>
              ))
            ) : (
              <DataTable columns={unsorted(placeColumns)} rows={here} empty={<EmptyState compact title={t('batch.where.nothing', 'Nothing left')} />} />
            )}
            {held.length === 0 ? null : (
              <div className="inb-foot">
                {held.map((hold) => {
                  const to = paperOf(papers, hold)?.to;
                  const order = text(hold['for_label']) || (paperOf(papers, hold)?.words ?? '');
                  return (
                    <div key={text(hold['id'])} className="inb-row">
                      <Aside />
                      <span>{stuck(hold) ? t('batch.held.stopped', '{n} set aside, can’t go out either:', { n: n(milli(hold['qty'])) }) : t('batch.held.for', '{n} set aside for', { n: n(milli(hold['qty'])) })}</span>
                      {to === undefined ? <b>{order}</b> : <Link to={to}>{order}</Link>}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
          {phone ? moves : checks}
        </Stack>
        <Card title={t('batch.about.title', 'About this batch')}>
          <dl className="inb-pairs">
            {about.map((one) => (
              <div key={one.name}>
                <dt>{one.name}</dt>
                <dd>{one.value}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
      {phone ? checks : moves}
      {!phone || (stopButton === null && goButton === null) ? null : (
        <div className="inb-bottom">
          <Stack gap="sm">
            {goButton}
            {stopButton}
          </Stack>
        </div>
      )}
      <ActDialog
        t={t}
        act={act}
        onClose={() => {
          setAct(null);
          again();
        }}
        batch={{ id: batchId, code, item: name }}
        facts={facts}
        places={[...new Map(here.map((level) => [text(level['place_id']), text(level['place_name'])]))].map(([value, label]) => ({ value, label }))}
        {...(act === 'go' && stoppedPlace !== null ? { onlyPlace: stoppedPlace } : {})}
        sold={sold > 0 ? n(sold) : null}
        mayLetGo={mayLetGo}
        before={before}
      />
      {writingOff ? (
        <WriteOffDialog
          t={t}
          onClose={(done) => {
            setWritingOff(false);
            if (done) again();
          }}
          batch={{ id: batchId, code, item: name, itemId, unit: text(item?.['unit']), decimals: Number(item?.['decimals'] ?? 0) }}
          places={here.map((level) => ({ value: text(level['id']), placeId: text(level['place_id']), spotId: text(level['spot_id']), label: lies(level), qty: milli(level['qty']) }))}
        />
      ) : null}
    </PageFrame>
  );
}

function Of({ name, value, colour, children }: { name: string; value: string; colour?: string; children?: ReactNode }): ReactNode {
  return (
    <div className="inb-figure">
      <div className="inb-name">
        {colour === undefined ? null : <span className="inb-dot" style={{ background: colour }} aria-hidden="true" />}
        {name}
      </div>
      <div className="inb-big">{value}</div>
      <div className="inb-small">{children}</div>
    </div>
  );
}
