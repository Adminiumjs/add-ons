/** COMPARE: what the apps say against what the books hold, month by month. Every sum is the server's; a page of rows is only a page. */
import { useState, type ReactNode } from 'react';

import { useAsk, useAskAll } from '../ask.ts';
import { useDoors, type Figures, type ProofList, type ProvedRow, type SeenRow, type Span, type Whole } from '../doors.ts';
import { count } from '../format.ts';
import { Alert, Button, Field, Pagination, Select, Textarea, useNavigate } from '../kit.ts';
import { PROOF_ORDER, SEE_TO, lengthsOf, monthOf, monthsSince, pagesOf, recordPath, sidesOf, spanOf } from '../model.ts';
import { NoView, Page, ReadOnly, usePath, useGo, type OpenView } from '../parts/gate.tsx';
import { Ask, Card, Chip, Facts, Heading, Money, Mono, Name, Refusal, useWish } from '../parts/parts.tsx';
import { Skeleton } from '../kit.ts';
import { useTalk } from '../parts/talk.tsx';
import type { WordKey } from '../words/index.ts';

type AnyList = ProofList | 'rows';
const WORDS: Readonly<Record<AnyList, { title: WordKey; text: WordKey }>> = {
  differ: { title: 'proofDiffer', text: 'proofDifferText' },
  waiting: { title: 'proofWaiting', text: 'proofWaitingText' },
  apart: { title: 'proofApart', text: 'proofApartText' },
  tried: { title: 'proofTried', text: 'proofTriedText' },
  open: { title: 'proofOpen', text: 'proofOpenText' },
  seen: { title: 'proofSeen', text: 'proofSeenText' },
  real: { title: 'proofReal', text: 'proofRealText' },
  rows: { title: 'proofUndated', text: 'proofUndatedText' },
};
/** What is to be seen to, and of which days. `span` null: lines that have no day. */
interface Seeing {
  rows: readonly ProvedRow[];
  span: Span | null;
}

