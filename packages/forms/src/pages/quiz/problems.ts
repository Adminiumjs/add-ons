/**
 * WHAT KEEPS A QUIZ FROM GOING LIVE, BESIDE ITS QUESTIONS: its key.
 *
 * A quiz is drawn and scored with its key, so it goes live only with one that
 * fits every question it asks: each needs its right answer (`key-missing`),
 * and the server's own check (`quizKeyIssues`) must find nothing. Each
 * problem is placed at its question where it has one, as the builder's own
 * are (`builder/checks.ts`).
 *
 * Pure: no I/O.
 */
import type { Problem } from '../builder/checks.ts';
import type { Definition } from '../builder/draft.ts';
import type { QuizKeyState } from './keyStore.ts';

export function keyProblems(d: Definition, quiz: Pick<QuizKeyState, 'read' | 'fit'>): Problem[] {
  if (quiz.read !== 'ready') return [{ where: { at: 'form' }, code: 'key-unread' }];
  const asked = new Set(d.questions.map((question) => question.id));
  const out: Problem[] = quiz.fit.missing.map((id) => ({ where: { at: 'question', id }, code: 'key-missing' }));
  for (const issue of quiz.fit.issues) {
    const [under, id] = issue.path;
    out.push(under === 'questions' && typeof id === 'string' && asked.has(id) ? { where: { at: 'question', id }, code: issue.code } : { where: { at: 'form' }, code: issue.code });
  }
  return out;
}
