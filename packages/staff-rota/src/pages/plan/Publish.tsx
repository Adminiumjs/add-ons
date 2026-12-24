/** Publishing: what changed, who is told, and the warnings somebody passes with "I know". */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function Publish({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('plan.publish.title', 'Publish')} screen="publish" />;
}
