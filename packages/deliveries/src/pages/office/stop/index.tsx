/** One stop: who and where, its tries, the handover and what the customer was told. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { STOP, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, STOP);

export default function StopPage(): ReactNode {
  return <NotYet t={t} title={t('stop.title', 'Stop')} />;
}
