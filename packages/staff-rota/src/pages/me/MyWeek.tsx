/** Seven days with who else is on, changed shifts marked until they are opened. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function MyWeek({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.week.title', 'My week')} screen="me-week" />;
}
