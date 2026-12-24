/** The people, the places they work at, what they can do, and linking them with who an app keeps. */
import type { ReactNode } from 'react';

import type { AddOnTranslate } from '../../shared/host.ts';
import { NotYet } from '../../shared/NotYet.tsx';

export function People({ t }: { t: AddOnTranslate }): ReactNode {
  return <NotYet t={t} title={t('setup.people.title', 'People')} screen="people" />;
}
