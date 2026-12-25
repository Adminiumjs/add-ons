/** What a planner sets up, read whole, and one save after another. */
import { useCallback, useEffect, useRef, useState } from 'react';

import { dayAt } from '../../shared/time.ts';
import { useAccess, type AddOnTranslate, type DataError } from '../shared/host.ts';
import { refusal } from '../shared/refusal.ts';
import { Meanwhile } from '../week/acts.ts';
import { refusalOf } from '../week/ports.ts';
import { loadCrew, type Crew } from './crew.ts';
import type { SetupPorts } from './ports.ts';
import { useSetupPorts } from './use-ports.ts';

export type Saving = 'idle' | 'saving' | 'saved' | 'error';
/** Saves something and reads again. What went wrong comes back as a sentence, null where nothing did. */
export type Run = (act: () => Promise<unknown>) => Promise<string | null>;
export interface CrewRead {
  ports: SetupPorts;
  crew: Crew | null;
  me: { id: string; name: string };
  allowed: boolean;
  loading: boolean;
  error: DataError | null;
  retry: () => void;
  today: string;
  saving: Saving;
  busy: boolean;
  run: Run;
}

export const hereZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function useCrew(t: AddOnTranslate): CrewRead {
  const ports = useSetupPorts();
  const access = useAccess();
  const allowed = access.canCreate('places');
  const [crew, setCrew] = useState<Crew | null>(null);
  const [me, setMe] = useState({ id: '', name: '' });
  const [error, setError] = useState<DataError | null>(null);
  const [saving, setSaving] = useState<Saving>('idle');
  const line = useRef<Promise<unknown>>(Promise.resolve());
  const words = useRef(t);
  words.current = t;
  const load = useCallback(async (): Promise<void> => {
    const [read, who] = await Promise.all([loadCrew(ports), ports.me()]);
    setCrew(read);
    setMe(who);
    setError(null);
  }, [ports]);
  const retry = useCallback(() => void load().catch((caught: unknown) => setError(refusalOf(caught))), [load]);
  const open = access.ready && allowed;
  useEffect(() => {
    if (open) retry();
  }, [open, retry]);
  // Somebody coming back after a while finds what others changed.
  useEffect(() => {
    let left = Date.now();
    const back = (): void => {
      if (document.visibilityState === 'hidden') left = Date.now();
      else if (open && Date.now() - left > 60_000) retry();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [open, retry]);

  const run = useCallback<Run>(
    (act) => {
      const mine = line.current.then(async (): Promise<string | null> => {
        setSaving('saving');
        let said: string | null = null;
        try {
          await act();
        } catch (caught) {
          said = caught instanceof Meanwhile ? words.current('setup.meanwhile', 'Somebody else changed a shift of this person a moment ago. Look again, then do it once more.') : wording(words.current, refusalOf(caught));
        }
        await load().catch(() => undefined);
        setSaving(said === null ? 'saved' : 'error');
        return said;
      });
      line.current = mine;
      return mine;
    },
    [load],
  );
  return { ports, crew, me, allowed, loading: !access.ready || (allowed && crew === null), error: crew === null ? error : null, retry, today: dayAt(crew?.places[0]?.zone ?? hereZone(), Date.now()) ?? '', saving, busy: saving === 'saving', run };
}

/** What a refusal means where people are set up. */
function wording(t: AddOnTranslate, error: DataError): string {
  if (error.code === 'UNIQUE_VIOLATION') return t('setup.taken', 'Somebody has this already. Nothing was saved.');
  return refusal(t, error).message;
}
