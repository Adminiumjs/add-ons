// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { resetStatus, STATUS } from '../builder/status.ts';
import { resetBuilders, SAVE_DELAY_MS } from '../builder/store.ts';
import { Refused, resetWorld, seed, world, type Call } from '../testing/host.tsx';
import { KEY_DELAY_MS, resetKeys } from './keyStore.ts';

const { default: Forms } = await import('../forms/index.tsx');

type Row = Record<string, string | number | boolean | null>;
const words = (text: string) => ({ 'en-US': text });
const KEY = '7d1f0c52-5a7e-4c1b-9d41-3b8f2a0e6c11';
const ROUTE = `/api/v1/quiz-keys/conn-1/forms/${KEY}`;

const definition = {
  v: 1,
  kind: 'quiz',
  languages: ['en-US'],
  defaultLanguage: 'en-US',
  title: words('Unit 4 check'),
  questions: [
    { id: 'q1', kind: 'one', label: words('Choose the most polite request.'), choices: [{ id: 'a', label: words('Give me the report.') }, { id: 'b', label: words('Could you send me the report, please?') }] },
    { id: 'q2', kind: 'short', label: words('Past tense of “send”.'), maxLength: 200 },
    { id: 'q3', kind: 'long', label: words('Write 80–100 words.'), maxLength: 2000 },
  ],
  ending: { kind: 'words', words: words('Handed in.') },
};
const SETTINGS = { becomes: null, tell: [], limits: { perHour: 200, harder: false } };
const quizRow = (more: Partial<Row> = {}): Row => ({
  id: KEY,
  name: 'Unit 4 check',
  slug: 'quiz-k3x9qz',
  kind: 'quiz',
  state: 'draft',
  definition: JSON.stringify(definition),
  settings: JSON.stringify(SETTINGS),
  published: null,
  published_at: null,
  updated_at: '2026-11-03T10:00:00.000Z',
  closed_at: null,
  ...more,
});
const fullKey = { v: 1, pass: 60, questions: { q1: { kind: 'one', points: 2, right: 'b' }, q2: { kind: 'short', points: 2, accepted: ['sent'], caseSensitive: false }, q3: { kind: 'long', points: 10 } } };

