/** A document with both its sides: what was sold, and how it was paid. Every figure and every sum is the server's. */
import type { ReactNode } from 'react';

import { useAsk } from '../ask.ts';
import { useDoors, type Company, type EntryView } from '../doors.ts';
import type { BooksService } from '../service.ts';
import { Card, Money, Mono } from './parts.tsx';
import { useTalk } from './talk.tsx';
import { codeName } from './words-of.tsx';

/** `even`: both sides come to the total of the entry. Where that did not hold, no sum stands under how it was paid. */
export function Sides({ view, company, service, even = true }: { view: Pick<EntryView, 'entry' | 'sides'>; company: Company; service: BooksService; even?: boolean }): ReactNode {
  const talk = useTalk();
  const { t, tag, line: nameOf } = talk;
  const doors = useDoors();
  // Who may only read is not told the company's accounts: the account's own id then stands there.
  const lists = useAsk(company.open ? `lists ${company.id}` : null, () => doors.lists(company.id));
  const { entry, sides } = view;
  if (sides === null) return null;
  const account = (id: string | null, line: string): ReactNode => {
    // A line no file can carry never gets an account: it is entered by hand.
    if (id === null) return t(entry.state === 'sent' ? 'accountThen' : service.file?.byHand({ line }, tag) != null ? 'byHand' : 'noAccountYet');
    const found = lists.data?.accounts.find((one) => one.id === id);
    return found === undefined ? <Mono>{id}</Mono> : <>{found.code === null ? null : <><Mono>{found.code}</Mono> </>}{found.name}</>;
  };
  const code = (id: string): string => codeName(service, id, lists.data?.taxCodes, talk);
  const { currency } = entry;
  const { decimals } = sides;
  const row = (key: string, what: ReactNode, minor: number, to: ReactNode, tax: ReactNode): ReactNode => (
    <li key={key} className="bc-over" style={{ padding: '9px 0' }}>
      <div className="bc-row" style={{ alignItems: 'baseline' }}><span className="bc-grow bc-any" style={{ fontWeight: 600 }}>{what}</span><span style={{ fontWeight: 600 }}><Money minor={minor} currency={currency} decimals={decimals} /></span></div>
      <div className="bc-mut bc-small">{to}</div>
      {tax}
    </li>
  );
  const side = (title: string, rows: ReactNode, sum: boolean): ReactNode => (
    <Card label={title}>
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
        <h3 className="bc-h2" style={{ marginBottom: 6 }}>{title}</h3>
        <ul style={{ flex: 1 }}>{rows}</ul>
        {sum ? <div className="bc-sum"><b className="bc-grow">{t('total')}</b><b style={{ fontSize: 17 }}><Money minor={entry.total} currency={currency} decimals={decimals} /></b></div> : null}
      </div>
    </Card>
  );
  return (
    <div className="bc-two">
      {sides.lines.length === 0 ? null : side(
        t('whatSold'),
        sides.lines.map((line) =>
          row(
            line.line,
            nameOf(line.line),
            line.net,
            account(line.account, line.line),
            line.tax === 0 && line.taxCode === null ? null : <div className="bc-row" style={{ alignItems: 'baseline', marginTop: 3 }}><span className="bc-grow bc-mut">{line.taxCode === null ? t('tax') : `${t('tax')} · ${code(line.taxCode)}`}</span><Money minor={line.tax} currency={currency} decimals={decimals} /></div>,
          ),
        ),
        true,
      )}
      {sides.money.length === 0 ? null : side(t('howPaid'), sides.money.map((one) => row(one.line, nameOf(one.line), one.amount, account(one.account, one.line), null)), even || sides.lines.length === 0)}
    </div>
  );
}
