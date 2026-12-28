/** `staff-rota-clear-up`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { HOURS, REFUSAL, SHARED, START } from '../../strings/index.ts';
import { ClearUp } from './ClearUp.tsx';

const t = wordsFor(HOURS, REFUSAL, SHARED, START);

export default function HoursClearUpPage(): ReactNode {
  return <ClearUp t={t} />;
}
