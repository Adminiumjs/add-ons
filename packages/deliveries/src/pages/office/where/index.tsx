/** Where a delivery is, for whoever is asked. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { WHERE, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, WHERE);

export default function WherePage(): ReactNode {
  return <NotYet t={t} title={t('where.title', 'Where is it')} />;
}
