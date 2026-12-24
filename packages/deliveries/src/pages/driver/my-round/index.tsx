/** The driver’s own round, stop by stop. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { MY_ROUND, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, MY_ROUND);

export default function MyRoundPage(): ReactNode {
  return <NotYet t={t} title={t('myRound.title', 'My round')} />;
}
