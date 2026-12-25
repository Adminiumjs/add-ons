/** `staff-rota-pay-file`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { HOURS, PAY, REFUSAL, SHARED } from '../../strings/index.ts';
import { PayFile } from './PayFile.tsx';

const t = wordsFor(PAY, HOURS, REFUSAL, SHARED);

export default function HoursPayFilePage(): ReactNode {
  return <PayFile t={t} />;
}
