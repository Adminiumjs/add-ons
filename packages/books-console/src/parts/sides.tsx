/** A document with both its sides: what was sold, and how it was paid. Every figure and every sum is the server's. */
import type { ReactNode } from 'react';

import { useAsk } from '../ask.ts';
import { useDoors, type BooksDocument, type Company } from '../doors.ts';
import type { BooksService } from '../service.ts';
import { Card, Money, Mono } from './parts.tsx';
import { useTalk } from './talk.tsx';

export function Sides({ document, company }: { document: BooksDocument; company: Company; service: BooksService }): ReactNode {
  const { t } = useTalk();
  const doors = useDoors();
  // Who may only read is not told the company's accounts: the account's own id then stands there.
  const lists = useAsk(company.open ? `lists ${company.id}` : null, () => doors.lists(company.id));
  const account = (id: string): ReactNode => {
    const found = lists.data?.accounts.find((one) => one.id === id);
    return found === undefined ? <Mono>{id}</Mono> : <>{found.code === null ? null : <><Mono>{found.code}</Mono> </>}{found.name}</>;
  };
  const code = (id: string): string => lists.data?.taxCodes.find((one) => one.id === id)?.name ?? id;
  const { currency, decimals } = document;
  const row = (key: string, what: ReactNode, minor: number, to: ReactNode, tax: ReactNode): ReactNode => (
    <li key={key} className="bc-over" style={{ padding: '9px 0' }}>
      <div className="bc-row" style={{ alignItems: 'baseline' }}><span className="bc-grow bc-any" style={{ fontWeight: 600 }}>{what}</span><span style={{ fontWeight: 600 }}><Money minor={minor} currency={currency} decimals={decimals} /></span></div>
      <div className="bc-mut bc-small">{to}</div>
      {tax}
    </li>
  );
  return (
    <div className="bc-two">
      {document.lines.length === 0 ? null : <Card label={t('whatSold')}>
        <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <h3 className="bc-h2" style={{ marginBottom: 6 }}>{t('whatSold')}</h3>
          <ul style={{ flex: 1 }}>
            {document.lines.map((line, index) =>
              row(
                String(index),
                line.text,
                line.net,
                account(line.account),
                line.taxCode === null ? null : <div className="bc-row" style={{ alignItems: 'baseline', marginTop: 3 }}><span className="bc-grow bc-mut">{t('tax')} · {code(line.taxCode)}</span><Money minor={line.tax} currency={currency} decimals={decimals} /></div>,
              ),
            )}
          </ul>
          <div className="bc-sum"><b className="bc-grow">{t('total')}</b><b style={{ fontSize: 17 }}><Money minor={document.total} currency={currency} decimals={decimals} /></b></div>
        </div>
      </Card>}
      {document.money.length === 0 ? null : (
        <Card label={t('howPaid')}>
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            <h3 className="bc-h2" style={{ marginBottom: 6 }}>{t('howPaid')}</h3>
            <ul style={{ flex: 1 }}>{document.money.map((one, index) => row(String(index), account(one.account), one.amount, null, null))}</ul>
            <div className="bc-sum"><b className="bc-grow">{t('total')}</b><b style={{ fontSize: 17 }}><Money minor={document.total} currency={currency} decimals={decimals} /></b></div>
          </div>
        </Card>
      )}
    </div>
  );
}
