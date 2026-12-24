/** One person’s week: taps, versions with their reasons, corrections, and the printed page. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function PersonWeek({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('hours.person.title', 'One week')} screen="person-week" />;
}
