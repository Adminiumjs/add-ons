/** What is kept about the person, their PIN, signing out. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { NotYet } from '../shared/NotYet.tsx';

export function AboutMe({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('me.about.title', 'Me')} screen="me-about" />;
}
