/** `staff-rota-people`: the people, `/away` the absences nobody is linked to. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { useWhere } from '../../shared/where.ts';
import { REFUSAL, SETUP, SHARED } from '../../strings/index.ts';
import { AwayWho } from './AwayWho.tsx';
import { People } from './People.tsx';

const t = wordsFor(REFUSAL, SETUP, SHARED);

export default function SetupPeoplePage(): ReactNode {
  const [view] = useWhere();
  if (view === 'away') return <AwayWho t={t} />;
  return <People t={t} />;
}
