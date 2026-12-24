/** Weekdays and single days the person cannot work, or can. No reason is asked. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Cannot({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.cannot.title', "When I can't")} screen="me-cannot" />;
}
