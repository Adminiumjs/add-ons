/** The first run: a place, people, the numbers, a tablet or not. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function FirstRun({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('setup.firstRun.title', 'Set up')} screen="first-run" />;
}
