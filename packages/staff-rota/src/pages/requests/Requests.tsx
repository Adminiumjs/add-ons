/** Swaps and open shifts people asked for, with what each would break. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Requests({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('requests.title', 'Requests')} screen="requests" />;
}
