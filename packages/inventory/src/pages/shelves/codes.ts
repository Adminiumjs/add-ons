/**
 * A ROW OF SHELVES FROM ITS FIRST CODE AND ITS LAST.
 *
 * "A-01" to "A-24" is twenty-four shelves; with four levels each it is
 * "A-01-1" to "A-24-4". The number keeps the noughts it was typed with, for
 * the labels sort by them.
 */
/** The most letters the name of an area has. */
export const AREA_MAX = 40;
export const CODE_MAX = 40;
export const ROW_MAX = 500;

const DIGITS = /^(.*?)(\d+)$/s;

export type Row = { ok: true; codes: string[] } | { ok: false; why: 'empty' | 'apart' | 'backwards' | 'many' | 'long' };

export function rowOf(first: string, last: string, levels = 0): Row {
  const from = first.trim();
  const to = last.trim();
  if (from === '') return { ok: false, why: 'empty' };
  let codes = [from];
  if (to !== '' && to !== from) {
    const a = DIGITS.exec(from);
    const b = DIGITS.exec(to);
    if (a === null || b === null || a[1] !== b[1]) return { ok: false, why: 'apart' };
    const start = Number(a[2]);
    const end = Number(b[2]);
    if (end < start) return { ok: false, why: 'backwards' };
    if (end - start >= ROW_MAX) return { ok: false, why: 'many' };
    codes = Array.from({ length: end - start + 1 }, (_, index) => `${a[1] as string}${String(start + index).padStart((a[2] as string).length, '0')}`);
  }
  if (levels > 0) codes = codes.flatMap((code) => Array.from({ length: levels }, (_, level) => `${code}-${String(level + 1)}`));
  if (codes.length > ROW_MAX) return { ok: false, why: 'many' };
  return codes.some((code) => code.length > CODE_MAX) ? { ok: false, why: 'long' } : { ok: true, codes };
}

/** The number after the greatest one that is there: `P-0009` gives `P-0010`; with none, `P-0001`. */
export function nextCode(codes: readonly string[], start = 'P-0001'): string {
  let best: { head: string; number: number; width: number } | null = null;
  for (const code of codes) {
    const found = DIGITS.exec(code.trim());
    if (found === null || (found[2] as string).length > 15) continue;
    const number = Number(found[2]);
    if (best === null || number > best.number) best = { head: found[1] as string, number, width: (found[2] as string).length };
  }
  return best === null ? start : `${best.head}${String(best.number + 1).padStart(best.width, '0')}`;
}
