/**
 * WHAT EVERY ACTION OF THE LEDGER SHARES.
 *
 * A call is one action over one or more lines. The answer is rows to write,
 * amounts decided, lines refused and things staff are told — built up here,
 * with the figures of a line read at the finest scale any of them was handed
 * in, so nothing is rounded on the way through.
 */

import type { PlannedRow, PostingInput, PostingLine, PostingNote, PostingOutput, PostingReason } from '@adminium/add-on-contracts';

import { fromUnits, toUnits } from '../units.ts';

export type Scalar = string | number | boolean | null;
export type Row = Readonly<Record<string, Scalar>>;

/** Yes, as each database says it. */
export const yes = (value: unknown): boolean => value === true || value === 1 || value === '1' || value === 'true' || value === 't';
/** A value as text, or null for nothing. */
export const textOf = (value: unknown): string | null => (value === null || value === undefined || value === '' ? null : String(value));
/** A whole number, or null. */
export function wholeOf(value: unknown): number | null {
  const text = textOf(value);
  return text === null || !/^-?\d+(\.0+)?$/.test(text) ? null : Number.parseInt(text, 10);
}
export const same = (a: unknown, b: unknown): boolean => a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);

/** The decimals of a figure written as text. */
const decimals = (value: unknown): number => (typeof value === 'string' || typeof value === 'number' ? (String(value).split('.')[1] ?? '').length : 0);
/** The scale a call's money is worked at: the finest any figure came in, two at the least, six at the most. */
export function scaleOf(...figures: unknown[]): number {
  return Math.min(6, Math.max(2, ...figures.map(decimals)));
}

/**
 * An amount as an answer writes it: at the scale it was worked at, less the
 * noughts past the cents. One database hands a balance over as `62.0000` and
 * another as `62`; what is left on a card is told as `2.00` on both.
 */
export function amountText(units: bigint, scale: number): string {
  const text = fromUnits(units, scale);
  const trimmed = scale > 2 ? text.replace(/0+$/, '') : text;
  const [whole, fraction = ''] = trimmed.split('.');
  return `${whole!}.${fraction.padEnd(2, '0')}`;
}

/** A line of an action that asks for a proof, as Adminium 0.4.17 hands it over: `known` where whoever saves reads the person's details anyway. The contract's published types do not name it yet. */
export type ProofLine = PostingLine & { known?: true };
/** What was found of each proof that was looked at: a right one is no try, whatever is refused after. Not in the published types yet either. */
export type ProvedOutput = PostingOutput & { proofs?: { line: string; right: boolean }[] };

/** The answer of one call, as it is built. */
export class Answer {
  readonly rows: PlannedRow[] = [];
  readonly decides: NonNullable<PostingOutput['decides']> = [];
  readonly refusals: NonNullable<PostingOutput['refusals']> = [];
  readonly notes: NonNullable<PostingOutput['notes']> = [];
  readonly proofs: NonNullable<ProvedOutput['proofs']> = [];

  /** `label` names the row for the rest of this answer: a later row points at it with `{ '@row': label }` in a link. */
  insert(table: string, line: string, values: Record<string, Scalar | { '@row': string }>, label?: string): void {
    // Nothing is said of a column that holds nothing: the database's own default stands.
    this.rows.push({ op: 'insert', table, ...(label === undefined ? {} : { label }), line, values: Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as never });
  }
  update(table: string, line: string, id: Scalar, set: Record<string, Scalar>): void {
    this.rows.push({ op: 'update', table, line, key: { id: id as string | number }, set });
  }
  /** The same, written into the change this answer makes to that row already, where it makes one: a row is changed once. */
  also(table: string, line: string, id: Scalar, set: Record<string, Scalar>): void {
    const at = this.rows.findIndex((row) => row.op === 'update' && row.table === table && same(row.key['id'], id));
    const there = this.rows[at];
    if (there?.op === 'update') this.rows[at] = { ...there, set: { ...there.set, ...set } };
    else this.update(table, line, id, set);
  }
  decide(line: string, input: string, value: string): void {
    this.decides.push({ line, input, value });
  }
  refuse(line: string, reason: PostingReason, left?: string): void {
    this.refusals.push({ line, reason, ...(left === undefined ? {} : { left }) });
  }
  note(line: string, note: PostingNote): void {
    this.notes.push({ line, note });
  }
  /** Said whenever a proof was looked at, and before any reason to refuse: Adminium counts the wrong ones. */
  proved(line: string, right: boolean): void {
    this.proofs.push({ line, right });
  }
  /** As the contract carries it: a list that is empty is left out. */
  out(phase: PostingInput['phase']): ProvedOutput {
    return {
      rows: this.rows,
      ...(this.decides.length === 0 ? {} : { decides: this.decides }),
      // A reverse refuses nothing: what was written is always given back.
      ...(this.refusals.length === 0 || phase === 'reverse' ? {} : { refusals: this.refusals }),
      ...(this.notes.length === 0 ? {} : { notes: this.notes }),
      ...(this.proofs.length === 0 ? {} : { proofs: this.proofs }),
    };
  }
}

