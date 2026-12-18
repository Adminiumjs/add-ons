import { describe, expect, it } from 'vitest';

import { routeOf } from '../forms/route.ts';
import { isFormSlug } from '../builder/slug.ts';
import { formAt, listAt } from '../shared/paths.ts';
import { backWith, openedOf, openedSearch, routeTo, safeFrom, shownWords } from './opened.ts';

describe('a quiz opened from an app', () => {
  it('goes back only to a path of this dashboard', () => {
    expect(safeFrom('/a/learning-platform/courses/c7/lessons/l4?tab=quiz')).toBe('/a/learning-platform/courses/c7/lessons/l4?tab=quiz');
    for (const hostile of ['https://evil.example/', '//evil.example/x', '/\\evil.example', 'javascript:alert(1)', '/%2F%2Fevil.example', '/%5Cevil', 'courses/c7', '', '/x\n/y', '/x\u0000', `/${'a'.repeat(600)}`, 42, null, undefined, ['/x']]) {
      expect(safeFrom(hostile), String(hostile)).toBeNull();
    }
  });

  it('names where it was opened from as plain words, cut short', () => {
    expect(shownWords('  B1 Evenings › Unit 4 › Unit 4 check ', 200)).toBe('B1 Evenings › Unit 4 › Unit 4 check');
    expect(shownWords('<b>x</b>\u0007', 200)).toBe('<b>x</b>');
    expect(shownWords('x'.repeat(300), 200)).toHaveLength(200);
    expect(shownWords('   ', 200)).toBeNull();
  });

  it('is opened from an app only with a way back', () => {
    expect(openedOf({ context: 'Unit 4' })).toBeNull();
    expect(openedOf({ from: '//evil', context: 'Unit 4' })).toBeNull();
    expect(openedOf({ from: '/a/lp/l4', context: 'Unit 4' })).toEqual({ from: '/a/lp/l4', context: 'Unit 4' });
    expect(openedSearch({ from: '/a/lp/l4', context: null })).toEqual({ from: '/a/lp/l4' });
    expect(openedSearch(null)).toEqual({});
  });

  it('goes back to a new quiz’s lesson with the quiz’s key, keeping the lesson’s own search', () => {
    expect(backWith('/a/lp/l4', 'k-1')).toBe('/a/lp/l4?form=k-1');
    expect(backWith('/a/lp/l4?tab=quiz#settings', 'k 1')).toBe('/a/lp/l4?tab=quiz&form=k%201#settings');
    expect(routeTo('/a/lp/l4?tab=quiz&form=k-1#x')).toEqual({ to: '/a/lp/l4', search: { tab: 'quiz', form: 'k-1' } });
    expect(routeTo('/a/lp/l4')).toEqual({ to: '/a/lp/l4', search: {} });
  });
});

describe('a quiz’s addresses', () => {
  it('are by its key, beside the forms’ and the surveys’', () => {
    expect(listAt('quiz')).toBe('/add-ons/forms/forms/quizzes');
    expect(formAt('quiz', '6f1c…', 'answers')).toBe('/add-ons/forms/forms/quizzes/6f1c%E2%80%A6/answers');
    expect(routeOf('forms/quizzes')).toEqual({ screen: 'list', kind: 'quiz' });
    expect(routeOf('forms/quizzes/new')).toEqual({ screen: 'new-quiz' });
    expect(routeOf('forms/quizzes/0b6d2f3e-1')).toEqual({ screen: 'form', kind: 'quiz', slug: '0b6d2f3e-1', tab: 'questions' });
    expect(routeOf('forms/quizzes/0b6d2f3e-1/answers')).toEqual({ screen: 'form', kind: 'quiz', slug: '0b6d2f3e-1', tab: 'answers' });
    expect(routeOf('forms/quizzes/0b6d2f3e-1/share')).toEqual({ screen: 'unknown' });
    expect(routeOf(`forms/quizzes/${'k'.repeat(65)}`)).toEqual({ screen: 'unknown' });
  });

  it('keep a form from taking the slug quizzes, which Adminium does not reserve yet', () => {
    expect(isFormSlug('quizzes')).toBe(false);
    expect(isFormSlug('quiz-night')).toBe(true);
  });
});
