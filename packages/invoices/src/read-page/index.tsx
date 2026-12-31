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

import type { Finding } from '../read/check.ts';
import type { Opened } from '../read/open.ts';
import { FILE_MOST, type Refusal } from '../read/refused.ts';
import { Check, icon } from './Check.tsx';
import { figuresFor } from './figures.ts';
import { Look } from './look.tsx';
import { t } from './messages.ts';
import { apart, factName, formatName, refusalText, typeName } from './names.ts';
import { Paper } from './Paper.tsx';
import { readApart, type Reading } from './reading.ts';

type State =
  | { readonly is: 'empty' }
  | { readonly is: 'reading' }
  | { readonly is: 'refused'; readonly name: string; readonly why: Refusal }
  | { readonly is: 'open'; readonly name: string; readonly opened: Opened; readonly findings: readonly (readonly Finding[])[]; readonly at: number };

const FileIcon = icon(<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6M8 13h8M8 17h5" /></>);

export default function ReadPage(): ReactNode {
  const locale = useLocaleTag();
  const [state, setState] = useState<State>({ is: 'empty' });
  const [over, setOver] = useState(false);
  const [printing, setPrinting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  /** The last file handed in counts: a slower one before it says nothing any more. */
  const turn = useRef(0);
  const reading = useRef<Reading | null>(null);

  const read = useCallback(async (file: File) => {
    const mine = (turn.current += 1);
    reading.current?.end();
    reading.current = null;
    const refused = (why: Refusal): void => setState({ is: 'refused', name: file.name, why });
    if (file.size > FILE_MOST) {
      refused('big');
      return;
    }
    setState({ is: 'reading' });
    let bytes: Uint8Array;
    try {
      bytes = new Uint8Array(await file.arrayBuffer());
    } catch {
      if (mine === turn.current) refused('broken');
      return;
    }
    if (mine !== turn.current) return;
    reading.current = readApart(bytes);
    const said = await reading.current.answer;
    if (mine !== turn.current) return;
    if ('why' in said) refused(said.why);
    else setState({ is: 'open', name: file.name, opened: said.opened, findings: said.findings, at: 0 });
  }, []);

  // Whoever leaves the page waits for nothing.
  useEffect(
    () => () => {
      turn.current += 1;
      reading.current?.end();
    },
    [],
  );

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
              {state.is === 'open' ? <Check opened={state.opened} at={state.at} findings={state.findings[state.at]!} figures={figuresFor(locale, shown.currency)} /> : null}
              <p className="rei-foot">{t('read.print.note', 'Printed from the file {name}. The file is the invoice, this page only shows it.', { name: apart(state.is === 'open' ? state.name : '') })}</p>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function Open({ state, locale, onPick }: { state: Extract<State, { is: 'open' }>; locale: string; onPick: (at: number) => void }): ReactNode {
  const { opened, findings, at, name } = state;
  const { invoice } = opened.found[at]!;
  const figures = figuresFor(locale, invoice.currency);
  const technical = [
    [t('read.tech.format', 'Format'), invoice.guideline] as const,
    ...invoice.facts.filter((one) => one.what === 'process').map((one) => [factName('process'), one.value] as const),
  ].filter(([, value]) => value !== '');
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
          <Check opened={opened} at={at} findings={findings[at]!} figures={figures} />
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
