/** `deliveries-where`: one order by its number, for people who may not see customers. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { SHARED, WHERE } from '../../strings/index.ts';
import { Gate } from '../common/Gate.tsx';
import { useWhere } from '../common/where.ts';
import { Where } from './Where.tsx';

const t = wordsFor(SHARED, WHERE);

export default function WherePage(): ReactNode {
  const [asked] = useWhere();
  return (
    <Gate t={t} title={t('where.title', 'Where is it')} testId="deliveries-where" may="read">
      {() => <Where t={t} asked={asked ?? ''} />}
    </Gate>
  );
}
