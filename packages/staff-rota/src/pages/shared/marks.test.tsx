// @vitest-environment happy-dom
/** Lines that run from right to left: one kind of digits, names in one piece, and the marks of the language. */
import { afterEach, describe, expect, it } from 'vitest';

import { world } from '../testing/host.tsx';
import { SHARED, SAY, REQUESTS } from '../strings/index.ts';
import { sayIn } from '../week/say.ts';
import { arrow, colon, comma, joined, kept, listed, oneKindOfDigits, quoted, tagForDates, turned } from './marks.ts';
import { wordsFor } from './messages.ts';

const t = wordsFor(REQUESTS, SAY, SHARED);
const speak = (tag: string): void => {
  world.locale = tag;
  document.documentElement.dir = tag.startsWith('ar') ? 'rtl' : 'ltr';
};
afterEach(() => speak('en-US'));
const plain = (text: string): string => text.replace(/[\u2066-\u2069]/g, '');

describe('the marks between the words', () => {
  it('are those of each language', () => {
    const said = (tag: string): string[] => (speak(tag), [quoted(t, 'x'), comma(t), colon(t), listed(t, ['a', 'b'])].map(plain));
    expect(said('en-US')).toEqual(['“x”', ', ', ': ', 'a, b']);
    expect(said('de-DE')).toEqual(['„x“', ', ', ': ', 'a, b']);
    expect(said('fr-FR')).toEqual(['«\u00a0x\u00a0»', ', ', '\u00a0: ', 'a, b']);
    expect(said('ar-EG')).toEqual(['«x»', '، ', ': ', 'a، b']);
    expect(said('zh-CN')).toEqual(['“x”', '，', '：', 'a、b']);
    expect(said('zh-TW')).toEqual(['「x」', '，', '：', 'a、b']);
  });
  it('an arrow points the way the line is read', () => {
    expect([turned(t, '14:00', '14:25'), arrow(t)]).toEqual(['14:00 → 14:25', ' → ']);
    speak('ar-EG');
    expect(turned(t, '14:00', '14:25')).toBe('14:00 ← 14:25');
  });
});

describe('a line from right to left', () => {
  it('keeps a name with a point in one piece, and leaves other lines as they are', () => {
    expect(joined(t, 'Tom R.', '08:00')).toBe('Tom R., 08:00');
    expect(kept('Tom R.')).toBe('Tom R.');
    speak('ar-EG');
    expect(kept('Tom R.')).toBe('\u2066Tom R.\u2069');
    expect(kept('محمد')).toBe('\u2067محمد\u2069');
    expect(kept('08:00')).toBe('08:00');
    expect(t('requests.waiting', 'Waiting for {name}', { name: 'Tom R.' })).toContain('\u2066Tom R.\u2069');
  });
  it('has one kind of digits: in dates, counts and times, but never in what somebody typed', () => {
    speak('ar-EG');
    const say = sayIn(t, tagForDates('ar-EG'));
    const day = say.moment('Europe/Berlin', Date.parse('2027-06-14T06:00:00Z'), '2027-06-14');
    expect(plain(day)).toMatch(/14 .*08:00$/);
    expect([day, say.week('2027-06-14')].join()).not.toMatch(/[\u0660-\u0669]/);
    expect(oneKindOfDigits('٣ ورديات، \u2067شارع ٥\u2069')).toBe('3 ورديات، \u2067شارع ٥\u2069');
    expect([tagForDates('ar-EG'), tagForDates('de-DE')]).toEqual(['ar-EG-u-nu-latn', 'de-DE']);
  });
});
