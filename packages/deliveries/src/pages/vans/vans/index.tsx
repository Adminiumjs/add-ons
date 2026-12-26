/** The vans, what is due on them and what is wrong with them; behind each, its faults. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { SHARED, VANS } from '../../strings/index.ts';
import { Gate } from '../common/Gate.tsx';
import { useWhere } from '../common/where.ts';
import { OneVanPage } from './Van.tsx';
import { VansPage } from './Vans.tsx';

const t = wordsFor(SHARED, VANS);

export default function Page(): ReactNode {
  const [id] = useWhere();
  return (
    <Gate t={t} title={t('vans.title', 'Vans')} testId="deliveries-vans">
      {() => (id === undefined ? <VansPage t={t} /> : <OneVanPage key={id} t={t} id={id} />)}
    </Gate>
  );
}
