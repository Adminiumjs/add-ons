// @vitest-environment happy-dom
/** Lines that run from right to left: one kind of digits, names in one piece, the marks of the language, and what is said of something nobody named. */
import { afterEach, describe, expect, it } from 'vitest';

import { world } from '../testing/host.tsx';
import { MY_ROUND, SHARED } from '../strings/index.ts';
import { addressed, arrow, bracketed, colon, comma, joined, kept, listed, oneKindOfDigits, quoted, sentences, tagForDates, turned } from './marks.ts';
import { wordsFor } from './messages.ts';
import { depotName, leftPlace, pressedToo, roundName } from './names.ts';

const t = wordsFor(MY_ROUND, SHARED);
const speak = (tag: string): void => {
  world.locale = tag;
  document.documentElement.dir = tag.startsWith('ar') ? 'rtl' : 'ltr';
};
afterEach(() => speak('en-US'));
const plain = (text: string): string => text.replace(/[\u2066-\u2069]/g, '');

describe('the marks between the words', () => {
  it('are those of each language', () => {
    const said = (tag: string): string[] => (speak(tag), [quoted(t, 'x'), comma(t), colon(t), listed(t, ['a', 'b']), bracketed(t, 'x'), sentences(t, 'A', 'B')].map(plain));
    expect(said('en-US')).toEqual(['“x”', ', ', ': ', 'a, b', '(x)', 'A B']);
    expect(said('de-DE')).toEqual(['„x“', ', ', ': ', 'a, b', '(x)', 'A B']);
    expect(said('da-DK')).toEqual(['”x”', ', ', ': ', 'a, b', '(x)', 'A B']);
    expect(said('fr-FR')).toEqual(['«\u00a0x\u00a0»', ', ', '\u00a0: ', 'a, b', '(x)', 'A B']);
    expect(said('cs-CZ')).toEqual(['„x“', ', ', ': ', 'a, b', '(x)', 'A B']);
    expect(said('ar-EG')).toEqual(['«x»', '، ', ': ', 'a، b', '(x)', 'A B']);
    expect(said('zh-CN')).toEqual(['“x”', '，', '：', 'a、b', '（x）', 'AB']);
    expect(said('zh-TW')).toEqual(['「x」', '，', '：', 'a、b', '（x）', 'AB']);
  });
  it('an arrow points the way the line is read', () => {
    expect([turned(t, '14:00', '14:25'), arrow(t)]).toEqual(['14:00 → 14:25', ' → ']);
    speak('ar-EG');
    expect(turned(t, '14:00', '14:25')).toBe('14:00 ← 14:25');
  });
});

describe('a line from right to left', () => {
  it('keeps a name, a phone number, a plate and an address in one piece, and leaves other lines as they are', () => {
    expect(joined(t, 'Tom R.', '08:00')).toBe('Tom R., 08:00');
    expect(kept('Tom R.')).toBe('Tom R.');
    speak('ar-EG');
    for (const one of ['Tom R.', '+49 5571 230', '030 23125 110', 'NOM-DL 412', 'Weg 3, 37170 Uslar', '3718*']) expect(kept(one)).toBe(`\u2066${one}\u2069`);
    expect(kept('محمد')).toBe('\u2067محمد\u2069');
    expect([kept('08:00'), kept('37170')]).toEqual(['08:00', '37170']);
    expect(t('myRound.said.took', '{name} took it', { name: 'Tom R.' })).toContain('\u2066Tom R.\u2069');
  });
  it('writes an address with the comma of its own letters', () => {
    speak('ar-EG');
    expect([addressed('Weg 3', '37170 Uslar'), addressed('شارع النيل 5', 'القاهرة')].map(plain)).toEqual(['Weg 3, 37170 Uslar', 'شارع النيل 5، القاهرة']);
    speak('zh-CN');
    expect(addressed('Weg 3', '', '37170 Uslar')).toBe('Weg 3, 37170 Uslar');
  });
  it('has one kind of digits, but never in what somebody typed', () => {
    expect(oneKindOfDigits('٣ محطات، \u2067شارع ٥\u2069')).toBe('3 محطات، \u2067شارع ٥\u2069');
    expect([tagForDates('ar-EG'), tagForDates('de-DE')]).toEqual(['ar-EG-u-nu-latn', 'de-DE']);
  });
});

describe('what was kept as a number or a press is said in the language of the reader', () => {
  const said = (tag: string): string[] => {
    speak(tag);
    return [roundName(t, { name: '', number: 2 }), roundName(t, { name: '', number: null }), depotName(t, { name: '' }), leftPlace(t, { leftAt: 'shed', leftWhere: '' }), ...pressedToo(t, { noProof: 'dark', shortPaid: false })].map(plain);
  };
  it('a round, the depot, the place at the door and why there is no photo', () => {
    expect(said('en-US')).toEqual(['Round 2', 'Round', 'Depot', 'Shed', 'No photo: it was too dark']);
    expect(said('de-DE')).toEqual(['Tour 2', 'Tour', 'Depot', 'Schuppen', 'Kein Foto: Es war zu dunkel']);
    expect(said('fr-FR')[0]).toBe('Tournée 2');
    expect(said('zh-TW')[0]).toMatch(/2/);
  });
  it('a name somebody gave stays what they wrote', () => {
    speak('de-DE');
    expect([roundName(t, { name: 'North', number: 2 }), depotName(t, { name: 'Yard' }), leftPlace(t, { leftAt: null, leftWhere: 'Behind the barrel' })]).toEqual(['North', 'Yard', 'Behind the barrel']);
  });
});

describe('a line with a number', () => {
  const stops = (tag: string, n: number): string => (speak(tag), plain(t('myRound.stops', '{n, plural, one {# stop} other {# stops}}', { n })));
  it('has the form its language asks for', () => {
    expect([1, 3].map((n) => stops('en-US', n))).toEqual(['1 stop', '3 stops']);
    expect([1, 3, 5].map((n) => stops('cs-CZ', n))).toEqual(['1 zastávka', '3 zastávky', '5 zastávek']);
    expect([1, 2, 3, 11].map((n) => stops('ar-EG', n))).toEqual(['محطة واحدة', 'محطتان', '3 محطات', '11 محطة']);
    expect(stops('zh-CN', 4)).toBe('4 站');
  });
});
