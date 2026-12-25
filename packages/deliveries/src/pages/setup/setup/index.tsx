/** The set-up, one step after the other and later the place where all of it is changed; and the way in for a list of orders or addresses. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { SETUP, SHARED } from '../../strings/index.ts';
import { Gate } from '../../vans/common/Gate.tsx';
import { useWhere } from '../../vans/common/where.ts';
import { ImportPage } from './Import.tsx';
import { SetupPage } from './Setup.tsx';

const t = wordsFor(SHARED, SETUP);

export default function Page(): ReactNode {
  const [step] = useWhere();
  return (
    <Gate t={t} title={t('setup.title', 'Set-up')} testId="deliveries-setup">
      {() => (step === 'import' ? <ImportPage t={t} /> : <SetupPage t={t} asked={step ?? null} />)}
    </Gate>
  );
}
