/** After a forgotten clock-out: the shift’s end as a suggestion, never filled in. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function WhenDidYouLeave({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.left.title', 'When did you leave?')} screen="me-left" />;
}
