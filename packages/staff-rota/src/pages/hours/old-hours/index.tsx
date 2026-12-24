/** `staff-rota-old-hours`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { HOURS, REFUSAL, SHARED } from '../../strings/index.ts';
import { OldHours } from './OldHours.tsx';

const t = wordsFor(HOURS, REFUSAL, SHARED);

export default function HoursOldHoursPage(): ReactNode {
  return <OldHours t={t} />;
}
