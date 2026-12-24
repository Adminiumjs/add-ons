/** Every number a warning is measured by, the preset it came from, and who looked at it. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function Settings({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('setup.settings.title', 'Rota settings')} screen="settings" />;
}
