/** The week: people down, days across, or by job; what is missing; what a rule would say. Copying a week, templates, giving a shift to somebody. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Week({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('plan.week.title', 'Week')} screen="week" />;
}