/** What a ledger row keeps of the label the host gave it: a longer one is cut, never a reason to refuse a payment. */
const LABEL_MAX = 80;

/** The row that acted: the line's own under a link, else the source — with the label the host mapped, and the moment. */
export function actedBy(input: PostingInput, line: PostingLine): { source_table: string; source_row: string; source_label: string | null; at: string } {
  return { source_table: line.lineTable === '' ? input.source.table : line.lineTable, source_row: line.line === '' ? input.source.row : line.line, source_label: textOf(line.inputs['label'])?.slice(0, LABEL_MAX) ?? null, at: input.now };
}

/** This add-on's own tables, as a row that acted is written down. */
const OWN = 'offers:';
/**
 * How a row of a card's ledger stands in the books (`books_way`). A row an
 * app's order, payment or refund made is the app's to book. What was done on
 * this add-on's own pages is said here: the money it was paid with, a
 * correction, or a card that ended with something on it. Left empty where
 * nobody can say, which is only so for rows older than this column.
 */
export const wayOf = (source: unknown, own: string | null): string | null => (textOf(source)?.startsWith(OWN) === true ? own : 'app');
/**
 * Whose row it is when value is written off, or a write-off is set right:
 * this add-on's, whoever asked for it. The books take a row that names an app
 * for that app's, and would look for it in days that never had it. What was
 * asked stands beside it, in the row that names the app.
 */
export const endedBy = (card: unknown): { source_table: string; source_row: string; books_way: string } => ({ source_table: `${OWN}gift_cards`, source_row: String(card), books_way: 'ended' });
/** What was typed as the way of paying; whatever is not cash or a card is another way, and so is nothing at all. */
export const paidWith = (typed: unknown): string => (typed === 'cash' || typed === 'card' ? typed : 'other');

/**
 * The kind of a row that takes back a part of what was written off when a
 * card was closed, because the money it stood for goes back to the buyer. It
 * comes with the row that takes that money off, so the card holds nothing
 * more for it, and what is owed on cards goes down once.
 */
export const WRITE_OFF = 'write_off';

/** A read's rows. */
export const read = (input: PostingInput, name: string): Row[] => (input.reads[name] ?? []) as Row[];
/** What this round has written to a table so far. */
export const written = (input: PostingInput, table: string): Row[] => (input.written[table] ?? []) as Row[];

/**
 * A card's balance as the call goes: what its row holds, then what each line
 * before this one took or gave. Two lines of one call naming one card are
 * planned in order, each from the balance the one before left.
 */
export class Balances {
  private readonly now = new Map<string, bigint>();
  private readonly cards: readonly Row[];
  readonly scale: number;
  /** Cards this call has made active: a second line that loads one of them is a top-up. */
  readonly activated = new Set<string>();
  constructor(cards: readonly Row[], scale: number) {
    this.cards = cards;
    this.scale = scale;
  }
  card(id: unknown): Row | undefined {
    return this.cards.find((card) => same(card['id'], id));
  }
  of(id: unknown): bigint {
    return this.now.get(String(id)) ?? toUnits(this.card(id)?.['balance'], this.scale) ?? 0n;
  }
  /** Takes `taken` from the card (a negative figure gives to it) and answers what it then holds. */
  move(id: unknown, taken: bigint): bigint {
    const after = this.of(id) - taken;
    this.now.set(String(id), after);
    return after;
  }
  text(amount: bigint): string {
    return amountText(amount, this.scale);
  }
}

/**
 * What was written to a card's ledger in this round, taken back: for each row
 * the opposite one. Where the card no longer holds what would be taken off
 * it, what it holds is taken and staff are told to check — a card never goes
 * below nothing, and a reverse is never refused.
 *
 * A payment that has had some of its money back already (`given`: every row
 * written against one of these) gives back the rest, not the whole of it
 * again. And the row that takes a refund back is written against the payment
 * the refund was for, so that payment's rows always add up to what it still
 * holds of the card's money.
 *
 * A refund taken back after its payment was undone takes nothing: in either
 * order — the refund first, or the payment first — the card ends with all the
 * payment took.
 *
 * `gone`: what of the money a card no longer holds was written off when the
 * card was closed. It is told what is missing, writes what sets that right,
 * and answers how much it was: nobody has to look for that much.
 *
 * `given` is the read of that name; a recall hands over the card's whole
 * history, for what it wrote is written against by others too.
 */