export function ComparePage(view: OpenView & { month: string | undefined }): ReactNode {
  const { service, company, me } = view;
  const talk = useTalk();
  const { t, today } = talk;
  const doors = useDoors();
  const go = useGo(service);
  const askAll = useAskAll();
  const months = monthsSince(company.startDay, today);
  const month = months.find((one) => one === view.month) ?? months[0] ?? monthOf(company.startDay);
  const beside = view.month === 'undated';
  const span = spanOf(month, company.startDay);
  const [page, setPage] = useState(1);
  const proof = useAsk(beside ? null : `proof ${company.id} ${month} ${String(page)}`, () => doors.proof(company.id, span, page));
  const undated = useAsk(beside ? `undated ${company.id} ${String(page)}` : null, () => doors.undated(company.id, page));
  const { busy, error, wish, clear } = useWish();
  const [seeing, setSeeing] = useState<Seeing | null>(null);
  const [note, setNote] = useState('');
  const may = me.manage && company.open;
  const back = usePath(service)('documents');
  const act = async (name: string, what: () => Promise<unknown>): Promise<void> => {
    const went = await wish(name, what);
    await askAll();
    if (went) setSeeing(null);
  };
  const see = (rows: readonly ProvedRow[], of: Span | null): void => {
    clear();
    setNote('');
    setSeeing({ rows, span: of });
  };
  const asked = beside ? undated : proof;
  if (asked.data === undefined && asked.error !== undefined) return <NoView title={t('compare')} error={asked.error} again={asked.again} back={back} />;
  const pages = beside ? pagesOf((undated.data?.apps ?? []).flatMap((app) => [app.whole.rows.count, app.whole.seen.count, app.whole.real.count])) : pagesOf(lengthsOf(proof.data?.apps ?? []));
  const lists = (app: string, key: string, all: readonly (readonly [AnyList, readonly (ProvedRow | SeenRow)[], Whole])[], of: Span | null): ReactNode =>
    all.map(([list, rows, whole]) =>
      whole.count === 0 ? null : (
        <List key={`${key} ${list}`} app={app} list={list} rows={rows} whole={whole} me={me} may={may} busy={busy} onSee={(some) => see(some, of)} onOpen={(id) => go('documents', 'entry', id)} onReal={(id) => void act(`real ${id}`, () => doors.act(id, 'real-sale'))} onBack={(ids) => void act(`back ${ids[0] ?? ''}`, () => doors.notSeen(company.id, ids))} />
      ),
    );
  return (
    <Page title={t('compare')} sub={`${service.name} · ${company.name}`} back={back}>
      <ReadOnly me={me} />
      <Card>
        <div className="bc-row bc-wrap">
          <div style={{ flex: '0 1 240px' }}>
            <Select
              label={t('month')}
              value={beside ? 'undated' : month}
              options={[...months.map((one) => ({ value: one, label: talk.month(one) })), { value: 'undated', label: t('withoutDay') }]}
              onChange={(event) => {
                setPage(1);
                go('documents', 'compare', event.target.value);
              }}
            />
          </div>
          <p className="bc-wide bc-mut">{t('compareText')}</p>
        </div>
      </Card>
      {seeing === null ? <Refusal error={error} /> : null}
      {asked.data === undefined ? <Card><span role="status" className="bc-hidden">{t('comparing')}</span><Skeleton height={22} width="60%" /><Skeleton height={16} /><Skeleton height={16} /></Card> : null}
      {proof.data === undefined || beside ? null : (
        <>
          <Alert role="status" tone={proof.data.equal ? 'pos' : 'warn'} title={proof.data.say} {...(proof.data.undated.count === 0 ? {} : { action: <Button size="sm" onClick={() => { setPage(1); go('documents', 'compare', 'undated'); }}>{t('seeUndated')}</Button> })} />
          {proof.data.apps.length === 0 ? <p className="bc-mut">{t('noAppsYet')}</p> : null}
          {proof.data.apps.map((app) => (
            <section key={`${app.place} ${app.of}`} className="bc-card bc-flat" aria-label={app.app}>
              <div className="bc-line bc-row bc-wrap">
                <div className="bc-wide"><h2 className="bc-h2"><Name>{app.app}</Name></h2><p className="bc-mut">{t(app.of === 'days' ? 'ordersLooked' : 'invoicesLooked', { n: app.orders })}</p></div>
                {app.equal ? <Chip tone="pos" icon="check">{app.whole.seen.count === 0 ? t('equal') : t('equalSeen', { n: app.whole.seen.count })}</Chip> : <Chip tone="warn" icon="circle-alert">{t('notEqual')}</Chip>}
              </div>
              {lists(app.app, `${app.place} ${app.of}`, PROOF_ORDER.map((list) => [list, app[list], app.whole[list]] as const), span)}
            </section>
          ))}
        </>
      )}
      {undated.data === undefined || !beside ? null : undated.data.apps.every((app) => app.whole.rows.count + app.whole.seen.count + app.whole.real.count === 0) ? (
        <Alert tone="pos" title={t('noUndated')} />
      ) : (
        <>
          <p className="bc-mut">{t('undatedText')}</p>
          {undated.data.apps.map((app) => (
            <section key={`${app.place} ${app.of}`} className="bc-card bc-flat" aria-label={app.app}>
              <div className="bc-line"><h2 className="bc-h2"><Name>{app.app}</Name></h2>{app.more ? <p className="bc-mut">{t('onlyNewest')}</p> : null}</div>
              {lists(app.app, `${app.place} ${app.of}`, [['rows', app.rows, app.whole.rows], ['seen', app.seen, app.whole.seen], ['real', app.real, app.whole.real]], null)}
            </section>
          ))}
        </>
      )}
      {pages <= 1 ? null : <Pagination page={page} pageCount={pages} onPageChange={setPage} label={t('pages')} previousLabel={t('pageBefore')} nextLabel={t('pageAfter')} pageLabel={(n) => t('pageN', { n })} />}
      {seeing === null ? null : (
        <Ask title={t('seenAsk', { n: seeing.rows.length })} icon="eye" yes={t('seenToIt')} busy={busy === 'seen'} error={error} onClose={() => setSeeing(null)} onYes={() => void act('seen', () => doors.seenTo(company.id, seeing.span, seeing.rows, note.trim() === '' ? null : note.trim()))}>
          <p style={{ fontSize: 14 }}>{t('seenAskText')}</p>
          <ul style={{ display: 'grid', gap: 4 }}>{seeing.rows.slice(0, 5).map((row) => <li key={`${row.tableName} ${row.rowKey} ${row.seen}`}><Mono>{row.label}</Mono></li>)}{seeing.rows.length > 5 ? <li className="bc-mut">{t('andMore', { n: seeing.rows.length - 5 })}</li> : null}</ul>
          <Field label={t('noteLabel')} hint={t('noteHint')}><Textarea value={note} rows={2} maxLength={500} onChange={(event) => setNote(event.target.value)} /></Field>
        </Ask>
      )}
    </Page>
  );
}

