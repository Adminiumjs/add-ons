/** `deliveries-day`: today, or after noon tomorrow; `/2027-03-12` that day. */
import type { ReactNode } from 'react';

import { wordsFor } from '../../shared/messages.ts';
import { DAY, SHARED } from '../../strings/index.ts';
import { Gate } from '../common/Gate.tsx';
import { useWhere } from '../common/where.ts';
import { DayBoard } from './Day.tsx';

const t = wordsFor(SHARED, DAY);

export default function DayPage(): ReactNode {
  const [day] = useWhere();
  return (
    <Gate t={t} title={t('day.title', 'Day board')} testId="deliveries-day" may="change">
      {() => <DayBoard t={t} asked={day} />}
    </Gate>
  );
}
