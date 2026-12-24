/** The week’s stays, breaks and total over all places, what a lead changed, and "Something is wrong". */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function MyHours({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.hours.title', 'My hours')} screen="me-hours" />;
}
