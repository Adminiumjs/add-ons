/** `staff-rota-hours`: the hours of a week, `/person/<sheet>` one person’s week. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { useWhere } from '../../shared/where.ts';
import { HOURS, REFUSAL, SHARED, START } from '../../strings/index.ts';
import { Hours } from './Hours.tsx';
import { PersonWeek } from './PersonWeek.tsx';

const t = wordsFor(HOURS, REFUSAL, SHARED, START);

export default function HoursWeeksPage(): ReactNode {
  const [view] = useWhere();
  if (view === 'person') return <PersonWeek t={t} />;
  return <Hours t={t} />;
}
