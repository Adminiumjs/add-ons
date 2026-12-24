/** A swap: my shift, whose, which of theirs, ask; and the answer to one. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Swap({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.swap.title', 'Swap')} screen="me-swap" />;
}
