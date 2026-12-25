/** `deliveries-not-finished`: what has no good end yet. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NOT_FINISHED, SHARED } from '../../strings/index.ts';
import { Gate } from '../common/Gate.tsx';
import { NotFinished } from './NotFinished.tsx';

const t = wordsFor(SHARED, NOT_FINISHED);

export default function NotFinishedPage(): ReactNode {
  return (
    <Gate t={t} title={t('notFinished.title', 'Not finished')} testId="deliveries-not-finished" may="change">
      {() => <NotFinished t={t} />}
    </Gate>
  );
}
