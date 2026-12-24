/** A screen nobody has written yet: its title and one sentence. Goes when the last screen is there. */
import type { ReactNode } from 'react';

import { EmptyState, type AddOnTranslate } from './host.ts';
import { PageFrame } from './PageFrame.tsx';

export function NotYet({ t, title, screen }: { t: AddOnTranslate; title: string; screen: string }): ReactNode {
  return (
    <PageFrame t={t} title={title} testId={`staff-rota-${screen}`}>
      <EmptyState title={t('shared.notYet.title', 'This screen is not finished')} body={t('shared.notYet.body', 'It comes with a later version.')} />
    </PageFrame>
  );
}
