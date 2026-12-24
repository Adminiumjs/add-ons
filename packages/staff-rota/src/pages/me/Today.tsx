/** Today: the shift, one large button, a note from the lead; and at work: since when, the break, clocking out. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Today({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.today.title', 'Today')} screen="me-today" />;
}
