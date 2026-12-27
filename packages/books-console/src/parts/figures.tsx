/** What one row, or a whole list, gave: sales with their tax, and money by its way. Every figure is the server's. */
import type { ReactNode } from 'react';

import type { Figures } from '../doors.ts';
import { sidesOf } from '../model.ts';
import { Card, Facts, Heading, Money } from './parts.tsx';
import { useTalk } from './talk.tsx';

export function Sums({ figures, currency, label }: { figures: Figures; currency: string; label?: string }): ReactNode {
  const { t, line } = useTalk();
  const { sales, money } = sidesOf(figures);
  if (sales.length + money.length === 0) return null;
  const shown = [
    ...sales.map((one) => [line(one.line), <Taxed key={one.line} net={one.net} tax={one.tax} currency={currency} />] as const),
    ...money.map((one) => [t('paidBy', { l: line(one.line) }), <Money key={one.line} minor={one.amount} currency={currency} />] as const),
  ];
  return label === undefined ? <div className="bc-small" style={{ maxWidth: 520 }}><Facts facts={shown} /></div> : <Card label={label}><Heading title={label} /><Facts facts={shown} /></Card>;
}

/** An amount, and the tax on top of it. */
export function Taxed({ net, tax, currency, decimals }: { net: number; tax: number; currency: string; decimals?: number }): ReactNode {
  const { t } = useTalk();
  const of = decimals === undefined ? {} : { decimals };
  return <span><Money minor={net} currency={currency} {...of} />{tax === 0 ? null : <span className="bc-mut bc-small"> + <Money minor={tax} currency={currency} {...of} /> {t('tax')}</span>}</span>;
}
