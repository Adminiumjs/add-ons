/**
 * "Read an e-invoice": the page for a file somebody was sent.
 *
 * It is opened here, in the browser, and nowhere else. This page asks no
 * server for anything, sends nothing and keeps nothing: close it and it is as
 * if the file had never been here. `read-page.test.tsx` holds the built file
 * to that.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Button, Spinner } from '@adminium/ui';
import { PageActions, PageSurface, useLocaleTag } from '@adminium/add-on-contracts/runtime/app';

import { check } from '../read/check.ts';
import { openInvoice, type Opened } from '../read/open.ts';
import { FILE_MOST, Refused, type Refusal } from '../read/refused.ts';
import { figuresFor } from './figures.ts';
import { Look } from './look.tsx';
import { t } from './messages.ts';
import { apart, factName, findingText, formatName, refusalText, typeName } from './names.ts';
import { Paper } from './Paper.tsx';

type State =
  | { readonly is: 'empty' }
  | { readonly is: 'reading' }
  | { readonly is: 'refused'; readonly name: string; readonly why: Refusal }
  | { readonly is: 'open'; readonly name: string; readonly opened: Opened; readonly at: number };

const icon = (path: ReactNode): ReactNode => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {path}
  </svg>
);
const FileIcon = icon(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>);
const FitsIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>);
const WrongIcon = icon(<><circle cx="12" cy="12" r="9" /><path d="M12 7.5v5M12 16v.01" /></>);
const LookIcon = icon(<><path d="M12 3.5 2.5 20h19z" /><path d="M12 10v4.5M12 17v.01" /></>);

export default function ReadPage(): ReactNode {
  const locale = useLocaleTag();
  const [state, setState] = useState<State>({ is: 'empty' });
  const [over, setOver] = useState(false);
  const [printing, setPrinting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  /** The last file handed in counts: a slower one before it says nothing any more. */
  const turn = useRef(0);

  const read = useCallback(async (file: File) => {
    const mine = (turn.current += 1);
    setState({ is: 'reading' });
    let next: State;
    try {
      if (file.size > FILE_MOST) throw new Refused('big');
      const bytes = new Uint8Array(await file.arrayBuffer());
      // Let the page say that it reads before it is busy with it.
      await new Promise((resolve) => setTimeout(resolve, 20));
      if (mine !== turn.current) return;
      next = { is: 'open', name: file.name, opened: openInvoice(bytes), at: 0 };
    } catch (error) {
      next = { is: 'refused', name: file.name, why: error instanceof Refused ? error.why : 'broken' };
    }
    if (mine === turn.current) setState(next);
  }, []);

  // A file let go beside the field must not make the browser leave the page and open it.
  useEffect(() => {
    const drag = (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files') !== true) return;
      event.preventDefault();
      setOver(event.type === 'dragover');
    };
    const drop = (event: DragEvent): void => {
      const file = event.dataTransfer?.files[0];
      drag(event);
      if (file !== undefined) void read(file);
    };
    window.addEventListener('dragover', drag);
    window.addEventListener('dragleave', drag);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', drag);
      window.removeEventListener('dragleave', drag);
      window.removeEventListener('drop', drop);
    };
  }, [read]);

  const shown = state.is === 'open' ? state.opened.found[state.at]!.invoice : null;

  useEffect(() => {
    if (!printing || shown === null) return;
    const done = (): void => setPrinting(false);
    const title = document.title;
    // What the browser offers as the file's name when it prints into a PDF.
    document.title = `${typeName(shown.type)} ${shown.number}`.replace(/[^\p{L}\p{N} _-]+/gu, '-').slice(0, 80);
    document.body.classList.add('rei-printing');
    window.addEventListener('afterprint', done);
    const timer = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', done);
      document.body.classList.remove('rei-printing');
      document.title = title;
    };
  }, [printing, shown]);

  const choose = (): void => input.current?.click();
  const acts = (
    <>
      <Button variant="secondary" size="topbar" onClick={() => setPrinting(true)}>
        {t('read.print', 'Print')}
      </Button>
      <Button size="topbar" onClick={choose}>
        {t('read.another', 'Open another')}
      </Button>
    </>
  );
  return (
    <>
      <PageActions title={t('read.title', 'Read an e-invoice')} subtitle={t('read.subtitle', 'See what is in an invoice you were sent.')}>
        {state.is !== 'open' ? null : <span className="rei-acts-top">{acts}</span>}
      </PageActions>
      <PageSurface width="wide" testId="read-e-invoice">
        <Look />
        <div className="rei">
          <input
            ref={input}
            type="file"
            hidden
            accept=".pdf,.xml,application/pdf,text/xml,application/xml"
            aria-label={t('read.choose', 'Choose a file')}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file !== undefined) void read(file);
            }}
          />
          <div aria-live="polite">
            {state.is === 'reading' ? (
              <div className="rei-drop">
                <Spinner label={t('read.reading', 'Reading the file')} />
              </div>
            ) : null}
            {state.is === 'refused' ? (
              <div className="rei-card rei-refused" role="alert" data-testid="read-refused">
                <h2>{refusalText(state.why).title}</h2>
                <p>{refusalText(state.why).body}</p>
                <p className="rei-muted rei-small">
                  <bdi>{state.name}</bdi>
                </p>
              </div>
            ) : null}
          </div>
          {state.is === 'empty' || state.is === 'refused' ? (
            <div className={over ? 'rei-drop over' : 'rei-drop'}>
              {FileIcon}
              <h2>{t('read.drop', 'Drop a PDF or an XML file here')}</h2>
              <p>{t('read.drop.body', 'This page reads ZUGFeRD, Factur-X, XRechnung and Peppol invoices. The file is opened here in your browser. It is sent to nobody, and nothing of it is kept.')}</p>
              <Button onClick={choose}>{t('read.choose', 'Choose a file')}</Button>
            </div>
          ) : null}
          {/* On a phone the bar has no room for them beside the page's name. */}
          {state.is === 'open' ? <div className="rei-acts">{acts}</div> : null}
          {state.is === 'open' ? <Open state={state} locale={locale} onPick={(at) => setState({ ...state, at })} /> : null}
        </div>
      </PageSurface>
      {printing && shown !== null
        ? createPortal(
            <div className="rei-print">
              <Paper invoice={shown} locale={locale} all />
              <p className="rei-foot">{t('read.print.note', 'Printed from the file {name}. The file is the invoice, this page only shows it.', { name: apart(state.is === 'open' ? state.name : '') })}</p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function Open({ state, locale, onPick }: { state: Extract<State, { is: 'open' }>; locale: string; onPick: (at: number) => void }): ReactNode {
  const { opened, at, name } = state;
  const { invoice } = opened.found[at]!;
  const figures = figuresFor(locale, invoice.currency);
  const findings = check(invoice);
  const technical = [
    [t('read.tech.format', 'Format'), invoice.guideline] as const,
    ...invoice.facts.filter((one) => one.what === 'process').map((one) => [factName('process'), one.value] as const),
  ].filter(([, value]) => value !== '');
  const wrong = findings.filter((one) => one.tone === 'wrong');
  const look = findings.filter((one) => one.tone === 'look');
  return (
    <>
      {opened.found.length === 1 ? null : (
        <div className="rei-choices">
          {opened.found.map((one, nth) => (
            <Button key={nth} size="sm" variant={nth === at ? 'primary' : 'secondary'} aria-pressed={nth === at} onClick={() => onPick(nth)}>
              <bdi>{`${one.name}: ${typeName(one.invoice.type)} ${one.invoice.number}`}</bdi>
            </Button>
          ))}
        </div>
      )}
      <div className="rei-two">
        <Paper key={at} invoice={invoice} locale={locale} />
        <aside className="rei-side">
          <section className="rei-card" data-testid="read-check">
            <p className={wrong.length === 0 ? 'rei-verdict fits' : 'rei-verdict wrong'}>
              {wrong.length === 0 ? FitsIcon : WrongIcon}
              <span>
                {wrong.length === 0 ? t('read.verdict.fits', 'The sums add up, and the details we look for are there') : t('read.verdict.wrong', '{count, plural, one {# point does not fit} other {# points do not fit}}', { count: wrong.length })}
              </span>
            </p>
            {findings.length === 0 && opened.found.length === 1 ? null : (
              <ul className="rei-points">
                {opened.found.length === 1 ? null : (
                  <li className="look">
                    {LookIcon}
                    <span>{t('read.several', 'This PDF brings {count} invoices. Another program may show another one. Ask the sender which one counts.', { count: opened.found.length })}</span>
                  </li>
                )}
                {[...wrong, ...look].map((one, nth) => (
                  <li key={nth} className={one.tone}>
                    {one.tone === 'wrong' ? WrongIcon : LookIcon}
                    <span>{findingText(one, figures)}</span>
                  </li>
                ))}
              </ul>
            )}
            <p className="rei-muted rei-small">{t('read.check.about', 'A short check by Adminium, not the official one. The business that wrote the invoice answers for it.')}</p>
          </section>
          <section className="rei-card">
            <h2>{t('read.file.title', 'The file')}</h2>
            <p>
              <bdi>{name}</bdi>
              <span className="rei-muted" style={{ display: 'block' }}>{formatName(invoice, opened.from)}</span>
            </p>
            {opened.from === 'xml' ? null : <p>{t('read.file.data', 'Shown is the data inside the PDF. That is what counts. If the page of the PDF says something else, ask the sender.')}</p>}
            {opened.repaired ? <p>{t('read.file.repaired', 'The PDF is slightly damaged. Its attachments could be read all the same.')}</p> : null}
            {opened.others.length === 0 ? null : (
              <p>
                {t('read.file.others', 'Also attached to the PDF:')} <bdi>{opened.others.slice(0, 20).map((one) => (one === '' ? '–' : one)).join(', ')}</bdi>
              </p>
            )}
            {technical.length === 0 ? null : (
              <details className="rei-tech">
                <summary>{t('read.tech.title', 'Technical details')}</summary>
                <dl>
                  {technical.map(([what, value]) => (
                    <div key={what}>
                      <dt>{what}</dt>
                      <dd>
                        <bdi>{value}</bdi>
                      </dd>
                    </div>
                  ))}
                </dl>
              </details>
            )}
            <p>{t('read.file.keep', 'Keep the file as you were sent it, in Germany for eight years. This page keeps nothing.')}</p>
          </section>
        </aside>
      </div>
    </>
  );
}
