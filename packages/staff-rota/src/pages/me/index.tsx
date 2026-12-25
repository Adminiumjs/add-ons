/** `staff-rota-me`: the phone. `/week`, `/open`, `/swap`, `/cannot`, `/hours`, `/left/<stay>`, `/about`. */
import type { ReactNode } from 'react';

import { wordsFor } from '../shared/messages.ts';
import { useWhere } from '../shared/where.ts';
import { ME, REFUSAL, SHARED, WEEK } from '../strings/index.ts';
import { AboutMe } from './AboutMe.tsx';
import { Cannot } from './Cannot.tsx';
import { MyHours } from './MyHours.tsx';
import { MyWeek } from './MyWeek.tsx';
import { OpenShifts } from './OpenShifts.tsx';
import { Swap } from './Swap.tsx';
import { Today } from './Today.tsx';
import { WhenDidYouLeave } from './WhenDidYouLeave.tsx';

const t = wordsFor(ME, WEEK, REFUSAL, SHARED);

export default function MePage(): ReactNode {
  const [view] = useWhere();
  if (view === 'week') return <MyWeek t={t} />;
  if (view === 'open') return <OpenShifts t={t} />;
  if (view === 'swap') return <Swap t={t} />;
  if (view === 'cannot') return <Cannot t={t} />;
  if (view === 'hours') return <MyHours t={t} />;
  if (view === 'left') return <WhenDidYouLeave t={t} />;
  if (view === 'about') return <AboutMe t={t} />;
  return <Today t={t} />;
}