function List({ app, list, rows, whole, me, may, busy, onSee, onOpen, onReal, onBack }: { app: string; list: AnyList; rows: readonly (ProvedRow | SeenRow)[]; whole: Whole; me: OpenView['me']; may: boolean; busy: string | null; onSee: (rows: readonly ProvedRow[]) => void; onOpen: (entry: string) => void; onReal: (entry: string) => void; onBack: (ids: readonly string[]) => void }): ReactNode {
  const talk = useTalk();
  const { t, tag } = talk;
  const navigate = useNavigate();
  const { title, text } = WORDS[list];
  const seeable = SEE_TO.has(list as 'differ') && may;
  const heading = `${t(title)} (${count(whole.count, tag)})`;
  return (
    <details className="bc-line" open={list !== 'open' && list !== 'seen' && list !== 'real'}>
      <summary>{heading}</summary>
      <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
        <div className="bc-row bc-wrap bc-top">
          <p className="bc-mut bc-wide">{t(text)}</p>
          {seeable && rows.length > 1 ? <Button size="sm" onClick={() => onSee(rows)} aria-label={`${t('seenAll', { n: rows.length })}: ${app}, ${heading}`}>{t('seenAll', { n: rows.length })}</Button> : null}
        </div>
        {/* Of one line, its own sums say it. */}
        {whole.count < 2 ? null : whole.sums.map((sum) => <Sums key={sum.currency} figures={sum.figures} currency={sum.currency} label={t('wholeList')} />)}
        {rows.length === 0 ? <p className="bc-mut">{t('otherPages')}</p> : null}
        <ul style={{ display: 'grid' }}>
          {rows.map((row) => {
            const to = recordPath(me.tables, row);
            const mark = 'id' in row ? row : null;
            return (
              <li key={`${row.tableName} ${row.rowKey} ${row.why} ${row.seen}${mark?.id ?? ''}`} className="bc-over" style={{ padding: '10px 0', display: 'grid', gap: 6 }}>
                <div className="bc-row bc-wrap bc-top">
                  <div className="bc-wide">
                    <b>{to === null ? <Mono>{row.label}</Mono> : <button type="button" className="bc-link" onClick={() => void navigate({ to })}><Mono>{row.label}</Mono></button>}</b>
                    {row.day === null ? null : <span className="bc-mut"> · {talk.day(row.day)}</span>}
                    {row.say === '' ? null : <p className="bc-mut">{row.say}</p>}
                    {mark === null ? null : <p className="bc-mut bc-small">{t(list === 'real' ? 'realBy' : 'seenBy', { n: mark.by, d: talk.dayAt(mark.at) })}{mark.note === null ? null : <> „<Name>{mark.note}</Name>“</>}</p>}
                  </div>
                  <div className="bc-row bc-wrap" style={{ gap: 6 }}>
                    {row.entry === null ? null : <Button size="sm" variant="ghost" onClick={() => onOpen(row.entry!)} aria-label={`${t('openEntry')}: ${row.label}`}>{t('openEntry')}</Button>}
                    {may && row.why === 'test-payment' && row.entry !== null && mark === null ? <Button size="sm" loading={busy === `real ${row.entry}`} onClick={() => onReal(row.entry!)} aria-label={`${t('realSale')}: ${row.label}`}>{t('realSale')}</Button> : null}
                    {seeable && row.why !== 'open' ? <Button size="sm" onClick={() => onSee([row])} aria-label={`${t('seenToIt')}: ${row.label}`}>{t('seenToIt')}</Button> : null}
                    {may && mark !== null ? <Button size="sm" variant="ghost" loading={busy === `back ${mark.id}`} onClick={() => onBack([mark.id])} aria-label={`${t('takeBack')}: ${row.label}`}>{t('takeBack')}</Button> : null}
                  </div>
                </div>
                <Sums figures={row.figures} currency={row.currency} />
              </li>
            );
          })}
        </ul>
      </div>
    </details>
  );
}

/** Figures of a row or of a whole list, as the server says them: what was sold, its tax, and how it was paid. */
function Sums({ figures, currency, label }: { figures: Figures; currency: string; label?: string }): ReactNode {
  const { t, line } = useTalk();
  const { sales, money } = sidesOf(figures);
  if (sales.length + money.length === 0) return null;
  const shown = [
    ...sales.map((one) => [line(one.line), <span key={one.line}><Money minor={one.net} currency={currency} />{one.tax === 0 ? null : <span className="bc-mut bc-small"> + <Money minor={one.tax} currency={currency} /> {t('tax')}</span>}</span>] as const),
    ...money.map((one) => [t('paidBy', { l: line(one.line) }), <Money key={one.line} minor={one.amount} currency={currency} />] as const),
  ];
  return label === undefined ? <div className="bc-small" style={{ maxWidth: 520 }}><Facts facts={shown} /></div> : <Card label={label}><Heading title={label} /><Facts facts={shown} /></Card>;
}
