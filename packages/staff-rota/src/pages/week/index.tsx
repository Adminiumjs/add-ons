/** `staff-rota-week`: the week, `/shift/<id>` one shift, `/publish/<week>` publishing. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { useWhere } from '../shared/where.ts';
import { WEEK, REFUSAL, SHARED } from '../strings/index.ts';
import { Publish } from './Publish.tsx';
import { Shift } from './Shift.tsx';
import { Week } from './Week.tsx';

const t = wordsFor(WEEK, REFUSAL, SHARED);

export default function PlanPage(): ReactNode {
  const [view] = useWhere();
  if (view === 'shift') return <Shift t={t} />;
  if (view === 'publish') return <Publish t={t} />;
  return <Week t={t} />;
}