interface Kept {
  key: unknown;
  sample?: boolean;
  attempts?: number;
}
let kept: Kept;
let putAnswer: ((body: unknown) => unknown) | null;
function answer(): void {
  world.api = (method, path, payload) => {
    if (path === STATUS) return { data: { mail: { sends: true, blocked: null }, reach: { state: 'reachable' }, notice: false, publicOrigin: 'https://school.example.test', websites: [], roles: [] } };
    if (path === '/api/v1/add-ons/forms/kit') return { connectionId: 'conn-1' };
    if (path.startsWith('/api/v1/quiz-keys/conn-1/forms/') && method === 'get') return { data: { key: kept.key, sample: kept.sample ?? false, attempts: kept.attempts ?? 0, issues: [] } };
    if (path.startsWith('/api/v1/quiz-keys/conn-1/forms/') && method === 'put') {
      if (putAnswer !== null) return putAnswer(payload);
      kept = { key: (payload as { key: unknown }).key };
      return { data: { key: kept.key, sample: false, attempts: 0, issues: [] } };
    }
    return {};
  };
}
const puts = (): Call[] => world.calls.filter((call) => call.kind === 'api' && call.table.startsWith('put /api/v1/quiz-keys/'));
const settle = async (ms = Math.max(SAVE_DELAY_MS, KEY_DELAY_MS) + 50): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};
const card = (id: string): HTMLElement => document.querySelector(`[data-question="${id}"]`) as HTMLElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  resetWorld();
  resetBuilders();
  resetKeys();
  resetStatus();
  kept = { key: null };
  putAnswer = null;
  answer();
  seed('forms', [quizRow(), { ...quizRow({ id: 'f-1', kind: 'form', slug: 'showroom', name: 'Showroom' }), definition: JSON.stringify({ ...definition, kind: 'form' }) }]);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('a quiz in the builder (CR-FORMS-1)', () => {
  it('opens by its key, with its questions and answers only: no share tab, no preview, no form settings', async () => {
    world.splat = `forms/quizzes/${KEY}`;
    render(<Forms />);
    await settle(1);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Unit 4 check');
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Questions3', 'Answers']);
    expect(screen.queryByRole('button', { name: 'Preview' })).toBeNull();
    expect(screen.getByText('Kind: Quiz. Quizzes open only inside the course; the forms page never serves them.')).toBeTruthy();
    expect(screen.getByText('Scoring')).toBeTruthy();
    expect(screen.queryByText('Form settings')).toBeNull();
    // The rail offers only what a quiz asks.
    const rail = screen.getByRole('navigation', { name: 'Add a question' });
    expect(within(rail).getAllByRole('button').map((one) => one.textContent)).toEqual(['One choice', 'Several choices', 'Short text', 'Number', 'Long text']);
    // Each question's key is kept apart, and says so.
    expect(screen.getAllByText('Kept on the server; students never receive it')).toHaveLength(3);
    expect(within(card('q3')).getByText('Marked by a teacher')).toBeTruthy();
    expect(world.calls.filter((call) => call.kind === 'api').map((call) => call.table)).toContain(`get ${ROUTE}`);
  });

  it('never opens a form at a quiz’s address, nor a quiz at a form’s', async () => {
    world.splat = 'forms/quizzes/f-1';
    render(<Forms />);
    await settle(1);
    expect(screen.getByText('This quiz is not here')).toBeTruthy();
    cleanup();
    world.splat = 'forms/quiz-k3x9qz';
    render(<Forms />);
    await settle(1);
    expect(screen.getByText('This form is not here')).toBeTruthy();
  });

  it('writes the key once every question has its answer, and not before', async () => {
    world.splat = `forms/quizzes/${KEY}`;
    render(<Forms />);
    await settle(1);
    fireEvent.click(within(card('q1')).getByRole('button', { name: 'Choose the most polite request.' }));
    fireEvent.change(within(card('q1')).getByLabelText('Right answer'), { target: { value: 'b' } });
    await settle();
    expect(puts()).toEqual([]);
    expect(screen.getByText('The key is not complete')).toBeTruthy();
    expect(screen.getByText('Q2 have no right answer yet. The key is kept once every question has one.')).toBeTruthy();

    fireEvent.click(within(card('q2')).getByRole('button', { name: 'Past tense of “send”.' }));
    fireEvent.change(within(card('q2')).getByLabelText('Answers taken as right, one a line'), { target: { value: 'sent\n' } });
    fireEvent.change(screen.getByLabelText('Pass mark'), { target: { value: '60' } });
    await settle();
    expect(puts()).toHaveLength(1);
    expect(puts()[0]!.values).toEqual({ key: { v: 1, pass: 60, questions: { q1: { kind: 'one', points: 1, right: 'b' }, q2: { kind: 'short', points: 1, accepted: ['sent'], caseSensitive: false }, q3: { kind: 'long', points: 1 } } } });
    expect(screen.getByText('Answer key saved on the server')).toBeTruthy();
    // The draft is written before the key: the server checks a key against the draft it holds.
    const order = world.calls.filter((call) => (call.kind === 'update' && call.table === 'forms') || (call.kind === 'api' && call.table.startsWith('put '))).map((call) => call.kind);
    expect(order.indexOf('update')).toBeLessThan(order.indexOf('api'));
  });

  it('reads a kept key back onto the cards, and says when it came with the sample', async () => {
    kept = { key: fullKey, sample: true };
    world.splat = `forms/quizzes/${KEY}`;
    render(<Forms />);
    await settle(1);
    const box = document.querySelector('[data-quiz-key="q1"]') as HTMLElement;
    expect(box.textContent).toContain('Could you send me the report, please?');
    expect(box.textContent).toContain('2 points');
    expect(screen.getByText('This key came with the sample')).toBeTruthy();
    expect(screen.getByText('A go passes with 60% of its points.')).toBeTruthy();
    await settle();
    expect(puts()).toEqual([]);
  });

  it('does not publish a quiz whose key is not complete, and says which question lacks it', async () => {
    world.splat = `forms/quizzes/${KEY}`;
    render(<Forms />);
    await settle(1);
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await settle(1);
    expect(screen.getAllByText('Give it its right answer: the quiz is scored with it.')).toHaveLength(2);
    expect(world.calls.some((call) => call.kind === 'move')).toBe(false);
  });

  it('publishes a quiz with its key kept, keeping its slug, with no privacy notice asked for', async () => {
    kept = { key: fullKey };
    world.splat = `forms/quizzes/${KEY}`;
    render(<Forms />);
    await settle(1);
    fireEvent.click(screen.getByRole('button', { name: 'Publish' }));
    await settle(1);
    const move = world.calls.find((call) => call.kind === 'move');
    expect(move).toBeTruthy();
    expect((move!.values as Record<string, unknown>)['slug']).toBeUndefined();
    expect(world.toasts.at(-1)?.title).toBe('Quiz published. Students take it from its lesson, while the lesson has it open.');
  });

  it('locks the questions, the key and publishing once a go was drawn, and makes a copy that can change', async () => {
    kept = { key: fullKey, attempts: 1 };
    world.splat = `forms/quizzes/${KEY}`;
    world.search = { from: '/a/learning-platform/lessons/l4', context: 'B1 Evenings › Unit 4' };
    render(<Forms />);
    await settle(1);
    expect(screen.getByText('Questions and answers are locked because students have started.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Add a question' })).toBeNull();
    expect((screen.getByLabelText('Pass mark') as HTMLInputElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Make a copy' }));
    await settle(1);
    const made = world.calls.find((call) => call.kind === 'create' && call.table === 'forms')!;
    const values = made.values as Record<string, unknown>;
    expect(values).toMatchObject({ kind: 'quiz', state: 'draft', name: 'Unit 4 check (copy)' });
    const copyKey = String(values['id']);
    expect(copyKey).not.toBe(KEY);
    expect(puts().map((call) => call.table)).toEqual([`put /api/v1/quiz-keys/conn-1/forms/${copyKey}`]);
    expect(world.navigated.at(-1)).toEqual({ to: `/add-ons/forms/forms/quizzes/${copyKey}`, search: { from: '/a/learning-platform/lessons/l4', context: 'B1 Evenings › Unit 4' } });
  });

  it('holds the quiz when a student starts while the key is being written', async () => {
    putAnswer = () => {
      throw new Refused('QUIZ_HAS_ATTEMPTS', 'Students have taken this quiz.');
    };
    kept = { key: { ...fullKey, pass: 50 } };
    world.splat = `forms/quizzes/${KEY}`;
    render(<Forms />);
    await settle(1);
    fireEvent.change(screen.getByLabelText('Pass mark'), { target: { value: '70' } });
    await settle();
    expect(screen.getByText('Questions and answers are locked because students have started.')).toBeTruthy();
  });
});

describe('a quiz opened from an app (CR-FORMS-3)', () => {
  it('names the lesson and goes back to it, on every tab', async () => {
    world.splat = `forms/quizzes/${KEY}`;
    world.search = { from: '/a/learning-platform/courses/c7/lessons/l4?tab=quiz', context: 'B1 Evenings › Unit 4 › Unit 4 check' };
    render(<Forms />);
    await settle(1);
    const banner = screen.getByRole('note');
    expect(banner.textContent).toContain('Opened from: B1 Evenings › Unit 4 › Unit 4 check');
    fireEvent.click(within(banner).getByRole('button', { name: 'Back to the lesson' }));
    expect(world.navigated.at(-1)).toEqual({ to: '/a/learning-platform/courses/c7/lessons/l4', search: { tab: 'quiz' } });
    fireEvent.click(screen.getByRole('tab', { name: /Answers/ }));
    expect(world.navigated.at(-1)).toEqual({ to: `/add-ons/forms/forms/quizzes/${KEY}/answers`, search: { from: '/a/learning-platform/courses/c7/lessons/l4?tab=quiz', context: 'B1 Evenings › Unit 4 › Unit 4 check' } });
  });

  it('shows no way back to anywhere but this dashboard', async () => {
    world.splat = `forms/quizzes/${KEY}`;
    world.search = { from: 'https://evil.example/', context: 'Unit 4' };
    render(<Forms />);
    await settle(1);
    expect(screen.queryByRole('button', { name: 'Back to the lesson' })).toBeNull();
  });

  it('makes a new quiz only when asked, and goes back to the lesson with its key', async () => {
    world.splat = 'forms/quizzes/new';
    world.search = { from: '/a/lp/lessons/l4?tab=quiz', context: 'Unit 4 › Lesson 4', title: 'Unit 4 check' };
    render(<Forms />);
    await settle(1);
    expect(screen.getByText('Make a new quiz for Unit 4 › Lesson 4?')).toBeTruthy();
    expect(world.calls.some((call) => call.kind === 'create')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Make the quiz' }));
    await settle(1);
    const made = world.calls.find((call) => call.kind === 'create' && call.table === 'forms')!;
    const values = made.values as Record<string, unknown>;
    expect(values).toMatchObject({ kind: 'quiz', state: 'draft', name: 'Unit 4 check' });
    expect(JSON.parse(JSON.stringify(values['definition']))).toMatchObject({ kind: 'quiz', title: { 'en-US': 'Unit 4 check' }, questions: [] });
    expect(world.navigated.at(-1)).toEqual({ to: '/a/lp/lessons/l4', search: { tab: 'quiz', form: String(values['id']) } });
  });

  it('makes no quiz from a link with no way back', async () => {
    world.splat = 'forms/quizzes/new';
    world.search = { from: '//evil.example' };
    render(<Forms />);
    await settle(1);
    expect(screen.getByText('A quiz is made from a lesson')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Make the quiz' })).toBeNull();
  });
});

describe('a quiz’s answers, by attempt (CR-FORMS-2)', () => {
  it('lists each go handed in with its score, its pass and the essay waiting, as Adminium scored them', async () => {
    seed('answers', [
      { id: 'a1', form_id: KEY, submitted_at: '2026-10-11T19:40:00.000Z', language: 'en-US', values: '{}', confirm: 'none', score: 14, score_of: 18, attempt: 1, passed: null, essay_waiting: true },
      { id: 'a2', form_id: KEY, submitted_at: '2026-10-12T19:40:00.000Z', language: 'en-US', values: '{}', confirm: 'none', score: '16.50', score_of: '18.00', attempt: 2, passed: true, essay_waiting: false },
      { id: 'a3', form_id: 'f-1', submitted_at: '2026-10-12T19:40:00.000Z', language: 'en-US', values: '{}', confirm: 'none', score: null, score_of: null, attempt: null, passed: null, essay_waiting: null },
    ]);
    world.splat = `forms/quizzes/${KEY}/answers`;
    render(<Forms />);
    await settle(1);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows).toHaveLength(2);
    expect(rows[0]!.textContent).toContain('16.5 / 18');
    expect(rows[0]!.textContent).toContain('Passed');
    expect(rows[1]!.textContent).toContain('14 / 18');
    expect(rows[1]!.textContent).toContain('Waiting');
    expect(rows[1]!.textContent).toContain('Not yet');
    // Adminium counts no quiz: its summary is never asked for.
    expect(world.calls.some((call) => call.kind === 'summary')).toBe(false);
  });
});

describe('the list’s quizzes', () => {
  it('have a tab only for a reader who reaches some, and no way to make one there', async () => {
    world.splat = 'forms';
    render(<Forms />);
    await settle(1);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Forms1', 'Surveys0', 'Quizzes1']);
    cleanup();
    world.splat = 'forms/quizzes';
    render(<Forms />);
    await settle(1);
    expect(screen.queryByRole('button', { name: /New/ })).toBeNull();
    expect(screen.getByText('Opens only inside its course')).toBeTruthy();
    cleanup();
    world.tables['forms'] = world.tables['forms']!.filter((row) => row['kind'] !== 'quiz');
    world.splat = 'forms';
    render(<Forms />);
    await settle(1);
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Forms1', 'Surveys0']);
  });
});
