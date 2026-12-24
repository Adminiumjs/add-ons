/** What goes out on a day: stops not on a round yet, and each round with its van. Not built yet: this stub holds its address, its words' section and its place. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { NotYet } from '../../shared/NotYet.tsx';
import { DAY, SHARED } from '../../strings/index.ts';

const t = wordsFor(SHARED, DAY);

export default function DayPage(): ReactNode {
  return <NotYet t={t} title={t('day.title', 'Delivery day')} />;
}