export function reverseCardRows(input: PostingInput, answer: Answer, kind: string, rows: readonly Row[] = written(input, 'card_ledger'), gone?: (row: Row, balances: Balances, missing: bigint) => bigint, given: readonly Row[] = read(input, 'given')): void {
  const cards = read(input, 'card');
  const scale = scaleOf(...[...rows, ...given, ...read(input, 'closings'), ...read(input, 'reopened')].flatMap((row) => [row['taken'], row['value']]), ...cards.map((card) => card['balance']));
  const balances = new Balances(cards, scale);
  /** The payments a refund of this round went back from (the refund action reads them; a payment's own reverse reads none). */
  const spends = read(input, 'spend');
  const named = (row: Row): string | null => (textOf(row['source_row']) !== null && input.lines.some((one) => one.line === String(row['source_row'])) ? String(row['source_row']) : null);
  /** The line a row was written for: a write-off names its card, and is the line's whose row stands next to it. */
  const lineOf = (row: Row): string => {
    const near = named(row) === null ? rows.filter((one) => same(one['card_id'], row['card_id']) && named(one) !== null).sort((a, b) => Math.abs(Number(a['id']) - Number(row['id'])) - Math.abs(Number(b['id']) - Number(row['id'])) || Number(b['id']) - Number(a['id']))[0] : row;
    return (near === undefined ? null : named(near)) ?? input.lines[0]?.line ?? '';
  };
  for (const row of rows) {
    const wrote = toUnits(row['taken'], scale) ?? 0n;
    // Money given back from a payment that has been undone since: undoing the payment gave the card the rest of
    // what it took, so all of it is back on the card already. Taking this part off again would leave the card short.
    const from = wrote < 0n ? spends.find((spend) => same(spend['id'], row['against_id'])) : undefined;
    if (from !== undefined && given.some((one) => same(one['against_id'], from['id']) && same(one['source_table'], from['source_table']) && same(one['source_row'], from['source_row']) && (toUnits(one['taken'], scale) ?? 0n) <= 0n)) continue;
    // What the card has had back against this row since, or has had taken again.
    const since = given.filter((one) => same(one['against_id'], row['id'])).reduce((total, one) => total + (toUnits(one['taken'], scale) ?? 0n), 0n);
    const still = wrote + since;
    // Only what is still out is undone: never past nothing, and never the other way.
    const taken = wrote > 0n ? (still < 0n ? 0n : still > wrote ? wrote : still) : wrote < 0n ? (still > 0n ? 0n : still < wrote ? wrote : still) : 0n;
    const line = lineOf(row);
    if (taken === 0n) {
      // Nothing of it is out any more. Where a later answer has to know that it was taken back all the same, a row of
      // nothing says so: a payment whose money had all gone back, and a closing whose write-off was used up.
      if (wrote > 0n && since < 0n && ['spend', 'void', 'expire'].includes(String(row['kind'])) && !given.some((one) => same(one['against_id'], row['id']) && textOf(one['kind']) !== WRITE_OFF && same(one['source_table'], row['source_table']) && same(one['source_row'], row['source_row']))) {
        const { card_id, id } = row;
        const nothing = balances.text(0n);
        answer.insert('card_ledger', line, { card_id: card_id ?? null, kind, taken: nothing, value: nothing, balance_after: balances.text(balances.of(card_id)), against_id: id ?? null, source_table: textOf(row['source_table']) ?? input.source.table, source_row: textOf(row['source_row']) ?? input.source.row, books_way: textOf(row['books_way']) ?? wayOf(textOf(row['source_table']) ?? input.source.table, null), at: input.now });
      }
      continue;
    }
    // Giving back what was taken is always possible; taking back what was given stops at what is there.
    const there = balances.card(row['card_id']) === undefined ? null : balances.of(row['card_id']);
    // A card brought in below nothing has nothing to take, and is never given money for it.
    const held = there !== null && there < 0n ? 0n : there;
    const back = taken < 0n && held !== null && -taken > held ? -held : taken;
    const off = back === taken || gone === undefined ? 0n : gone(row, balances, back - taken);
    if (back - off !== taken) answer.note(line, 'to-check');
    // All of it had been written off, and is said by now.
    if (back === 0n && off > 0n) continue;
    const value = back < 0n ? -back : back;
    answer.insert('card_ledger', line, {
      card_id: row['card_id'] ?? null,
      // What only sets a write-off right is called that both ways.
      kind: textOf(row['kind']) === WRITE_OFF ? WRITE_OFF : kind,
      taken: amountText(-back, scale),
      value: amountText(value, scale),
      balance_after: balances.text(balances.move(row['card_id'], -back)),
      against_id: row['against_id'] ?? row['id'] ?? null,
      source_table: textOf(row['source_table']) ?? input.source.table,
      source_row: textOf(row['source_row']) ?? input.source.row,
      source_label: textOf(row['source_label']),
      books_way: textOf(row['books_way']) ?? wayOf(textOf(row['source_table']) ?? input.source.table, null),
      // One that an earlier release wrote in the name of the app too.
      ...(textOf(row['books_way']) === 'ended' ? endedBy(row['card_id']) : {}),
      at: input.now,
    });
  }
}
