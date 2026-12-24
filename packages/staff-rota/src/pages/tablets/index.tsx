/** `staff-rota-tablets`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { REFUSAL, SHARED, TABLETS } from '../strings/index.ts';
import { Tablets } from './Tablets.tsx';

const t = wordsFor(REFUSAL, SHARED, TABLETS);

export default function TabletsPage(): ReactNode {
  return <Tablets t={t} />;
}
