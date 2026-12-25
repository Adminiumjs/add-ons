/**
 * THE LINE BETWEEN THE PHONE AND ADMINIUM. A press is written on the phone
 * before it is sent, with a key made at the press: sent again after an answer
 * that never came it is still one press.
 *
 * TWO WAITING LISTS. What was done goes in the order it was done. Pictures
 * have a list of their own and go while nothing else waits, so a photo that
 * takes a minute never holds up the next door. Both belong to the tab and not
 * to a screen.
 */
import dataKit from '@adminium/add-on-contracts/runtime/data';
import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';

import { asDataError, useWrite, type DataValue } from '../shared/host.ts';
import { besideStore, openDrafts, type Drafts } from './draft.ts';
import { phoneStore, type NewLine, type Queue, type QueueLine, type QueueSession } from './kept/offline.ts';
import { type Lists, openLists, waits, written } from './lists.ts';
import { sessionFor, type Plain } from './session.ts';

/** The host's session with the name of the store; not in the contract's types this package is built with. */
interface QueueSessionResult extends QueueSession {
  storeName: string;
}
const queueSession = (dataKit as unknown as { useQueueSession?: () => QueueSessionResult }).useQueueSession;
/** An Adminium older than the waiting list has none, and this page is nothing without it. */
export const canKeep = queueSession !== undefined;

interface Kept extends Lists {
  drafts: Drafts;
  plain: { current: Plain };
}
const open = new Map<string, Kept>();

function listsFor(host: QueueSessionResult, plain: Plain): Kept {
  const had = open.get(host.storeName);
  if (had !== undefined) {
    had.plain.current = plain;
    return had;
  }
  const latest = { current: plain };
  const session = sessionFor(host, () => latest.current, asDataError);
  const stores = { acts: phoneStore(host.storeName), pictures: phoneStore(besideStore(host.storeName, 'pictures')) };
  const lists = openLists(session, stores);
  const kept: Kept = { ...lists, drafts: openDrafts(besideStore(host.storeName, 'drafts')), plain: latest };
  open.set(host.storeName, kept);
  const ends = [lists.stop, lists.acts.watch(), lists.pictures.watch()];
  // Signed out in another tab: what was kept is gone, and the next person or the next sign-in begins anew.
  stores.acts.onGone?.(() => {
    for (const end of ends) end();
    open.delete(host.storeName);
  });
  return kept;
}
/** For tests: forgets every open waiting list. */
export const forgetLists = (): void => {
  for (const one of open.values()) one.stop();
  open.clear();
};

/** Whose phone this is. The host names the store after the person, so it is known without asking, also without a signal. */
export const personOf = (session: Pick<QueueSessionResult, 'storeName' | 'connectionId'>): string => session.storeName.slice(session.storeName.indexOf(`:${session.connectionId}:`) + session.connectionId.length + 2);

export interface Phone {
  person: string;
  drafts: Drafts;
  acts: Queue;
  pictures: Queue;
  lines: readonly QueueLine[];
  photos: readonly QueueLine[];
  /** Nothing gets through right now. */
  offline: boolean;
  /** How many things of the driver's wait on this phone. */
  waiting: number;
  /** Writes it on the phone and sends it. Answers once it is on the phone, not once it is sent. */
  say: (line: NewLine) => Promise<QueueLine>;
  sayWithPicture: (line: NewLine) => Promise<QueueLine>;
  hold: (table: 'proofs' | 'vehicle_faults', column: 'file' | 'photo', blob: Blob) => Promise<string>;
  tryNow: () => void;
}

export function usePhone(): Phone {
  const session = queueSession!();
  const faults = useWrite('vehicle_faults');
  const latest = useRef(faults);
  latest.current = faults;
  const plain = useCallback<Plain>(async (_table, values) => (await latest.current.create(values as Record<string, DataValue>)).row as Record<string, unknown>, []);
  const { acts, pictures, drafts } = listsFor(session, plain);
  const lines = useSyncExternalStore(acts.subscribe, acts.lines);
  const photos = useSyncExternalStore(pictures.subscribe, pictures.lines);
  const offline = useSyncExternalStore(acts.subscribe, acts.offline);
  return useMemo<Phone>(
    () => ({
      person: personOf(session),
      drafts,
      acts,
      pictures,
      lines,
      photos,
      offline,
      waiting: lines.filter((line) => !line.quiet && waits(line)).length + photos.filter(waits).length,
      say: (line) => written(acts, line),
      sayWithPicture: (line) => written(pictures, line),
      hold: (table, column, blob) => (table === 'proofs' ? pictures : acts).hold(blob, { table, column, name: blob.type === 'image/png' ? `${table}.png` : `${table}.jpg` }),
      tryNow: () => {
        void acts.send().then(() => pictures.send());
      },
    }),
    [session, drafts, acts, pictures, lines, photos, offline],
  );
}
