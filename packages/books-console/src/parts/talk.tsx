/** The reader's language: its words, and how it writes an amount, a day and a number. */
import { Fragment, useMemo, type ReactNode } from 'react';

import { amount, clock, dayShort, dayWord, localDay, monthWord, percent, weekday } from '../format.ts';
import { useLocaleTag } from '../kit.ts';
import { lineName } from '../model.ts';
import { filled } from '../words/message.ts';
import { wordsFor, type WordKey, type Words } from '../words/index.ts';

type Values = Readonly<Record<string, string | number>>;
type Rich = Readonly<Record<string, ReactNode>>;

export interface Talk {
  tag: string;
  today: string;
  /** A sentence as text. */
  t: (key: WordKey, values?: Values) => string;
  /** A sentence with pieces of the page in its slots. */
  say: (key: WordKey, values: Rich) => ReactNode;
  has: (key: string) => key is WordKey;
  money: (minor: number, currency: string, decimals?: number) => string;
  /** "14 June". */
  day: (day: string) => string;
  dayShort: (day: string) => string;
  weekday: (day: string) => string;
  month: (month: string) => string;
  /** The day of a moment, and its time. */
  dayAt: (at: number) => string;
  dayAtShort: (at: number) => string;
  timeAt: (at: number) => string;
  rate: (bp: number) => string;
  /** What a line of the books is called. */
  line: (name: string) => string;
}

const camel = (word: string): string => word.replace(/-([a-z0-9])/g, (_, next: string) => next.toUpperCase());
const upper = (word: string): string => `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`;
/** The key of a word that belongs to a code: `hold`, `sign-in` is `holdSignIn`. */
export const wordOf = (group: string, code: string): string => `${group}${upper(camel(code))}`;

export function talkIn(tag: string, now: number): Talk {
  const words: Words = wordsFor(tag);
  const today = localDay(now);
  const t = (key: WordKey, values: Values = {}): string => filled<string>(words[key], values, tag).join('');
  const has = (key: string): key is WordKey => key in words;
  const rate = (bp: number): string => percent(bp, tag);
  return {
    tag,
    today,
    t,
    has,
    say: (key, values) =>
      filled<ReactNode>(words[key], values as Readonly<Record<string, ReactNode | string | number>>, tag).map((piece, index) => <Fragment key={index}>{piece as ReactNode}</Fragment>),
    money: (minor, currency, decimals) => amount(minor, currency, tag, decimals),
    day: (day) => dayWord(day, tag, today),
    dayShort: (day) => dayShort(day, tag, today),
    weekday: (day) => weekday(day, tag),
    month: (month) => monthWord(month, tag),
    dayAt: (at) => dayWord(localDay(at), tag, today),
    dayAtShort: (at) => dayShort(localDay(at), tag, today),
    timeAt: (at) => clock(at, tag),
    rate,
    line: (name) => {
      const { key, rateBp, by } = lineName(name);
      const word = wordOf('line', key);
      const what = has(word) ? t(word) : key;
      if (by !== null) return `${what} (${by})`;
      return rateBp === null ? what : t('lineAtRate', { line: what, rate: rate(rateBp) });
    },
  };
}

export function useTalk(): Talk {
  const tag = useLocaleTag();
  const day = localDay(Date.now());
  // Made anew with the language, and with the day: a page left open over midnight says the right year.
  return useMemo(() => talkIn(tag, Date.now()), [tag, day]);
}
