/** What waited for an account, an answer or a yes is looked at again as soon as somebody has seen to it. Until that is through, its number is an old one. */
import { useEffect, useRef, type ReactNode } from 'react';

import { useAsk, useAskAll, useWatch } from '../ask.ts';
import type { Company } from '../doors.ts';
import { Alert } from '../kit.ts';
import { useTalk } from './talk.tsx';

/** How many are looked at again. While there are any the page asks for that number alone, and once for everything when they are through. */
export function useLookingAgain({ lookingAgain }: Pick<Company, 'lookingAgain'>): number {
  const askAll = useAskAll();
  const { again } = useAsk('state', (doors) => doors.state());
  const before = useRef(0);
  useWatch(lookingAgain > 0, again, 5);
  useEffect(() => {
    if (before.current > 0 && lookingAgain === 0) void askAll();
    before.current = lookingAgain;
  }, [lookingAgain, askAll]);
  return lookingAgain;
}

export function LookingAgain({ company }: { company: Company }): ReactNode {
  const { t } = useTalk();
  const n = useLookingAgain(company);
  // The place is there before the words are, so that they are read out; empty, it takes no room.
  return <div role="status" {...(n === 0 ? { className: 'bc-hidden' } : {})}>{n === 0 ? null : <Alert tone="info" title={t('againTitle', { n })} body={t('againText')} />}</div>;
}
