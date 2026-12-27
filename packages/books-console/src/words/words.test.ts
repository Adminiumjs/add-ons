import { describe, expect, it } from 'vitest';

import { amount, dayWord, decimalOf, ownWay, percent } from '../format.ts';
import { filled, slotsOf } from './message.ts';
import { EN, WORDS, wordsFor, type WordKey } from './index.ts';

const KEYS = Object.keys(EN) as WordKey[];

describe.each(Object.entries(WORDS))('the words in %s', (tag, words) => {
  it('are the same ones, each with something in it', () => {
    expect(Object.keys(words).sort()).toEqual([...KEYS].sort());
    expect(KEYS.filter((key) => words[key].trim() === '')).toEqual([]);
  });
  it('fill the same slots', () => {
    expect(KEYS.filter((key) => slotsOf(words[key]).join() !== slotsOf(EN[key]).join())).toEqual([]);
  });
  it('have every form its numbers take', () => {
    const forms = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
    const bad = KEYS.filter((key) => words[key].includes(', plural,') && forms.some((form) => !words[key].includes(`${form} {`)));
    expect(bad).toEqual([]);
  });
});

it.each(Object.entries(WORDS).filter(([tag]) => tag !== 'en-US'))('%s is a language of its own', (_tag, words) => {
  // Names, and the few words two languages share.
  const same = KEYS.filter((key) => words[key] === EN[key] && /[a-z]{4}/i.test(EN[key].replace(/\{[^}]*\}/g, '')));
  expect(same.length, same.join(', ')).toBeLessThan(14);
});

it('finds the nearest language, else English', () => {
  expect(wordsFor('de-AT')).toBe(WORDS['de-DE']);
  expect(wordsFor('nl-NL')).toBe(EN);
});

describe('a sentence', () => {
  it('takes the form of its number', () => {
    const text = '{n, plural, one {One of {k}} other {# of {k}}}';
    expect([1, 2].map((n) => filled(text, { n, k: 'x' }, 'en-US').join(''))).toEqual(['One of x', '2 of x']);
  });
  it('shows a slot nobody filled', () => expect(filled('a {b}', {}, 'en-US').join('')).toBe('a {b}'));
});

describe('figures', () => {
  it('are written digit by digit', () => expect([decimalOf(5, 2), decimalOf(-123456, 2), decimalOf(700, 0), decimalOf(9007199254740991, 2)]).toEqual(['0.05', '-1234.56', '700', '90071992547409.91']));
  it('follow the language', () => {
    expect(amount(123456, 'EUR', 'en-US')).toBe('€1,234.56');
    expect(amount(123456, 'EUR', 'de-DE')).toBe('1.234,56\u00a0€');
    expect(amount(1500, 'JPY', 'en-US')).toBe('¥1,500');
    expect(amount(5000, 'EUR', 'ar-EG')).toContain('50.00');
    expect(percent(700, 'de-DE')).toBe('7\u00a0%');
    // One way of writing figures in Arabic, in a sentence as in an amount.
    expect(filled('{n, plural, other {#}}', { n: 8 }, 'ar-EG').join('')).toBe('8');
    expect(ownWay('200 Sales', 'ar-EG')).toBe('\u2068200 Sales\u2069');
    expect(ownWay('200 Sales', 'de-DE')).toBe('200 Sales');
  });
  it('say the year only of another one', () => expect([dayWord('2027-06-14', 'en-US', '2027-01-01'), dayWord('2026-06-14', 'en-US', '2027-01-01')]).toEqual(['June 14', 'June 14, 2026']));
});
