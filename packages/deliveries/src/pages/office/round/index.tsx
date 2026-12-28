/** `deliveries-round/12`: one round. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { ROUND, SHARED } from '../../strings/index.ts';
import { Gate } from '../common/Gate.tsx';
import { useWhere } from '../common/where.ts';
import { RoundScreen } from './Round.tsx';

const t = wordsFor(SHARED, ROUND);

export default function RoundPage(): ReactNode {
  const [id] = useWhere();
  return (
    <Gate t={t} title={t('round.title', 'Round')} testId="deliveries-round" may="change">
      {() => <RoundScreen key={id} t={t} id={/^\d+$/.test(id ?? '') ? id! : '0'} />}
    </Gate>
  );
}
