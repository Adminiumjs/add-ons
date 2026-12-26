/**
 * WHAT IS NOT SAID YET, and what only this phone needs to know: a photo taken
 * and not saved, what was ticked while loading, which stops were seen. It
 * lies in a store beside the waiting list, named so that a sign-out throws it
 * away with it. No address is ever written here.
 */
import { phoneStore, type HeldFile, type QueueStore } from './kept/offline.ts';

/** A store of this person's beside their waiting list: a sign-out finds it by how its name begins and ends. */
export const besideStore = (storeName: string, what: string): string => storeName.replace(/^([^:]+:[^:]+)/, `$1~${what}`);

export interface Drafts {
  read: <T>(key: string) => Promise<T | null>;
  write: (key: string, value: unknown) => Promise<void>;
  photo: (key: string) => Promise<Blob | null>;
  keepPhoto: (key: string, blob: Blob) => Promise<void>;
  drop: (key: string) => Promise<void>;
  keys: () => Promise<string[]>;
  clear: () => Promise<void>;
}

const file = (blob: Blob): HeldFile => ({ blob, name: 'draft', type: blob.type, table: '', column: '', at: '' });

export function openDrafts(name: string, store: QueueStore = phoneStore(name)): Drafts {
  // One write after another: two presses in a second must not end the wrong way round.
  let last: Promise<unknown> = Promise.resolve();
  const next = <T,>(work: () => Promise<T>, instead: T): Promise<T> => {
    const done = last.then(work).catch(() => instead);
    last = done;
    return done;
  };
  return {
    read: <T,>(key: string) => next<T | null>(async () => {
      const held = await store.getFile(key);
      return held === null ? null : (JSON.parse(await held.blob.text()) as T);
    }, null),
    write: (key, value) => next(() => store.putFile(key, file(new Blob([JSON.stringify(value)], { type: 'application/json' }))), undefined),
    photo: (key) => next(async () => (await store.getFile(key))?.blob ?? null, null),
    keepPhoto: (key, blob) => next(() => store.putFile(key, file(blob)), undefined),
    drop: (key) => next(() => store.removeFile(key), undefined),
    keys: () => next(() => store.fileIds(), []),
    clear: () => next(() => store.clear(), undefined),
  };
}
