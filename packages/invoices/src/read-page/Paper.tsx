/**
 * The invoice as a page. Every value is a stranger's text: it is drawn as text
 * and nothing else (no link, no picture, no markup), each in a `bdi` so that
 * none can turn its neighbours around.
 */
import { useState, type ReactNode } from 'react';
import { Button } from '@adminium/ui';

import { wayOf } from '../read/check.ts';
import { REST_MOST, type ReadChange, type ReadInvoice, type ReadLine, type ReadParty, type ReadPayment } from '../read/model.ts';
import { figuresFor, inFours, type Figures } from './figures.ts';
import { t } from './messages.ts';
import { apart, categoryName, dueName, factName, traitName, typeName, wayName } from './names.ts';
import { paperFile, paperSize, save } from './papers.ts';
import { More, MOST, Some } from './Some.tsx';

/** So many lines are drawn at first; an invoice of a phone company may have thousands. */
const LINES_FIRST = 300;
/** And no more than so many at all: a page of a million boxes stands still, on paper as on the screen. */
const LINES_MOST = 5000;
/** Within one line, of notes and the like. */
const MOST_IN_LINE = 20;

/** `long`: a name with a line of its own, its value below it. */
type Row = readonly [name: string, value: ReactNode, long?: true];

function Rows({ rows }: { rows: readonly (Row | null)[] }): ReactNode {
  const said = rows.filter((row): row is Row => row !== null && row[1] !== '');
  if (said.length === 0) return null;
  return (
    <dl className="rei-dl">
      {said.map(([name, value, long], at) => (
        <div key={at} className={long === true ? 'rei-row rei-long' : 'rei-row'}>
          <dt>{name}</dt>
          <dd>{typeof value === 'string' ? <bdi>{value}</bdi> : value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A few in one row; of more than that the first. */
const listed = (all: readonly string[]): string => all.slice(0, MOST_IN_LINE).join(', ') + (all.length > MOST_IN_LINE ? ' …' : '');

const span = (from: string, to: string, figures: Figures): string => {
  if (from === '' && to === '') return '';
  if (from === to || to === '') return figures.day(from);
  return from === '' ? t('read.until', 'until {day}', { day: figures.day(to) }) : `${figures.day(from)} – ${figures.day(to)}`;
};

function Party({ title, one, figures }: { title: string; one: ReadParty; figures: Figures }): ReactNode {
  const town = [one.postcode, one.city].filter((part) => part !== '').join(' ');
  const lines = [one.otherName, ...one.street, town, one.region, one.country === '' ? '' : figures.country(one.country)].filter((line) => line !== '');
  return (
    <section>
      <h3>{title}</h3>
      <div className="rei-name">
        <bdi>{one.name === '' ? '–' : one.name}</bdi>
      </div>
      {lines.map((line, at) => (
        <div key={at}>
          <bdi>{line}</bdi>
        </div>
      ))}
      <div className="rei-small" style={{ marginTop: 6 }}>
        <Rows
          rows={[
            [t('read.party.vat', 'VAT ID'), one.vatId],
            [t('read.party.tax', 'Tax number'), one.taxNumber],
            [t('read.party.legal', 'Register number'), one.legalId],
            [t('read.party.id', 'Number'), listed(one.ids.filter((id) => id !== one.taxNumber && id !== one.vatId))],
            [t('read.party.contact', 'Contact'), one.contact],
            [t('read.party.phone', 'Phone'), one.phone],
            [t('read.party.email', 'Email'), one.email],
            [t('read.party.endpoint', 'Address for e-invoices'), one.endpoint === one.email ? '' : one.endpoint, true],
          ]}
        />
        {one.legalForm === '' ? null : (
          <div className="rei-pre">
            <bdi>{one.legalForm}</bdi>
          </div>
        )}
      </div>
    </section>
  );
}

/** Our words and the file's run each their own way: a name in our letters would else turn an Arabic sentence behind it around. */
function ChangeWords({ one, figures }: { one: ReadChange; figures: Figures }): ReactNode {
  const what = one.reason !== '' ? one.reason : one.added ? t('read.change.more', 'Extra charge') : t('read.change.less', 'Reduction');
  const how = one.percent === '' ? '' : one.of === '' ? apart(figures.percent(one.percent)) : t('read.change.of', '{rate} of {amount}', { rate: apart(figures.percent(one.percent)), amount: apart(figures.money(one.of)) });
  return (
    <span>
      <bdi>{what}</bdi>
      {how === '' ? null : ` (${how})`}
    </span>
  );
}

const signed = (one: ReadChange, figures: Figures): string => (one.amount === '' ? '' : `${one.added ? '+' : '−'}\u00a0${figures.money(one.amount)}`);

function Line({ line, figures }: { line: ReadLine; figures: Figures }): ReactNode {
  const words = { piece: t('read.unit.piece', 'pc'), flat: t('read.unit.flat', 'flat rate') };
  const unit = figures.unit(line.unit, words);
  const other = line.perUnit !== '' && line.perUnit !== line.unit;
  const per = line.per === '' || (!other && /^1(?:\.0*)?$/.test(line.per)) ? '' : t('read.line.per', 'for {count}', { count: apart(`${figures.plain(line.per)} ${other ? figures.unit(line.perUnit, words) || line.perUnit : unit}`.trim()) });
  const days = span(line.from, line.to, figures);
  const changed = line.priceOff !== '' && !/^0*(?:\.0*)?$/.test(line.priceOff);
  const category = categoryName(line.category);
  return (
    <tr className={line.apart ? 'apart' : undefined}>
      <td data-name={t('read.col.line', 'Line')}>
        <bdi>{line.id}</bdi>
      </td>
      <td className="wide">
        <div className="rei-line">
          <bdi>{line.name === '' ? '–' : line.name}</bdi>
        </div>
        <Some of={[line.about, ...line.notes].filter((text) => text !== '')} most={MOST_IN_LINE}>
          {(text, at) => (
            <div key={at} className="rei-pre rei-muted">
              <bdi>{text}</bdi>
            </div>
          )}
        </Some>
        {days === '' ? null : <div className="rei-small rei-muted">{days}</div>}
        {line.traits.length === 0 ? null : (
          <div className="rei-small rei-muted">
            <Some of={line.traits} most={MOST_IN_LINE}>
              {(trait, at) => (
                <div key={at}>
                  {/* A name of the sender's own runs its own way, ours the page's. */}
                  {trait.what.startsWith(':') ? <bdi>{traitName(trait.what)}</bdi> : traitName(trait.what)}: <bdi>{trait.what === 'origin' ? figures.country(trait.value) : trait.value}</bdi>
                </div>
              )}
            </Some>
          </div>
        )}
        <Some of={line.changes} most={MOST_IN_LINE}>
          {(one, at) => (
            <div key={at} className="rei-small rei-muted">
              <ChangeWords one={one} figures={figures} />: <span className="rei-num">{signed(one, figures)}</span>
            </div>
          )}
        </Some>
      </td>
      <td className="end rei-num" data-name={t('read.col.quantity', 'Quantity')}>
        {figures.plain(line.quantity)} <bdi>{unit}</bdi>
      </td>
      <td className="end rei-num" data-name={t('read.col.price', 'Price')}>
        {figures.price(line.price)}
        {per === '' ? null : <div className="rei-small rei-muted">{per}</div>}
        {!changed ? null : (
          <div className="rei-small rei-muted">
            {line.fullPrice === '' ? null : <bdi>{figures.price(line.fullPrice)}</bdi>} {line.priceUp ? '+' : '−'} <bdi>{figures.price(line.priceOff)}</bdi>
          </div>
        )}
      </td>
      <td className="end rei-num" data-name={t('read.col.tax', 'Tax')}>
        {figures.percent(line.rate)}
        {category === '' ? null : <div className="rei-small rei-muted">{category}</div>}
      </td>
      <td className="end rei-num" data-name={t('read.col.amount', 'Amount')}>
        {figures.money(line.amount)}
      </td>
    </tr>
  );
}

function Way({ one, reference }: { one: ReadPayment; reference: string }): ReactNode {
  return (
    <div className="rei-box">
      <div className="rei-line">{wayName(one.code)}</div>
      {one.words === '' ? null : (
        <div className="rei-muted">
          <bdi>{one.words}</bdi>
        </div>
      )}
      <Rows
        rows={[
          [t('read.pay.holder', 'Account holder'), one.holder],
          [t('read.pay.iban', 'IBAN'), one.iban === '' ? '' : <bdi className="rei-mono">{inFours(one.iban)}</bdi>],
          [t('read.pay.bic', 'BIC'), one.bic === '' ? '' : <bdi className="rei-mono">{one.bic}</bdi>],
          [t('read.pay.reference', 'Reference'), one.iban === '' ? '' : reference],
          [t('read.pay.cardNumber', 'Card'), one.card],
          [t('read.pay.mandate', 'Mandate'), one.mandate],
          [t('read.pay.debited', 'Taken from your account'), one.debited === '' ? '' : <bdi className="rei-mono">{inFours(one.debited)}</bdi>],
        ]}
      />
    </div>
  );
}

export function Paper({ invoice, locale, all = false }: { invoice: ReadInvoice; locale: string; /** Every line at once, as print needs it. */ all?: boolean }): ReactNode {
  const [more, setMore] = useState(all);
  const figures = figuresFor(locale, invoice.currency);
  const { totals } = invoice;
  // The address of a process says nothing to a person: it stands with the file's technical details.
  const facts = invoice.facts.filter((one) => one.what !== 'process');
  const lines = invoice.lines.slice(0, more ? LINES_MOST : LINES_FIRST);
  const way = wayOf(invoice.type);
  // Beside each account it is said what to write on the transfer; without one it stands for itself.
  const reference = invoice.payments.some((one) => one.iban !== '') ? '' : invoice.reference;
  /** The sum of the reductions, or of the extra charges, where it says more than the one line above it. */
  const inAll = (added: boolean, value: string): string => {
    const those = invoice.changes.filter((one) => one.added === added);
    return !/[1-9]/.test(value) || (those.length === 1 && Number(those[0]!.amount) === Number(value)) ? '' : value;
  };
  const sum = (name: string, value: string, big = false): ReactNode =>
    value === '' ? null : (
      <div className={big ? 'big' : undefined}>
        <span>{name}</span>
        <span className="rei-num">{figures.money(value)}</span>
      </div>
    );
  return (
    <article className="rei-card rei-paper" data-testid="read-paper">
      <header className="rei-top">
        <div>
          <h1>{typeName(invoice.type)}</h1>
          <div className="rei-name">
            <bdi>{invoice.number === '' ? '–' : invoice.number}</bdi>
          </div>
        </div>
        <div>
          <Rows
            rows={[
              [t('read.issued', 'Date'), figures.day(invoice.issued)],
              [t('read.due', 'Due'), figures.day(invoice.due)],
              [t('read.service', 'Period'), span(invoice.from, invoice.to, figures)],
              [t('read.delivered', 'Delivered or done'), figures.day(invoice.delivered)],
              ...invoice.before.slice(0, MOST).map((one): Row => [t('read.before', 'Belongs to invoice'), one.issued === '' ? one.number : <span>{t('read.before.of', '{number} of {day}', { number: apart(one.number), day: figures.day(one.issued) })}</span>]),
            ]}
          />
          <More all={invoice.before.length} shown={MOST} />
        </div>
      </header>

      <div className="rei-people">
        <Party title={t('read.from', 'From')} one={invoice.seller} figures={figures} />
        <Party title={t('read.to', 'To')} one={invoice.buyer} figures={figures} />
        {invoice.shipTo === null ? null : <Party title={t('read.shipTo', 'Delivered to')} one={invoice.shipTo} figures={figures} />}
        {invoice.payee === null ? null : <Party title={t('read.payee', 'The money goes to')} one={invoice.payee} figures={figures} />}
        {invoice.agent === null ? null : <Party title={t('read.agent', 'Represented for tax by')} one={invoice.agent} figures={figures} />}
      </div>

      {facts.length === 0 ? null : (
        <div className="rei-part">
          <Rows rows={facts.slice(0, MOST).map((one): Row => [factName(one.what), one.what === 'tax-point' ? figures.day(one.value) : one.value])} />
          <More all={facts.length} shown={MOST} />
        </div>
      )}

      {invoice.notes.length === 0 ? null : (
        <div className="rei-part">
          <Some of={invoice.notes}>
            {(note, at) => (
              <p key={at} className="rei-pre">
                <bdi>{note.text}</bdi>
              </p>
            )}
          </Some>
        </div>
      )}

      {invoice.lines.length === 0 ? null : (
        <div className="rei-part">
          <table className="rei-table">
            <thead>
              <tr>
                <th scope="col">{t('read.col.line', 'Line')}</th>
                <th scope="col">{t('read.col.what', 'What')}</th>
                <th scope="col" className="end">{t('read.col.quantity', 'Quantity')}</th>
                <th scope="col" className="end">{t('read.col.price', 'Price')}</th>
                <th scope="col" className="end">{t('read.col.tax', 'Tax')}</th>
                <th scope="col" className="end">{t('read.col.amount', 'Amount')}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, at) => (
                <Line key={at} line={line} figures={figures} />
              ))}
            </tbody>
          </table>
          {more ? (
            <More all={invoice.lines.length} shown={LINES_MOST} />
          ) : lines.length === invoice.lines.length ? null : (
            <p style={{ marginTop: 10 }}>
              <Button variant="secondary" size="sm" onClick={() => setMore(true)}>
                {invoice.lines.length > LINES_MOST
                  ? t('read.manyLines', 'Show {count} lines', { count: figures.plain(String(LINES_MOST)) })
                  : t('read.allLines', 'Show all {count} lines', { count: figures.plain(String(invoice.lines.length)) })}
              </Button>
            </p>
          )}
        </div>
      )}

      <div className="rei-part rei-sums">
        {sum(t('read.sum.lines', 'Lines'), invoice.changes.length === 0 && inAll(false, totals.less) === '' && inAll(true, totals.more) === '' ? '' : totals.lines)}
        <Some of={invoice.changes}>
          {(one, at) => (
            <div key={at}>
              <ChangeWords one={one} figures={figures} />
              <span className="rei-num">{signed(one, figures)}</span>
            </div>
          )}
        </Some>
        {sum(t('read.sum.less', 'Reductions in all'), inAll(false, totals.less))}
        {sum(t('read.sum.more', 'Extra charges in all'), inAll(true, totals.more))}
        {sum(t('read.sum.net', 'Net'), totals.net)}
        {invoice.taxes.slice(0, MOST).map((tax, at) => {
          const category = categoryName(tax.category);
          return (
            <div key={at}>
              <span>
                {t('read.sum.tax', 'Tax {rate} on {net}', { rate: apart(figures.percent(tax.rate === '' ? '0' : tax.rate)), net: apart(figures.money(tax.net)) })}
                {category === '' ? null : `, ${category}`}
                {[tax.reason, tax.code].filter((text) => text !== '').map((text) => (
                  <span key={text} className="rei-small rei-muted" style={{ display: 'block' }}>
                    <bdi>{text}</bdi>
                  </span>
                ))}
              </span>
              <span className="rei-num">{figures.money(tax.tax)}</span>
            </div>
          );
        })}
        <More all={invoice.taxes.length} shown={MOST} />
        {sum(t('read.sum.allTax', 'Tax in all'), invoice.taxes.length === 1 ? '' : totals.tax)}
        {invoice.taxElsewhere === null ? null : (
          <div className="rei-muted">
            <span>{t('read.sum.taxElsewhere', 'Tax in {currency}', { currency: invoice.taxElsewhere.currency })}</span>
            <span className="rei-num">{figures.money(invoice.taxElsewhere.amount, invoice.taxElsewhere.currency)}</span>
          </div>
        )}
        {sum(t('read.sum.gross', 'Total'), totals.gross)}
        {sum(t('read.sum.paid', 'Already paid'), /[1-9]/.test(totals.paid) ? totals.paid : '')}
        <Some of={invoice.collected}>
          {(one, at) => (
            <div key={at}>
              <span>
                {t('read.sum.collected', 'Collected for others')}
                {one.reason === '' ? null : <>: <bdi>{one.reason}</bdi></>}
              </span>
              <span className="rei-num">{figures.money(one.amount)}</span>
            </div>
          )}
        </Some>
        {sum(t('read.sum.rounding', 'Rounding'), /[1-9]/.test(totals.rounding) ? totals.rounding : '')}
        {sum(dueName(invoice.type), totals.due, true)}
      </div>

      {invoice.payments.length === 0 && invoice.terms.length === 0 && reference === '' ? null : (
        <section className="rei-part">
          <h3>{way === 'pay' ? t('read.pay.title', 'How to pay') : t('read.pay.titleOther', 'Payment')}</h3>
          <Some of={invoice.terms}>
            {(text, at) => (
              <p key={at} className="rei-pre">
                <bdi>{figures.day(text)}</bdi>
              </p>
            )}
          </Some>
          <Rows rows={[[t('read.pay.reference', 'Reference'), reference]]} />
          <div className="rei-pay">
            <Some of={invoice.payments}>{(one, at) => <Way key={at} one={one} reference={invoice.reference} />}</Some>
          </div>
        </section>
      )}

      {invoice.papers.length === 0 ? null : (
        <section className="rei-part">
          <h3>{t('read.papers.title', 'Attached to the invoice')}</h3>
          <ul className="rei-files">
            {invoice.papers.slice(0, MOST).map((paper, at) => {
              const names = [paper.about, paper.name, paper.id].filter((text, nth, every) => text !== '' && every.indexOf(text) === nth);
              return (
                <li key={at}>
                  <div className="grow">
                    <bdi>{names[0] ?? '–'}</bdi>
                    <div className="rei-small rei-muted">
                      {[...names.slice(1), paper.address, paper.data === '' ? '' : figures.size(paperSize(paper))].filter((text) => text !== '').map((text, nth) => (
                        <span key={nth}>
                          {nth === 0 ? '' : ' · '}
                          <bdi>{text}</bdi>
                        </span>
                      ))}
                    </div>
                  </div>
                  {paper.data === '' ? null : <SavePaper paper={paper} name={names[0] ?? ''} />}
                </li>
              );
            })}
          </ul>
          <More all={invoice.papers.length} shown={MOST} />
        </section>
      )}

      {invoice.rest.length === 0 ? null : (
        <section className="rei-part">
          <h3>{t('read.rest.title', 'Also in the file')}</h3>
          <dl className="rei-rest">
            {invoice.rest.map((one, at) => (
              <div key={at}>
                <dt>
                  <bdi>{one.where}</bdi>
                </dt>
                <dd>
                  <bdi>{one.value}</bdi>
                  {one.cut ? <span className="rei-muted"> {t('read.rest.cut', '… (longer in the file)')}</span> : null}
                </dd>
              </div>
            ))}
          </dl>
          {invoice.rest.length < REST_MOST ? null : <p className="rei-muted">{t('read.rest.more', 'There is more. The rest is not shown here.')}</p>}
        </section>
      )}
    </article>
  );
}

function SavePaper({ paper, name }: { paper: ReadInvoice['papers'][number]; name: string }): ReactNode {
  const [refused, setRefused] = useState(false);
  if (refused) return <span className="rei-small rei-muted">{t('read.papers.refused', 'Not a kind of file an invoice may bring, so it is not saved.')}</span>;
  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={t('read.papers.saveNamed', 'Save {name}', { name })}
      onClick={() => {
        const file = paperFile(paper);
        if (file === null) setRefused(true);
        else save(file);
      }}
    >
      {t('read.papers.save', 'Save')}
    </Button>
  );
}
