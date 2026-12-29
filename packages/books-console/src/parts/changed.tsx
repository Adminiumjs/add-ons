/** A day somebody left out, whose figures changed since: what they were, what they are, and what each answer does. Every sum is the server's. */
import type { ReactNode } from 'react';

import type { ChangedDay, ChangedSums, EntryView } from '../doors.ts';
import { Taxed } from './figures.tsx';
import { Card, Heading, Money } from './parts.tsx';
import { useTalk } from './talk.tsx';

/** The lines that are not the same before and now, sales first. */
function linesOf({ before, after }: Pick<ChangedDay, 'before' | 'after'>) {
  const apart = <T extends { line: string }>(was: readonly T[], is: readonly T[], same: (a: T | undefined, b: T | undefined) => boolean) =>
    [...new Set([...was, ...is].map((one) => one.line))].map((line) => ({ line, was: was.find((one) => one.line === line), is: is.find((one) => one.line === line) })).filter((one) => !same(one.was, one.is));
  return {
    sales: apart<ChangedSums['lines'][number]>(before.lines, after.lines, (a, b) => (a?.net ?? 0) === (b?.net ?? 0) && (a?.tax ?? 0) === (b?.tax ?? 0)),
    money: apart<ChangedSums['money'][number]>(before.money, after.money, (a, b) => (a?.amount ?? 0) === (b?.amount ?? 0)),
  };
}

/** `send`: the button that sends it, by its name. `out`: the one that leaves it out. Left out: this person, or this moment, has no such button. */
export function Changed({ changed, entry, send, out, onOpen }: { changed: ChangedDay; entry: EntryView['entry']; send?: string; out?: string; onOpen: (entry: string) => void }): ReactNode {
  const { t, say, line } = useTalk();
  const { before, after } = changed;
  const { sales, money } = linesOf(changed);
  const of = { currency: entry.currency, decimals: entry.decimals };
  const row = (key: string, what: string, was: ReactNode, is: ReactNode): ReactNode => <tr key={key}><th scope="row">{what}</th><td>{was}</td><td>{is}</td></tr>;
  return (
    <Card label={t('outBefore')}>
      <Heading title={t('outBefore')} text={<>{t('outBeforeText')}{changed.entry.reason === null ? null : <><br />{say('reasonIs', { r: <bdi>{changed.entry.reason}</bdi> })}</>}</>} action={<button type="button" className="bc-link" onClick={() => onOpen(changed.entry.id)}>{t('openEntry')}</button>} />
      <table className="bc-then" aria-label={t('whatChanged')}>
        <thead><tr><th scope="col">{t('whatChanged')}</th><th scope="col">{t('figuresBefore')}</th><th scope="col">{t('figuresNow')}</th></tr></thead>
        <tbody>
          {row('total', t('total'), <Money minor={before.total} {...of} />, <Money minor={after.total} {...of} />)}
          {row('tax', t('tax'), <Money minor={before.tax} {...of} />, <Money minor={after.tax} {...of} />)}
          {sales.map((one) => row(one.line, line(one.line), <Taxed net={one.was?.net ?? 0} tax={one.was?.tax ?? 0} {...of} />, <Taxed net={one.is?.net ?? 0} tax={one.is?.tax ?? 0} {...of} />))}
          {money.map((one) => row(`paid ${one.line}`, t('paidBy', { l: line(one.line) }), <Money minor={one.was?.amount ?? 0} {...of} />, <Money minor={one.is?.amount ?? 0} {...of} />))}
        </tbody>
      </table>
      {send === undefined && out === undefined ? null : (
        <ul style={{ display: 'grid', gap: 6 }}>
          {send === undefined ? null : <li>{t('changeSent', { b: send })}</li>}
          {out === undefined ? null : <li>{t('changeOut', { b: out })}</li>}
        </ul>
      )}
    </Card>
  );
}
