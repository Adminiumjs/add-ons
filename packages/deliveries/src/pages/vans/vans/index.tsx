/** The vans, what is due on them and what is wrong with them. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { VANS, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, VANS);

export default function VansPage(): ReactNode {
  return <NotYet t={t} title={t('vans.title', 'Vans')} />;
}
