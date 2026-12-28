/** `deliveries-stop/57`: one stop. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { SHARED, STOP } from '../../strings/index.ts';
import { Gate } from '../common/Gate.tsx';
import { useWhere } from '../common/where.ts';
import { StopScreen } from './Stop.tsx';

const t = wordsFor(SHARED, STOP);

export default function StopPage(): ReactNode {
  const [id] = useWhere();
  return (
    <Gate t={t} title={t('stop.title', 'Stop')} testId="deliveries-stop" may="change">
      {() => <StopScreen key={id} t={t} id={/^\d+$/.test(id ?? '') ? id! : '0'} />}
    </Gate>
  );
}
