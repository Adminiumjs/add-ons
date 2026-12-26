/** What a screen shows until it is built. The lane that builds the screen takes this out of its file; the last one deletes it. */
import type { ReactNode } from 'react';

import { type AddOnTranslate, EmptyState } from './host.ts';
import { PageFrame } from './PageFrame.tsx';

export function NotYet({ t, title }: { t: AddOnTranslate; title: string }): ReactNode {
  return (
    <PageFrame t={t} title={title} testId="not-yet">
      <EmptyState title={t('shared.notYet', 'This page is not here yet')} />
    </PageFrame>
  );
}
