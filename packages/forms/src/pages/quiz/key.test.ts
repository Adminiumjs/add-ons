import { quizKeySchema } from '@adminium/add-on-contracts/forms';
import { describe, expect, it } from 'vitest';

import type { Definition } from '../builder/draft.ts';
import { EMPTY_KEY, copyKey, fitKey, keyDraftOf, poolOf, setAsk, setEntry, setPass, setPool, totals } from './key.ts';

const words = (text: string) => ({ 'en-US': text });
const quiz = (questions: Definition['questions']): Definition => ({ v: 1, kind: 'quiz', languages: ['en-US'], defaultLanguage: 'en-US', title: words('Unit 4 check'), questions, ending: { kind: 'words', words: words('Handed in.') } }) as Definition;
const D = quiz([
  { id: 'q1', kind: 'one', label: words('Polite request'), choices: [{ id: 'a', label: words('Give me') }, { id: 'b', label: words('Could you') }] },
  { id: 'q2', kind: 'several', label: words('Openings'), choices: [{ id: 'a', label: words('I am writing') }, { id: 'b', label: words('Hey') }, { id: 'c', label: words('I would like') }] },
  { id: 'q3', kind: 'short', label: words('Past of send'), maxLength: 200 },
  { id: 'q4', kind: 'number', label: words('Seats') },
  { id: 'q5', kind: 'long', label: words('Essay'), maxLength: 2000 },
] as Definition['questions']);

const whole = (): typeof EMPTY_KEY => {
  let kd = EMPTY_KEY;
  kd = setEntry(kd, 'q1', { right: 'b', points: 2 });
  kd = setEntry(kd, 'q2', { rights: ['a', 'c'], partial: true, points: 4 });
  kd = setEntry(kd, 'q3', { accepted: [' sent ', '', 'sent'] });
  kd = setEntry(kd, 'q4', { value: 12, tolerance: 1 });
  kd = setEntry(kd, 'q5', { points: 10 });
  return kd;
};

describe('a quiz’s key, as the builder holds it', () => {
  it('waits while a question has no right answer, and names which', () => {
    const fit = fitKey(D, setEntry(EMPTY_KEY, 'q1', { right: 'b' }));
    expect(fit.key).toBeNull();
    expect(fit.missing).toEqual(['q2', 'q3', 'q4']);
  });

  it('makes the strict key once every question has its answer: the one the server takes', () => {
    const fit = fitKey(D, setPass(whole(), 60));
    expect(fit.missing).toEqual([]);
    expect(fit.issues).toEqual([]);
    expect(fit.key).toEqual({
      v: 1,
      pass: 60,
      questions: {
        q1: { kind: 'one', points: 2, right: 'b' },
        q2: { kind: 'several', points: 4, right: ['a', 'c'], partial: true },
        q3: { kind: 'short', points: 1, accepted: ['sent'], caseSensitive: false },
        q4: { kind: 'number', points: 1, value: 12, tolerance: 1 },
        q5: { kind: 'long', points: 10 },
      },
    });
    expect(quizKeySchema.safeParse(fit.key).success).toBe(true);
  });

  it('forgets the answer of a question no longer there, and a choice no longer offered', () => {
    const kd = setEntry(whole(), 'q9', { right: 'x' });
    const fewer = quiz(D.questions.filter((question) => question.id !== 'q5'));
    expect(Object.keys(fitKey(fewer, kd).key!.questions)).toEqual(['q1', 'q2', 'q3', 'q4']);
    const changed = quiz(D.questions.map((question) => (question.id === 'q1' ? { ...question, choices: [{ id: 'z', label: words('Other') }] } : question)) as Definition['questions']);
    expect(fitKey(changed, kd).missing).toEqual(['q1']);
  });

  it('refuses a key worth nothing, as the server would', () => {
    let kd = whole();
    for (const id of ['q1', 'q2', 'q3', 'q4', 'q5']) kd = setEntry(kd, id, { points: 0 });
    const fit = fitKey(D, kd);
    expect(fit.key).toBeNull();
    expect(fit.issues.map((issue) => issue.code)).toEqual(['key-no-points']);
  });

  it('holds points between 0 and 100, to the cent, and a pass mark between 0 and 100', () => {
    expect(setEntry(EMPTY_KEY, 'q1', { points: 250 }).questions['q1']!.points).toBe(100);
    expect(setEntry(EMPTY_KEY, 'q1', { points: 1.234 }).questions['q1']!.points).toBe(1.23);
    expect(setPass(EMPTY_KEY, 140).pass).toBe(100);
    expect(setPass(EMPTY_KEY, null).pass).toBeNull();
  });

  it('puts questions in pools: a pool asks some of its questions, never more than it holds; one left alone is always asked', () => {
    let kd = whole();
    kd = setPool(kd, 'q1', 0);
    expect(poolOf(kd, 'q1')).toBe(0);
    kd = setPool(kd, 'q2', 0);
    kd = setPool(kd, 'q3', 0);
    kd = setAsk(kd, 0, 9);
    expect(kd.pools).toEqual([{ questions: ['q1', 'q2', 'q3'], ask: 3 }]);
    kd = setAsk(kd, 0, 2);
    expect(fitKey(D, kd).key!.pools).toEqual([{ questions: ['q1', 'q2', 'q3'], ask: 2 }]);
    expect(totals(D, kd)).toMatchObject({ drawn: 4, questions: 5, all: 18 });
    // Two moved out: the pool of one is no pool.
    kd = setPool(setPool(kd, 'q2', null), 'q3', null);
    expect(kd.pools).toEqual([{ questions: ['q1'], ask: 1 }]);
    expect(fitKey(D, kd).key!.pools).toBeUndefined();
    // The last one out: the pool goes.
    expect(setPool(kd, 'q1', null).pools).toEqual([]);
  });

  it('reads a kept key back as it was written, and copies it apart', () => {
    const key = fitKey(D, setPool(setPool(setPass(whole(), 50), 'q1', 0), 'q3', 0)).key!;
    const kd = keyDraftOf(key);
    expect(fitKey(D, kd).key).toEqual(key);
    const copy = copyKey(kd);
    copy.questions['q2']!.rights!.push('b');
    expect(kd.questions['q2']!.rights).toEqual(['a', 'c']);
    expect(keyDraftOf(null)).toEqual(EMPTY_KEY);
  });
});
