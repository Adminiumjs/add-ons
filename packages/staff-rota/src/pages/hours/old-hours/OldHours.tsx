/** Hours older than the years they are kept, removed on a press, year by year. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function OldHours({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('hours.old.title', 'Old hours')} screen="old-hours" />;
}
