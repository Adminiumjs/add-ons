/** `staff-rota-old-hours`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { OLD, REFUSAL, SHARED } from '../../strings/index.ts';
import { OldHours } from './OldHours.tsx';

const t = wordsFor(OLD, REFUSAL, SHARED);

export default function HoursOldHoursPage(): ReactNode {
  return <OldHours t={t} />;
}
