/**
 * What a buyer typed never stops a sale: a name or a message is made fit for
 * a plain-text column, or left out. Adminium's own judge is not here to ask,
 * so what is held is the shape it can refuse nothing of: the characters it
 * takes, so many digits, and no dot that stands before a word.
 */
import { describe, expect, it } from 'vitest';

import { languageOf, plainName, plainWords } from './rows/words.ts';

const NAMES: [string, string | null][] = [
  ['Max Weber', 'Max Weber'],
  ["Sinéad O'Neil-Smith", "Sinéad O'Neil-Smith"],
  ['J.R.R. Tolkien', 'J.R.R. Tolkien'],
  ['王小明', '王小明'],
  ['محمد علي', 'محمد علي'],
  ['Max Weber 2', 'Max Weber'],
  ['Max/Eva Weber', 'Max Eva Weber'],
  ['Ziggy ⭐ Star', 'Ziggy Star'],
  ['  Ada \n Byron\t', 'Ada Byron'],
  ['K.Y.Ng', 'K.Y. Ng'],
  // A way somewhere goes; what is left of an address leads nowhere.
  ['Max www.evil.example', 'Max'],
  ['https://evil.example', null],
  ['max@evil.example', null],
  ['ｗｗｗ.evil.example', null],
  ['evil.com', 'evil. com'],
  ['evil.co\u034fm', 'evil. com'],
  ['evil。中国', 'evil。 中国'],
  ['12345', null],
  ['🎉', null],
  ['...', null],
  ['', null],
];

describe('a name typed by a buyer', () => {
  it.each(NAMES)('%j is kept as %j', (typed, kept) => {
    expect(plainName(typed, 80)).toBe(kept);
    // Made fit once, it is fit: nothing more is taken out.
    if (kept !== null) expect(plainName(kept, 80)).toBe(kept);
  });

  it('is cut to its column, by whole letters, and is nothing where nothing was typed', () => {
    expect(plainName('x'.repeat(120), 80)).toBe('x'.repeat(80));
    expect(plainName('𠮷'.repeat(50), 81)).toBe('𠮷'.repeat(40));
    for (const none of [null, undefined, 7]) expect(plainName(none, 80)).toBeNull();
  });
});

describe('the words sent with a card', () => {
  it('keep a date and a time, and lose what the card cannot hold', () => {
    expect(plainWords('Happy birthday!', 20)).toBe('Happy birthday!');
    expect(plainWords('See you 24.12.2026, 18:30 :)', 20)).toBe('See you 24.12.2026, 18:30 :)');
    expect(plainWords('Alles Liebe ❤️ und\nbis 7/8…', 20)).toBe('Alles Liebe und bis 7 8...');
    // More digits than a date and a time: a number to call, and all of it goes.
    expect(plainWords('Call 0123456789 or 0123456789 0', 20)).toBe('Call or');
  });
});

it('a language is a language, or nothing', () => {
  for (const good of ['de', 'de-DE', 'zh-TW', 'en_US']) expect(languageOf(good)).toBe(good);
  for (const none of ['Deutsch, bitte', 'zh-Hant-TW-x-a', '', '1', null, 5]) expect(languageOf(none)).toBeNull();
});

it('nothing typed comes out as anything a plain column refuses', () => {
  const bits = ['Max', 'evil', 'com', 'Com', '.', '.', '。', '-', '/', '@', '://', 'www', 'WWW', '2', '0123456789', '…', '❤️', '\u200d', '\u034f', 'ｃｏｍ', '．', '中国', ' ', '\n', '\u0000', '#', "'", 'K.', 'Y', 'ḿ', '½', '\ud800'];
  let seed = 7;
  const next = (most: number): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % 65_521 % most;
  };
  for (let round = 0; round < 20_000; round += 1) {
    const typed = Array.from({ length: 1 + next(9) }, () => bits[next(bits.length)]).join('');
    for (const [text, digits] of [[plainName(typed, 80), 0], [plainWords(typed, 20), 20]] as const) {
      if (text === null) continue;
      expect(text, JSON.stringify(typed)).toMatch(/^[\p{L}\p{M}\p{Nd} .,'’()&\-!?:;"¿¡«»„“”，。、！？：；「」『』・،؛؟]+$/u);
      expect(text.match(/\p{Nd}/gu)?.length ?? 0, JSON.stringify(typed)).toBeLessThanOrEqual(digits);
      expect(text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase(), JSON.stringify(typed)).not.toMatch(/www\.|:\/\/|[.\u3002](?=[\p{L}\p{M}\p{Nd}-]{2})(?=[\p{Nd}-]*[\p{L}\p{M}])/u);
    }
  }
});
