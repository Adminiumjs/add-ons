/** One save at a time, and what is said when it is refused. */
import { useCallback, useRef, useState } from 'react';

import type { AddOnTranslate } from '../shared/host.ts';
import { refusal } from '../shared/refusal.ts';
import { Meanwhile } from './acts.ts';
import type { SetUp } from './data.ts';
import { refusalOf } from './ports.ts';
import type { WeekRead } from './use-week.ts';

export interface Trouble {
  title: string;
  body: string;
}

export function troubleOf(t: AddOnTranslate, setUp: SetUp | null, caught: unknown): Trouble {
  if (!(caught instanceof Meanwhile)) return { title: t('week.refused.title', 'Not saved.'), body: refusal(t, refusalOf(caught)).message };
  const by = setUp?.members.find((one) => caught.by !== null && one.userId === caught.by)?.name;
  switch (caught.what) {
    case 'published':
      return { title: t('week.refused.title', 'Not saved.'), body: by === undefined ? t('week.refused.published', 'Somebody else published this week in the meantime. It now shows how it stands.') : t('week.refused.publishedBy', '{name} published this week in the meantime. It now shows how it stands.', { name: by }) };
    case 'gone':
      return { title: t('week.refused.title', 'Not saved.'), body: t('week.refused.gone', 'Somebody else took this away a moment ago.') };
    case 'week':
      return { title: t('week.refused.title', 'Not saved.'), body: t('week.refused.week', 'Somebody else changed this week a moment ago. It now shows how it stands. Look again.') };
    case 'shift':
      return { title: t('week.refused.title', 'Not saved.'), body: t('week.refused.shift', 'Somebody else changed this shift a moment ago. The week now shows how it stands. Do it again if you still want to.') };
  }
}

export function useBusy(t: AddOnTranslate, { setUp, reload, hold }: Pick<WeekRead, 'setUp' | 'reload' | 'hold'>): { busy: boolean; trouble: Trouble | null; clear: () => void; run: (act: () => Promise<void>) => Promise<boolean> } {
  const [busy, setBusy] = useState(false);
  const [trouble, setTrouble] = useState<Trouble | null>(null);
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef({ t, setUp, reload });
  latest.current = { t, setUp, reload };
  const run = useCallback((act: () => Promise<void>): Promise<boolean> => {
    // Two quick taps are two saves, one after the other: the second one sees what the first one did.
    const mine = line.current.then(async () => {
      hold(true);
      setBusy(true);
      setTrouble(null);
      try {
        await act();
        await latest.current.reload();
        return true;
      } catch (caught) {
        setTrouble(troubleOf(latest.current.t, latest.current.setUp, caught));
        await latest.current.reload();
        return false;
      } finally {
        hold(false);
        setBusy(false);
      }
    });
    line.current = mine;
    return mine;
  }, [hold]);
  return { busy, trouble, clear: useCallback(() => setTrouble(null), []), run };
}
