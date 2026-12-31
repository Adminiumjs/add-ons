/**
 * An invoice's figures by tax rate, and what a credit note takes back of them.
 *
 * ── THE PAPER AND THE BOOKS SAY ONE AND THE SAME ───────────────────────────
 *
 * Adminium's books divide a credit note over the tax rates of its invoice by a
 * law of their own (`books/takings/credits.ts` there). This file is the same
 * law, to the coin: a note without a rate takes its amount back as the invoice
 * is divided, a note with one takes it back of that rate, and the last note
 * takes all that is left. The contract holds the two against each other.
 *
 * Whole minor units throughout, so nothing is rounded but where the law says.
 */
import { productText, sumText } from './shape-money.ts';
import type { StoredLine } from './subject.ts';

/** What an invoice charges at one rate, or without tax. */
export interface TaxPart {
  /** `sales.<basis points>`, `exempt` or `reverse-charge`. */
  readonly line: string;
  readonly net: number;
  readonly tax: number;
}

/** A credit note on the invoice, in the order they were written. */
export interface CreditTaken {
  readonly number: string;
  /** `YYYY-MM-DD`. */
  readonly day: string;
  readonly amount: number;
  /** The one rate it takes back, in basis points; `null`: as the invoice is divided. */
  readonly rate: number | null;
}

/** Decimal text as whole minor units. */
const minorOf = (value: string | null, scale: number): number => Number(sumText([value ?? '0'], scale).replace('.', '')) + 0;

/** A part of an amount: `amount × part / whole`, rounded once, half away from zero. */
function share(amount: number, part: number, whole: number): number {
  if (whole === 0) return 0;
  const sign = Math.sign(amount) * Math.sign(part) * Math.sign(whole);
  const by = BigInt(Math.abs(whole));
  const done = Number((BigInt(Math.abs(amount)) * BigInt(Math.abs(part)) * 2n + by) / (by * 2n));
  return done === 0 ? 0 : sign * done;
}

/** The tax of a net amount at a rate in basis points, rounded once. */
export const taxAt = (net: string, basisPoints: number, scale: number): string => productText(net, `${basisPoints < 0 ? '-' : ''}${String(Math.abs(basisPoints)).padStart(5, '0').replace(/(\d{4})$/, '.$1')}`, scale);

/**
 * The tax of each rate where it is worked out once for each, by the rate in
 * basis points. A rate with a third decimal is only known here to two, which
 * moves up to half a coin in every hundred: the invoice's stored tax is what
 * stands, so the rate with the most tax takes the difference.
 */
export function taxesByRate(lines: readonly StoredLine[], tax: string, scale: number): ReadonlyMap<number, string> {
  const nets = new Map<number, string[]>();
  for (const line of lines) if (line.exemptReason === '' && line.taxRate !== null) nets.set(line.taxRate, [...(nets.get(line.taxRate) ?? []), line.amount ?? '0']);
  const out = new Map([...nets].map(([rate, amounts]) => [rate, taxAt(sumText(amounts, scale), rate, scale)]));
  const most = [...out].sort(([, a], [, b]) => minorOf(b, scale) - minorOf(a, scale))[0];
  const off = minorOf(tax, scale) - [...out.values()].reduce((sum, one) => sum + minorOf(one, scale), 0);
  const unsaid = Math.ceil([...nets.values()].flat().reduce((sum, amount) => sum + Math.abs(minorOf(amount, scale)), 0) / 20_000);
  if (most !== undefined && off !== 0 && Math.abs(off) <= lines.length + unsaid) out.set(most[0], sumText([tax, ...[...out].filter(([rate]) => rate !== most[0]).map(([, one]) => `-${one}`)], scale));
  return out;
}

/** Where a sale without tax belongs. A rate of 0 % that a law names is a rate and no exemption. */
const without = (note: string): string => (/reverse/i.test(note) ? 'reverse-charge' : /zero-rate/i.test(note) ? 'sales.0' : 'exempt');

/** An invoice's figures by rate, in the books' order; `null` where its lines do not come to its own figures. */
export function partsOf(invoice: { lines: readonly StoredLine[]; subtotal: string; tax: string; taxNote: string; byRate: boolean; scale: number }): TaxPart[] | null {
  const { lines, taxNote: note, byRate, scale } = invoice;
  const [net, tax] = [minorOf(invoice.subtotal, scale), minorOf(invoice.tax, scale)];
  const whole = note !== '' && tax === 0;
  const parts = new Map<string, { net: number; tax: number }>();
  const add = (line: string, n: number, t: number): void => {
    const before = parts.get(line) ?? { net: 0, tax: 0 };
    parts.set(line, { net: before.net + n, tax: before.tax + t });
  };
  for (const line of lines) {
    const taxed = whole || (byRate && line.exemptReason !== '') ? 0 : minorOf(line.tax, scale);
    const rate = line.taxRate ?? 0;
    const out = whole || (taxed === 0 && (line.exemptReason !== '' || (rate === 0 && note !== '')));
    add(out ? without(note === '' ? line.exemptReason : note) : `sales.${String(rate)}`, minorOf(line.amount, scale), byRate ? 0 : taxed);
  }
  if (byRate && !whole) for (const [rate, one] of taxesByRate(lines, invoice.tax, scale)) add(`sales.${String(rate)}`, 0, minorOf(one, scale));
  const sum = (of: 'net' | 'tax'): number => [...parts.values()].reduce((all, one) => all + one[of], 0);
  // Tax worked out on the whole and tax worked out line by line may differ by a coin a line, never by more.
  const most = [...parts].filter(([line]) => line.startsWith('sales.')).sort(([, a], [, b]) => b.tax - a.tax)[0];
  if (sum('tax') !== tax && most !== undefined && Math.abs(tax - sum('tax')) <= lines.length) add(most[0], 0, tax - sum('tax'));
  if (sum('tax') !== tax || sum('net') !== net) return null;
  return [...parts]
    .filter(([, one]) => one.net !== 0 || one.tax !== 0)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([line, one]) => ({ line, ...one }));
}

