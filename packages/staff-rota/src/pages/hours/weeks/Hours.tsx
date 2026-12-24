/** The hours of a week: worked beside planned, approving one person or all without a question. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function Hours({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('hours.week.title', 'Hours')} screen="hours" />;
}
