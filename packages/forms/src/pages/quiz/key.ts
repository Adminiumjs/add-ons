/**
 * A QUIZ'S ANSWER KEY, AS THE BUILDER EDITS IT (CR-FORMS-1).
 *
 * The key is Adminium's, kept in its own store and never in the form's row
 * (`quiz/keyStore.ts` reads and writes it through the key route). Here it is
 * held loosely while a person types — a question just added has no right
 * answer yet — and made into the strict key (`quizKeySchema`) only when every
 * question the quiz asks has what it needs. Whether it fits is judged by
 * `quizKeyIssues`, the very function the server runs on a write, so the page
 * never sends a key the server would refuse for its shape.
 *
 * Pure: no I/O.
 */
import { QUIZ_KEY_VERSION, QUIZ_POINTS_MAX, QUIZ_QUESTION_KINDS, quizKeyIssues, type FormDefinition, type QuizKey, type QuizKeyEntry, type QuizKeyIssue, type QuizQuestionKind } from '@adminium/add-on-contracts/forms';

import type { Definition, Question } from '../builder/draft.ts';

/** One question's key while it is edited: whatever has been given so far. */
export interface EntryDraft {
  points: number;
  /** `one`: the right choice. */
  right?: string;
  /** `several`: the right choices. */
  rights?: string[];
  partial?: boolean;
  /** `short`: the words taken as right. */
  accepted?: string[];
  caseSensitive?: boolean;
  /** `number`: the value, and how far from it still counts. */
  value?: number | null;
  tolerance?: number;
}

export interface PoolDraft {
  questions: string[];
  ask: number;
}

export interface KeyDraft {
  questions: Record<string, EntryDraft>;
  /** The pass mark in percent; null: none. */
  pass: number | null;
  pools: PoolDraft[];
}

export const EMPTY_KEY: KeyDraft = { questions: {}, pass: null, pools: [] };

const isQuizKind = (kind: string): kind is QuizQuestionKind => (QUIZ_QUESTION_KINDS as readonly string[]).includes(kind);
/** The questions a key covers: the quiz's own kinds, in the form's order. */
export const keyedQuestions = (d: Definition): Question[] => d.questions.filter((question) => isQuizKind(question.kind));

/** A kept key as the builder edits it. */
export function keyDraftOf(key: QuizKey | null): KeyDraft {
  if (key === null) return EMPTY_KEY;
  const questions: Record<string, EntryDraft> = {};
  for (const [id, entry] of Object.entries(key.questions)) {
    switch (entry.kind) {
      case 'one':
        questions[id] = { points: entry.points, right: entry.right };
        break;
      case 'several':
        questions[id] = { points: entry.points, rights: [...entry.right], partial: entry.partial };
        break;
      case 'short':
        questions[id] = { points: entry.points, accepted: [...entry.accepted], caseSensitive: entry.caseSensitive };
        break;
      case 'number':
        questions[id] = { points: entry.points, value: entry.value, tolerance: entry.tolerance };
        break;
      case 'long':
        questions[id] = { points: entry.points };
        break;
    }
  }
  return { questions, pass: key.pass ?? null, pools: (key.pools ?? []).map((pool) => ({ questions: [...pool.questions], ask: pool.ask })) };
}

/** A question's points as kept: one point until someone says otherwise. */
export const pointsOf = (kd: KeyDraft, id: string): number => kd.questions[id]?.points ?? 1;

/** One question's strict entry, or null while it still lacks its right answer. */
function entryOf(question: Question, draft: EntryDraft | undefined): QuizKeyEntry | null {
  const points = draft?.points ?? 1;
  switch (question.kind) {
    case 'one':
      return draft?.right === undefined || !question.choices.some((choice) => choice.id === draft.right) ? null : { kind: 'one', points, right: draft.right };
    case 'several': {
      const offered = new Set(question.choices.map((choice) => choice.id));
      const right = (draft?.rights ?? []).filter((id) => offered.has(id));
      return right.length === 0 ? null : { kind: 'several', points, right, partial: draft?.partial === true };
    }
    case 'short': {
      const accepted = [...new Set((draft?.accepted ?? []).map((words) => words.trim()).filter((words) => words !== ''))];
      return accepted.length === 0 ? null : { kind: 'short', points, accepted, caseSensitive: draft?.caseSensitive === true };
    }
    case 'number':
      return draft?.value === undefined || draft.value === null || !Number.isFinite(draft.value) ? null : { kind: 'number', points, value: draft.value, tolerance: Math.max(0, draft.tolerance ?? 0) };
    case 'long':
      return { kind: 'long', points };
    default:
      return null;
  }
}

/** What keeps a key from being written, beside the server's own codes: a question with no right answer yet. */
export interface KeyFit {
  /** The strict key, when it fits the draft; null when it does not. */
  key: QuizKey | null;
  /** The questions (by id) that have no right answer yet. */
  missing: string[];
  /** What the server's own check says of the key built from what is there. */
  issues: QuizKeyIssue[];
}

