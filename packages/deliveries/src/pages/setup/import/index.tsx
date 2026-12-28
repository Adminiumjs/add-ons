/** `deliveries-import`: a list of orders or addresses. A screen of its own, so that nobody loads it who does not bring one. */
import type { ReactNode } from 'react';

import { alsoCalled } from '../../../import/columns.ts';
import { wordsFor } from '../../shared/messages.ts';
import { SETUP, SHARED } from '../../strings/index.ts';
import { Gate } from '../../vans/common/Gate.tsx';
import { ImportPage } from './Import.tsx';

const t = wordsFor(SHARED, SETUP);
Object.values(SETUP).forEach(alsoCalled);

export default function Page(): ReactNode {
  return (
    <Gate t={t} title={t('setup.import', 'Bring a list')} testId="deliveries-import">
      {() => <ImportPage t={t} />}
    </Gate>
  );
}
