/** `staff-rota-requests`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { REFUSAL, REQUESTS, SHARED, WEEK } from '../strings/index.ts';
import { Requests } from './Requests.tsx';

const t = wordsFor(REQUESTS, WEEK, REFUSAL, SHARED);

export default function RequestsPage(): ReactNode {
  return <Requests t={t} />;
}