/**
 * The key for this draft, built from what was given: an entry for each
 * question the quiz asks (none for a question no longer there), the pass
 * mark, and the pools of the questions still asked — a pool left with fewer
 * than two of them asks them always.
 */
export function fitKey(d: Definition, kd: KeyDraft): KeyFit {
  const asked = keyedQuestions(d);
  const ids = new Set(asked.map((question) => question.id));
  const questions: Record<string, QuizKeyEntry> = {};
  const missing: string[] = [];
  for (const question of asked) {
    const entry = entryOf(question, kd.questions[question.id]);
    if (entry === null) missing.push(question.id);
    else questions[question.id] = entry;
  }
  const pools = kd.pools
    .map((pool) => {
      const kept = [...new Set(pool.questions.filter((id) => ids.has(id)))];
      return { questions: kept, ask: Math.min(Math.max(1, Math.round(pool.ask)), kept.length) };
    })
    .filter((pool) => pool.questions.length >= 2);
  const key: QuizKey = { v: QUIZ_KEY_VERSION, questions, ...(kd.pass === null ? {} : { pass: kd.pass }), ...(pools.length === 0 ? {} : { pools }) };
  if (missing.length > 0) return { key: null, missing, issues: [] };
  const issues = quizKeyIssues(d as unknown as FormDefinition, key);
  return { key: issues.length === 0 ? key : null, missing, issues };
}

/** The key's text as it is compared: the same key, the same text. */
export const keyText = (key: QuizKey | null): string => (key === null ? '' : JSON.stringify(key));

/* ── changes ───────────────────────────────────────────────────────────── */

const clampPoints = (points: number): number => Math.min(QUIZ_POINTS_MAX, Math.max(0, Math.round(points * 100) / 100));

export function setEntry(kd: KeyDraft, id: string, change: Partial<EntryDraft>): KeyDraft {
  const was = kd.questions[id] ?? { points: 1 };
  const next = { ...was, ...change };
  if (change.points !== undefined) next.points = clampPoints(change.points);
  return { ...kd, questions: { ...kd.questions, [id]: next } };
}

/** The pass mark: a percent from 0 to 100, or none. */
export const setPass = (kd: KeyDraft, pass: number | null): KeyDraft => ({ ...kd, pass: pass === null || !Number.isFinite(pass) ? null : Math.min(100, Math.max(0, pass)) });

/** The pool a question is in: its place in the list, or null for none. */
export const poolOf = (kd: KeyDraft, id: string): number | null => {
  const at = kd.pools.findIndex((pool) => pool.questions.includes(id));
  return at === -1 ? null : at;
};

/**
 * Put a question in a pool (by its place; `pools.length` makes a new one) or
 * in none. A pool that is left empty goes; a pool never asks more than it holds.
 */
export function setPool(kd: KeyDraft, id: string, pool: number | null): KeyDraft {
  const without = kd.pools.map((one) => ({ ...one, questions: one.questions.filter((question) => question !== id) }));
  if (pool !== null) {
    if (pool >= without.length) without.push({ questions: [id], ask: 1 });
    else without[pool] = { ...without[pool]!, questions: [...without[pool]!.questions, id] };
  }
  const pools = without.filter((one) => one.questions.length > 0).map((one) => ({ ...one, ask: Math.min(Math.max(1, one.ask), one.questions.length) }));
  return { ...kd, pools };
}

export function setAsk(kd: KeyDraft, pool: number, ask: number): KeyDraft {
  return { ...kd, pools: kd.pools.map((one, at) => (at === pool ? { ...one, ask: Math.min(Math.max(1, Math.round(ask)), one.questions.length) } : one)) };
}

/** What a go is worth when every question is asked, and when a go asks only what the pools draw. */
export function totals(d: Definition, kd: KeyDraft): { all: number; drawn: number; asked: number; questions: number } {
  const asked = keyedQuestions(d);
  const all = asked.reduce((sum, question) => sum + pointsOf(kd, question.id), 0);
  const pooled = new Set(kd.pools.flatMap((pool) => pool.questions));
  const always = asked.filter((question) => !pooled.has(question.id));
  const drawnCount = always.length + kd.pools.reduce((sum, pool) => sum + Math.min(pool.ask, pool.questions.length), 0);
  return { all: Math.round(all * 100) / 100, drawn: drawnCount, asked: asked.length, questions: asked.length };
}

/** Copied to a new quiz: the same key, its own questions' ids being the same. */
export const copyKey = (kd: KeyDraft): KeyDraft => ({ questions: Object.fromEntries(Object.entries(kd.questions).map(([id, entry]) => [id, { ...entry, ...(entry.rights === undefined ? {} : { rights: [...entry.rights] }), ...(entry.accepted === undefined ? {} : { accepted: [...entry.accepted] }) }])), pass: kd.pass, pools: kd.pools.map((pool) => ({ questions: [...pool.questions], ask: pool.ask })) });
