/** Everything that waits for an answer: a forgotten clock-out, no break, a correction asked, a time that does not fit, a tap not worked out, a short rest. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function ClearUp({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('hours.clearUp.title', 'To clear up')} screen="clear-up" />;
}
