/** What came back with the van and what a phone sent too late. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { NOT_FINISHED, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, NOT_FINISHED);

export default function NotFinishedPage(): ReactNode {
  return <NotYet t={t} title={t('notFinished.title', 'Not finished')} />;
}
