/** `staff-rota-settings`: the numbers, `/first-run` the first day. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { useWhere } from '../../shared/where.ts';
import { REFUSAL, SETUP, SHARED } from '../../strings/index.ts';
import { FirstRun } from './FirstRun.tsx';
import { Settings } from './Settings.tsx';

const t = wordsFor(REFUSAL, SETUP, SHARED);

export default function SetupSettingsPage(): ReactNode {
  const [view] = useWhere();
  if (view === 'first-run') return <FirstRun t={t} />;
  return <Settings t={t} />;
}
