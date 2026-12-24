/** Open shifts at the person’s places for what they can do. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function OpenShifts({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.open.title', 'Open shifts')} screen="me-open" />;
}
