/**
 * THE NUMBER OF ONE PIECE, as the books keep it: letters large, no spaces and
 * no dashes, so that a scan and a typed number are the same number.
 */
export const NUMBER_MAX = 60;
/** A code as the books keep it: letters large, no dashes, no spaces. */
export const codeOf = (typed: string): string => typed.toUpperCase().replace(/[\s-]+/g, '');
export const numberOf = (typed: string): string => codeOf(typed).slice(0, NUMBER_MAX);

/** Several numbers typed or pasted at once, one to a line or with commas between, each named once. */
export function numbersIn(typed: string): string[] {
  return [...new Set(typed.split(/[\n\r,;\t]+/).map(numberOf).filter((number) => number !== ''))];
}
