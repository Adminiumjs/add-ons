/** `staff-rota-requests`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { REFUSAL, REQUESTS, SAY, SHARED, START, WARN } from '../strings/index.ts';
import { Requests } from './Requests.tsx';

const t = wordsFor(REQUESTS, SAY, WARN, REFUSAL, SHARED, START);

export default function RequestsPage(): ReactNode {
  return <Requests t={t} />;
}
