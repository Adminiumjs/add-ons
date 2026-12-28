/** `staff-rota-people`: the people, `/<id>` one of them, `/away` the absences nobody is linked to. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { useWhere } from '../../shared/where.ts';
import { AWAY, REFUSAL, SETUP, SHARED } from '../../strings/index.ts';
import { AwayWho } from './AwayWho.tsx';
import { People } from './People.tsx';
import { PersonPage } from './PersonPage.tsx';

const t = wordsFor(REFUSAL, SETUP, SHARED, AWAY);

export default function SetupPeoplePage(): ReactNode {
  const [view] = useWhere();
  if (view === 'away') return <AwayWho t={t} />;
  if (view !== undefined) return <PersonPage key={view} t={t} personId={view} />;
  return <People t={t} />;
}
