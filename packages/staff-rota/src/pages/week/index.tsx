/** `staff-rota-week`: the week, `/shift/<id>` the week with one shift open, `/publish/<week>` publishing. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { useWhere } from '../shared/where.ts';
import { AWAY, REFUSAL, SAY, SHARED, START, WARN, WEEK } from '../strings/index.ts';
import { Publish } from './Publish.tsx';
import { Week } from './Week.tsx';

const t = wordsFor(WEEK, SAY, WARN, REFUSAL, SHARED, START, AWAY);

export default function WeekPage(): ReactNode {
  const [view, id] = useWhere();
  if (view === 'publish' && id !== undefined) return <Publish key={id} t={t} weekId={id} />;
  return <Week key={view === 'shift' ? id : 'week'} t={t} {...(view === 'shift' && id !== undefined ? { shiftId: id } : {})} />;
}
