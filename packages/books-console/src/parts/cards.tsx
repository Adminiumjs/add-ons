/** What is left on gift cards, against what the books owe on them: the server's sentence, and the figures behind it. */
import type { ReactNode } from 'react';

import type { CardsProof } from '../doors.ts';
import { Alert } from '../kit.ts';
import type { WordKey } from '../words/index.ts';
import { Facts, Money, Name, Told } from './parts.tsx';
import { useTalk } from './talk.tsx';

type Figure = 'cards' | 'booked' | 'waiting' | 'leftOut' | 'byHand' | 'notSent' | 'differs';
const COLUMNS: readonly (readonly [Figure, WordKey])[] = [['cards', 'cardsDid'], ['booked', 'cardsBooked'], ['waiting', 'cardsWaiting'], ['leftOut', 'listOut'], ['byHand', 'cardsHand'], ['notSent', 'cardsNotGone'], ['differs', 'cardsApartBy']];

export function Cards({ cards, currency }: { cards: CardsProof; currency: string }): ReactNode {
  const { t, day } = useTalk();
  const money = (minor: number): ReactNode => <Money minor={minor} currency={currency} decimals={cards.decimals} />;
  // A column in which nothing stands only makes the others narrow.
  const columns = COLUMNS.filter(([of]) => of === 'cards' || of === 'booked' || cards.apps.some((app) => app[of] !== 0));
  const facts: (readonly [ReactNode, ReactNode])[] = [
    [t('cardsStart'), money(cards.start)],
    ...(cards.startWritten === null || cards.startWritten === cards.start ? [] : [[t('cardsThen'), money(cards.startWritten)] as const]),
    ...(cards.brought === 0 ? [] : [[t('cardsBrought'), money(cards.brought)] as const]),
    [t('cardsLeft'), money(cards.left)],
    ...(cards.byHand === 0 ? [] : [[t('cardsHand'), money(cards.byHand)] as const]),
  ];
  return (
    <div className="bc-line" style={{ display: 'grid', gap: 10 }}>
      <Alert tone={cards.differs !== 0 ? 'warn' : cards.notSent !== 0 ? 'info' : 'pos'} title={cards.say} />
      <details open={cards.differs !== 0}>
        <summary>{t('cardsTitle')}</summary>
        <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
          <p className="bc-mut">{t('cardsEvening', { d: day(cards.day) })}</p>
          <div className="bc-small" style={{ maxWidth: 520 }}><Facts facts={facts} /></div>
          {cards.apps.length === 0 ? null : (
            <table className="bc-lines" aria-label={t('cardsTitle')}>
              <thead><tr><th scope="col">{t('cardsApp')}</th>{columns.map(([of, word]) => <th key={of} scope="col" className="bc-end">{t(word)}</th>)}</tr></thead>
              <tbody>
                {cards.apps.map((app) => (
                  <tr key={app.app}>
                    <td><b><Name>{app.app}</Name></b>{app.on ? null : <div className="bc-mut bc-small">{t('gearOff')}</div>}</td>
                    {columns.map(([of, word]) => <td key={of} className="bc-end bc-f"><Told word={t(word)}>{money(app[of])}</Told></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </details>
    </div>
  );
}