const gross = (parts: readonly TaxPart[]): number => parts.reduce((sum, one) => sum + one.net + one.tax, 0);

/** Each rate's part between two amounts of a whole, both counted from its start. */
function between(parts: readonly TaxPart[], whole: number, from: number, to: number): TaxPart[] {
  const upTo = (of: TaxPart, amount: number): { net: number; tax: number } => {
    const tax = share(of.tax, amount, whole);
    return { net: share(of.net + of.tax, amount, whole) - tax, tax };
  };
  const out = parts.map((one) => {
    const [a, b] = [upTo(one, to), upTo(one, from)];
    return { line: one.line, net: a.net - b.net, tax: a.tax - b.tax };
  });
  // Rounding each rate by itself may leave a coin: the largest takes it.
  const largest = [...out].sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
  if (largest !== undefined) largest.net += to - from - gross(out);
  return out;
}

const plus = (parts: readonly TaxPart[], others: readonly TaxPart[], sign: 1 | -1): TaxPart[] =>
  parts.map((one, n) => ({ line: one.line, net: one.net + sign * others[n]!.net, tax: one.tax + sign * others[n]!.tax }));

/**
 * What a credit note takes back by the app's own figures, each part in minor
 * units with its rate in basis points: taken as they are, once they come to the
 * note and each tax to its rate (`wrongIn`). A part of nothing is none, and one without a tax and a rate is of what
 * the invoice charged without tax. Null: the app says none.
 */
export function ownParts(said: readonly { net: number; tax: number; rate: number | null }[]): TaxPart[] | null {
  const parts = said.filter((one) => one.net !== 0 || one.tax !== 0).map(({ net, tax, rate }) => ({ line: tax === 0 && (rate ?? 0) === 0 ? 'exempt' : `sales.${String(rate ?? 0)}`, net, tax }));
  return parts.length === 0 ? null : parts;
}

/**
 * What is wrong with an app's own figures, or nothing: they come to the amount
 * of the note, and each tax to its rate but for the coins of rounding, one for
 * every line of the invoice at that rate and one for every other note on it
 * (`others`; one where the app hands over none). A rate comes in hundredths
 * of a per cent, so the third place of one such as 8.875 % is allowed for.
 */
export function wrongIn(parts: readonly TaxPart[], note: { amount: number | null; untaxed: boolean; lineRates: readonly (number | null)[]; others: number | null }): ('total' | 'tax')[] {
  const wrong: ('total' | 'tax')[] = [];
  if (note.amount === null || gross(parts) !== note.amount) wrong.push('total');
  const follows = ({ line, net, tax }: TaxPart): boolean => {
    const rate = line.startsWith('sales.') && !note.untaxed ? Number(line.slice('sales.'.length)) : 0;
    if (rate === 0) return tax === 0;
    const coins = Math.max(1, note.lineRates.filter((one) => one === null || one === rate).length) + (note.others ?? 1);
    return Math.abs(tax * 10_000 - net * rate) <= coins * 10_000 + Math.abs(net) / 2;
  };
  if (!parts.every(follows)) wrong.push('tax');
  return wrong;
}

/** In the order they count: by their day, then by their number. */
export const inOrder = (notes: readonly CreditTaken[]): CreditTaken[] =>
  [...notes].sort((a, b) => (a.day === b.day ? a.number.localeCompare(b.number, 'en', { numeric: true }) : a.day < b.day ? -1 : 1));

/** What the last of these notes takes back, by rate, after all before it. `parts`: the invoice's own. */
export function takenBack(parts: readonly TaxPart[], notes: readonly CreditTaken[]): TaxPart[] {
  // The invoice as the last note of one rate left it, and what notes of no rate took of that since.
  let base = [...parts];
  let whole = gross(parts);
  let before = 0;
  let left = base;
  let took: TaxPart[] = [];
  for (const note of notes) {
    if (note.rate === null) {
      took = between(base, whole, before, before + note.amount);
      before += note.amount;
      left = plus(left, took, -1);
      continue;
    }
    const names = [`sales.${String(note.rate)}`, ...(note.rate === 0 ? ['exempt', 'reverse-charge'] : [])];
    const only = (of: boolean): TaxPart[] => left.map((one) => (names.includes(one.line) === of ? one : { line: one.line, net: 0, tax: 0 }));
    const [mine, others] = [only(true), only(false)];
    // More than there is of the rate: the rest is of what else there is.
    const most = Math.min(note.amount, Math.max(gross(mine), 0));
    took = plus(between(mine, gross(mine), 0, most), between(others, gross(others), 0, note.amount - most), 1);
    left = plus(left, took, -1);
    [base, whole, before] = [left, gross(left), 0];
  }
  return took.filter((one) => one.net !== 0 || one.tax !== 0);
}
