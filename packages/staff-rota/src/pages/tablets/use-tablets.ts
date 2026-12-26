/** The tablets and PINs of the places somebody looks after, asked again while the page is open: a tablet that was just connected, or goes quiet, shows without a press. */
import { useCallback, useEffect, useRef, useState } from 'react';

import { useAccess, type DataError } from '../shared/host.ts';
import { isNoDoor, pinsAt, tabletsHere, waitingAt, type PinOf, type Tablets } from '../shared/pin-door.ts';
import { said } from '../hours/use-ports.ts';
import { loadSetUp, type SetUp } from '../week/data.ts';
import { refusalOf } from '../week/ports.ts';
import { usePorts } from '../week/use-ports.ts';
import { useSigned } from '../week/use-week.ts';

export interface TabletsRead {
  setUp: SetUp | null;
  userId: string;
  /** This Adminium has no shared tablet at all. */
  noDoor: boolean;
  tablets: Tablets | null;
  pins: readonly PinOf[];
  /** Presses that wait for a yes, by tablet. */
  waiting: ReadonlyMap<string, number>;
  error: DataError | null;
  reload: () => Promise<void>;
}

/** `often`: while six digits stand on the screen, somebody waits for the tablet to answer. */
export function useTablets(placeId: string | null, often: boolean): TabletsRead {
  const ports = usePorts();
  const access = useAccess();
  const { signed, error: signedError } = useSigned();
  const planner = access.canCreate('places');
  const [setUp, setSetUp] = useState<SetUp | null>(null);
  const [door, setDoor] = useState<{ place: string; tablets: Tablets; pins: readonly PinOf[]; waiting: ReadonlyMap<string, number> } | null>(null);
  const [noDoor, setNoDoor] = useState(false);
  const [error, setError] = useState<DataError | null>(null);
  const turn = useRef(0);
  const userId = signed?.userId ?? null;

  useEffect(() => {
    if (userId === null || !access.ready) return;
    let here = true;
    loadSetUp(ports, { userId, planner }).then((read) => here && setSetUp(read), (caught: unknown) => here && setError(refusalOf(caught)));
    return () => {
      here = false;
    };
  }, [ports, userId, planner, access.ready]);

  const place = setUp === null ? null : (setUp.places.find((one) => one.id === placeId) ?? setUp.places[0] ?? null);
  const at = place?.id ?? null;
  const reload = useCallback(async (): Promise<void> => {
    if (at === null) return;
    const mine = (turn.current += 1);
    try {
      const [tablets, pins, waiting] = await said(() => Promise.all([tabletsHere(), pinsAt(at), waitingAt(at)]));
      if (mine !== turn.current) return;
      setDoor({ place: at, tablets, pins, waiting: waiting.of });
      setNoDoor(false);
      setError(null);
    } catch (caught) {
      if (mine !== turn.current) return;
      const failed = refusalOf(caught);
      if (isNoDoor(failed)) setNoDoor(true);
      else setError(failed);
    }
  }, [at]);
  useEffect(() => void reload(), [reload]);
  useEffect(() => {
    if (noDoor) return;
    const timer = setInterval(() => document.visibilityState === 'hidden' || void reload(), often ? 4_000 : 30_000);
    return () => clearInterval(timer);
  }, [reload, often, noDoor]);

  const shown = door !== null && door.place === at ? door : null;
  return { setUp, userId: userId ?? '', noDoor, tablets: shown?.tablets ?? null, pins: shown?.pins ?? [], waiting: shown?.waiting ?? new Map(), error: signedError ?? (shown === null ? error : null), reload };
}
