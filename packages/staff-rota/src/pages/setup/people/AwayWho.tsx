/** Absences of somebody nobody here is linked to yet: say who it is once, and the rows are theirs. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function AwayWho({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('setup.awayWho.title', 'Away, but who?')} screen="away-who" />;
}
