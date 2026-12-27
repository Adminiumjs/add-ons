/**
 * A SENTENCE WITH SLOTS, AND THE FORMS OF A NUMBER. The part of ICU's message
 * format the words use: `{name}`, and `{n, plural, one {…} other {…}}` with
 * `#` for the number. What a slot holds may be a piece of the page (an amount
 * that never breaks, a name kept in its own direction), so a sentence comes
 * back in pieces.
 */
import { count as figure } from '../format.ts';

export type Piece = string | { slot: string } | { slot: string; forms: Readonly<Record<string, readonly Piece[]>> } | { count: true };

const read = new Map<string, readonly Piece[]>();

export function piecesOf(text: string): readonly Piece[] {
  const held = read.get(text);
  if (held !== undefined) return held;
  let at = 0;
  const until = (inForm: boolean): Piece[] => {
    const out: Piece[] = [];
    let plain = '';
    const flush = (): void => {
      if (plain !== '') out.push(plain);
      plain = '';
    };
    while (at < text.length && !(inForm && text[at] === '}')) {
      const letter = text[at]!;
      if (inForm && letter === '#') {
        flush();
        out.push({ count: true });
        at += 1;
      } else if (letter === '{') {
        flush();
        out.push(slotAt());
      } else {
        plain += letter;
        at += 1;
      }
    }
    flush();
    return out;
  };
  const slotAt = (): Piece => {
    const head = /^\{\s*([a-zA-Z]+)\s*(\}|,\s*plural\s*,)/.exec(text.slice(at));
    if (head === null) throw new Error(`a slot nobody can read: ${text.slice(at, at + 40)}`);
    at += head[0].length;
    const slot = head[1]!;
    if (head[2] === '}') return { slot };
    const forms: Record<string, readonly Piece[]> = {};
    for (;;) {
      const form = /^\s*(?:(zero|one|two|few|many|other)\s*\{|\})/.exec(text.slice(at));
      if (form === null) throw new Error(`a form nobody can read: ${text.slice(at, at + 40)}`);
      at += form[0].length;
      if (form[1] === undefined) return { slot, forms };
      forms[form[1]] = until(true);
      at += 1;
    }
  };
  const pieces = until(false);
  read.set(text, pieces);
  return pieces;
}

/** A sentence's pieces with its slots filled. A slot nobody filled stays as it is written, so a slip shows. */
export function filled<T>(text: string, values: Readonly<Record<string, T | string | number>>, tag: string, count?: number): (T | string)[] {
  const number = (value: number): string => figure(value, tag);
  const fill = (pieces: readonly Piece[], of: number | undefined): (T | string)[] =>
    pieces.flatMap((piece): (T | string)[] => {
      if (typeof piece === 'string') return [piece];
      if ('count' in piece) return [of === undefined ? '#' : number(of)];
      const value = values[piece.slot];
      if ('forms' in piece) {
        const amount = Number(value);
        return fill(piece.forms[new Intl.PluralRules(tag).select(amount)] ?? piece.forms['other'] ?? [], amount);
      }
      return [value === undefined ? `{${piece.slot}}` : typeof value === 'number' ? number(value) : value];
    });
  return fill(piecesOf(text), count);
}

/** The names a sentence fills, for holding two languages to each other. */
export function slotsOf(text: string): string[] {
  const names = new Set<string>();
  const walk = (pieces: readonly Piece[]): void => {
    for (const piece of pieces) {
      if (typeof piece === 'string' || 'count' in piece) continue;
      names.add(piece.slot);
      if ('forms' in piece) Object.values(piece.forms).forEach(walk);
    }
  };
  walk(piecesOf(text));
  return [...names].sort();
}
