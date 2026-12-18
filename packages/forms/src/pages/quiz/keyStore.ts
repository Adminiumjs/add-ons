/**
 * A QUIZ'S KEY, READ AND WRITTEN THROUGH ADMINIUM'S KEY ROUTE (CR-FORMS-1).
 *
 *   GET /api/v1/quiz-keys/:connectionId/forms/:form   { key, sample, attempts, issues }
 *   PUT /api/v1/quiz-keys/:connectionId/forms/:form   { key } → the same
 *
 * The key is never in the form's row: Adminium keeps it apart, so no door,
 * export or role of this add-on carries it. The connection is the one the
 * add-on's tables live in (`/api/v1/add-ons/forms/kit`).
 *
 * One key per quiz, held here by the form's key for as long as the quiz is
 * open, as `builder/store.ts` holds the draft. A change is written once it has
 * been still for {@link KEY_DELAY_MS}, and only when it fits the draft
 * (`key.ts fitKey`, the server's own check): the draft is written first,
 * because the server checks the key against the draft it has.
 *
 * Once a go was drawn from the quiz (`attempts > 0`) the key, the published
 * copy and the kind are held by Adminium (`409 QUIZ_HAS_ATTEMPTS`): the quiz
 * is then read-only here.
 */
import { quizKeySchema, type QuizKey } from '@adminium/add-on-contracts/forms';
import { useEffect, useSyncExternalStore } from 'react';

import type { Definition } from '../builder/draft.ts';
import { ADD_ON } from '../shared/paths.ts';
import { api, asDataError } from '../shared/host.ts';
import { EMPTY_KEY, fitKey, keyDraftOf, keyText, type KeyDraft, type KeyFit } from './key.ts';

export const KEY_DELAY_MS = 600;

export type KeyRead = 'loading' | 'ready' | 'failed';
/** `incomplete`: the key does not fit the questions yet, so it waits; `error`: the server refused it. */
export type KeySave = 'saved' | 'dirty' | 'saving' | 'incomplete' | 'error';

interface Reply {
  data: { key: unknown; sample: boolean; attempts: number; issues: { code: string; path: (string | number)[] }[] };
}

type Get = <T>(path: string) => Promise<T>;
type Put = <T>(path: string, body: unknown) => Promise<T>;

