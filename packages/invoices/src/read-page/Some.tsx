import type { ReactNode } from 'react';

import { t } from './messages.ts';

/** Of anything else an invoice has a handful; a file made to do harm may have a hundred thousand. */
export const MOST = 100;

/** The first of them, and a word on how many more there are. */
export function Some<T>({ of, most = MOST, children }: { of: readonly T[]; most?: number; children: (one: T, at: number) => ReactNode }): ReactNode {
  return (
    <>
      {of.slice(0, most).map(children)}
      <More all={of.length} shown={most} />
    </>
  );
}

export function More({ all, shown }: { all: number; shown: number }): ReactNode {
  if (all <= shown) return null;
  return <div className="rei-more">{t('read.more', '{count, plural, one {# more is in the file and not shown here.} other {# more are in the file and not shown here.}}', { count: all - shown })}</div>;
}
