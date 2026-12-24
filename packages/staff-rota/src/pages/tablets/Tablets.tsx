/** The tablets at each place, connecting one, and start codes for people. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Tablets({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('tablets.title', 'Tablets and start codes')} screen="tablets" />;
}
