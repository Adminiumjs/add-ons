/** One shift: its times, break, job and person, and the notes for the lead and for the person. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Shift({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('plan.shift.title', 'Shift')} screen="shift" />;
}
