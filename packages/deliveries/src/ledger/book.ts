/**
 * What the ledger's code works with: the rows it was handed, read once, and
 * the answer it puts together. No clock and no guess: the moment is `now`.
 */
import type { PlannedRow, PostingInput, PostingLine, PostingOutput, PostingScalar } from '@adminium/add-on-contracts';

export type Read = Record<string, PostingScalar | null>;
export type Values = Record<string, PostingScalar | null>;

const TRUE = new Set<unknown>([true, 1, '1', 'true', 't']);
/** A yes as any database hands it over. */
export const isYes = (value: unknown): boolean => TRUE.has(value);
export const same = (a: unknown, b: unknown): boolean => String(a ?? '') === String(b ?? '');

/** A text of the app's, without the space around it and no longer than its column; empty is null. */
export function words(value: unknown, most: number): string | null {
  if (value === null || value === undefined || typeof value === 'object') return null;
  const said = String(value).trim();
  // By whole characters: half of one is no text a database takes.
  const cut = [...said].slice(0, most).join('').trim();
  return cut === '' ? null : cut;
}
/** Two or three letters that stand for a country, a currency. */
export function letters(value: unknown, count: number): string | null {
  const said = words(value, 64)?.toUpperCase() ?? '';
  return said.length === count && /^[A-Z]+$/.test(said) ? said : null;
}
/** An amount above nought, as text; anything else is none. */
export function amount(value: unknown): string | null {
  const said = words(value, 32);
  return said !== null && /^\d{1,11}(\.\d+)?$/.test(said) && Number(said) > 0 ? said : null;
}
export function day(value: unknown): string | null {
  const said = words(value, 32)?.slice(0, 10) ?? '';
  return /^\d{4}-\d{2}-\d{2}$/.test(said) ? said : null;
}

export class Book {
  readonly input: PostingInput;
  readonly rows: PlannedRow[] = [];
  readonly notes: NonNullable<PostingOutput['notes']> = [];
  constructor(input: PostingInput) {
    this.input = input;
  }
  read(name: string): Read[] {
    return this.input.reads[name] ?? [];
  }
  one(name: string, id: unknown): Read | undefined {
    return id === null || id === undefined || id === '' ? undefined : this.read(name).find((row) => same(row['id'], id));
  }
  insert(line: PostingLine, table: string, values: Values): void {
    this.rows.push({ op: 'insert', table, line: line.line, values });
  }
  update(line: PostingLine, table: string, row: Read, set: Values): void {
    const id = row['id'];
    if (id === null || id === undefined) return;
    this.rows.push({ op: 'update', table, line: line.line, key: { id }, set });
  }
  check(line: PostingLine): void {
    this.notes.push({ line: line.line, note: 'to-check' });
  }
  output(): PostingOutput {
    return { rows: this.rows, ...(this.notes.length === 0 ? {} : { notes: this.notes }) };
  }
}

/**
 * The code never stands in the way of the shop's own save. Adminium lets an
 * order through when it cannot ASK the add-on; an add-on that throws stops it.
 * So whatever goes wrong in here is answered with as little as can be: what
 * `instead` makes, or nothing, and a note that it is to be looked at.
 */
export function safely(input: PostingInput, work: (book: Book) => void, instead?: (book: Book) => void): PostingOutput {
  for (const attempt of [work, instead]) {
    if (attempt === undefined) continue;
    const book = new Book(input);
    try {
      if (attempt === instead) for (const line of input.lines) book.check(line);
      attempt(book);
      return book.output();
    } catch {
      // The next one, which needs less.
    }
  }
  return { rows: [], notes: input.phase === 'reverse' ? [] : input.lines.map((line) => ({ line: line.line, note: 'to-check' as const })) };
}
