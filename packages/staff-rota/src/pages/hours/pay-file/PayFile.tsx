/** The pay file: from day to day, one line for each stay; days not approved are left out and named. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function PayFile({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('hours.payFile.title', 'Pay file')} screen="pay-file" />;
}
