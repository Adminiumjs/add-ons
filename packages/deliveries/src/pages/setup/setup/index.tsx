/** The business, its vans and drivers, what is asked for at the door, and the messages. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { SETUP, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, SETUP);

export default function SetupPage(): ReactNode {
  return <NotYet t={t} title={t('setup.title', 'Deliveries setup')} />;
}
