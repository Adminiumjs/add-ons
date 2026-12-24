/** `staff-rota-pay-file`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { HOURS, REFUSAL, SHARED } from '../../strings/index.ts';
import { PayFile } from './PayFile.tsx';

const t = wordsFor(HOURS, REFUSAL, SHARED);

export default function HoursPayFilePage(): ReactNode {
  return <PayFile t={t} />;
}