interface Entry {
  read: KeyRead;
  kd: KeyDraft;
  /** The key as Adminium keeps it, as text: what is written is compared with it. */
  kept: string;
  sample: boolean;
  attempts: number;
  save: KeySave;
  timer: ReturnType<typeof setTimeout> | null;
  writing: Promise<void> | null;
  /** The newest fit of the newest draft, kept on every draw. */
  fit: KeyFit;
  connection: string | null;
  /** Writes the draft first: the server checks a key against the draft it holds. */
  draftFirst: () => Promise<void>;
  users: number;
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();
let version = 0;
const changed = (): void => {
  version += 1;
  for (const listener of listeners) listener();
};

/** For the screens' own tests: forget every key. */
export function resetKeys(): void {
  for (const entry of entries.values()) if (entry.timer !== null) clearTimeout(entry.timer);
  entries.clear();
  changed();
}

const KIT = `/api/v1/add-ons/${ADD_ON}/kit`;
const routeOf = (connection: string, form: string): string => `/api/v1/quiz-keys/${encodeURIComponent(connection)}/${ADD_ON}/${encodeURIComponent(form)}`;

/** The connection this add-on's tables live in. */
export async function connectionOf(get: Get = api.get): Promise<string> {
  return (await get<{ connectionId: string }>(KIT)).connectionId;
}

function taken(entry: Entry, reply: Reply['data']): void {
  const parsed = reply.key === null ? null : quizKeySchema.safeParse(reply.key);
  const key: QuizKey | null = parsed === null || !parsed.success ? null : parsed.data;
  entry.kd = keyDraftOf(key);
  entry.kept = keyText(key);
  entry.sample = reply.sample;
  entry.attempts = reply.attempts;
  entry.read = 'ready';
}

async function load(entry: Entry, form: string, get: Get): Promise<void> {
  try {
    entry.connection ??= await connectionOf(get);
    taken(entry, (await get<Reply>(routeOf(entry.connection, form))).data);
  } catch {
    entry.read = 'failed';
  }
  changed();
}

async function write(entry: Entry, form: string, put: Put): Promise<void> {
  if (entry.timer !== null) {
    clearTimeout(entry.timer);
    entry.timer = null;
  }
  if (entry.writing !== null) {
    await entry.writing;
    return entry.save === 'dirty' ? write(entry, form, put) : undefined;
  }
  if (entry.connection === null || entry.attempts > 0) return;
  entry.save = 'saving';
  changed();
  entry.writing = (async () => {
    try {
      await entry.draftFirst();
      // The newest fit, taken after the draft is written: what the server now judges the key by.
      const key = entry.fit.key;
      if (key === null) {
        entry.save = 'incomplete';
        return;
      }
      const text = keyText(key);
      if (text === entry.kept) {
        entry.save = 'saved';
        return;
      }
      taken(entry, (await put<Reply>(routeOf(entry.connection!, form), { key })).data);
      entry.save = keyText(entry.fit.key) === entry.kept ? 'saved' : 'dirty';
    } catch (caught) {
      const refused = asDataError(caught);
      // Students started meanwhile: Adminium holds the key now, and so does this screen.
      if (refused.code === 'QUIZ_HAS_ATTEMPTS') {
        entry.attempts = Math.max(1, entry.attempts);
        entry.save = 'saved';
      } else entry.save = 'error';
    } finally {
      entry.writing = null;
      changed();
    }
  })();
  await entry.writing;
  if ((entry.save as KeySave) === 'dirty') schedule(entry, form, put);
}

function schedule(entry: Entry, form: string, put: Put): void {
  if (entry.timer !== null) clearTimeout(entry.timer);
  entry.timer = setTimeout(() => void write(entry, form, put), KEY_DELAY_MS);
}

export interface QuizKeyState {
  read: KeyRead;
  kd: KeyDraft;
  fit: KeyFit;
  save: KeySave;
  sample: boolean;
  /** How many goes were drawn: with one or more, the questions, key and publish are held. */
  attempts: number;
  locked: boolean;
  change: (next: (kd: KeyDraft) => KeyDraft) => void;
  /** Write a key that waits, now; resolves once written (or refused). */
  flush: () => Promise<void>;
  /** Where the key stands now, read after a flush (this object is the screen's last draw). */
  saveNow: () => KeySave;
  /** A go was drawn meanwhile (a write answered `QUIZ_HAS_ATTEMPTS`): the screen holds the quiz. */
  held: () => void;
  /** Read the key again from Adminium. */
  reload: () => void;
}

/**
 * The key of one quiz. `definition` is the draft on screen; `draftFirst`
 * writes the draft before a key is written. With `enabled` false (a form, a
 * survey) nothing is asked.
 */
export function useQuizKey(form: string, definition: Definition, options: { enabled: boolean; mayEdit: boolean; draftFirst: () => Promise<void>; get?: Get; put?: Put }): QuizKeyState {
  useSyncExternalStore(
    (listener) => (listeners.add(listener), () => listeners.delete(listener)),
    () => version,
  );
  const get = options.get ?? api.get;
  const put = options.put ?? api.put;
  let entry = entries.get(form);
  if (entry === undefined && options.enabled) {
    entry = { read: 'loading', kd: EMPTY_KEY, kept: '', sample: false, attempts: 0, save: 'saved', timer: null, writing: null, fit: { key: null, missing: [], issues: [] }, connection: null, draftFirst: options.draftFirst, users: 0 };
    entries.set(form, entry);
    void load(entry, form, get);
  }
  const held = entry;
  if (held !== undefined) {
    held.draftFirst = options.draftFirst;
    held.fit = fitKey(definition, held.kd);
  }
  const fitText = held === undefined ? '' : keyText(held.fit.key);
  const mayWrite = held !== undefined && options.mayEdit && held.read === 'ready' && held.attempts === 0;

  // A key that fits and says something new is written once it is still: a change of the key, or of the questions.
  useEffect(() => {
    if (held === undefined || !mayWrite) return;
    if (held.fit.key === null) {
      if (held.save !== 'incomplete' && held.save !== 'saving' && held.timer === null) {
        held.save = 'incomplete';
        changed();
      }
      return;
    }
    if (held.writing !== null) return;
    if (fitText === held.kept) {
      if (held.save === 'incomplete' || (held.save === 'dirty' && held.timer === null)) {
        held.save = 'saved';
        changed();
      }
      return;
    }
    held.save = 'dirty';
    schedule(held, form, put);
  }, [held, form, fitText, mayWrite, put]);

  // The last one to leave the quiz writes what is left.
  useEffect(() => {
    if (held === undefined) return undefined;
    held.users += 1;
    return () => {
      held.users -= 1;
      if (held.users === 0 && held.timer !== null) void write(held, form, put);
    };
  }, [held, form, put]);

  if (held === undefined) {
    return { read: 'ready', kd: EMPTY_KEY, fit: { key: null, missing: [], issues: [] }, save: 'saved', sample: false, attempts: 0, locked: false, change: () => undefined, flush: () => Promise.resolve(), saveNow: () => 'saved', held: () => undefined, reload: () => undefined };
  }
  return {
    read: held.read,
    kd: held.kd,
    fit: held.fit,
    save: held.save,
    sample: held.sample,
    attempts: held.attempts,
    locked: held.attempts > 0,
    change: (next) => {
      if (held.attempts > 0) return;
      held.kd = next(held.kd);
      changed();
    },
    flush: () => (held.timer !== null || held.save === 'dirty' || held.save === 'error' ? write(held, form, put) : (held.writing ?? Promise.resolve())),
    saveNow: () => held.save,
    held: () => {
      held.attempts = Math.max(1, held.attempts);
      changed();
    },
    reload: () => {
      held.read = 'loading';
      changed();
      void load(held, form, get);
    },
  };
}

/** Write a quiz's key to another quiz: the copy made of a held quiz. Resolves once Adminium has it. */
export async function writeKey(form: string, key: QuizKey, get: Get = api.get, put: Put = api.put): Promise<void> {
  const connection = await connectionOf(get);
  await put<Reply>(routeOf(connection, form), { key });
}
