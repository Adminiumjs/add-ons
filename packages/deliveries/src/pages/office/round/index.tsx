/** One round: its stops in order, the map, and letting it out. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { ROUND, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, ROUND);

export default function RoundPage(): ReactNode {
  return <NotYet t={t} title={t('round.title', 'Round')} />;
}
