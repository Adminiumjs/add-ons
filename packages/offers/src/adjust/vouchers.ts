/**
 * VOUCHERS AND PACKS.
 *
 * A voucher for a thing — one candle, one night — and a pack of uses come
 * first: each takes the dearest matching unit that still has something left.
 * Vouchers for a thing go in the order typed; packs the one that ENDS SOONER
 * first: by their last day, then the fewer uses left,
 * then the order typed — an app may name every pack a member holds and Offers
 * picks. A later pack covers only what the earlier ones left, and one left
 * with nothing to cover is simply not used. A pack also covers a line that
 * has no price (a lesson a membership's credit opens): it takes a use and
 * takes nothing off. A unit something else already brought to nothing is no
 * use of a pack. A voucher worth an amount or a percent comes after the offers,
 * on the whole order.
 */

import type { AdjustInput } from '@adminium/add-on-contracts';

import { placesOf } from '../places.ts';
import { fromUnits, percentOf, toUnits } from '../units.ts';
import { goodsLeft, keyOf, runsOf, take, takeUnits, takeUses, textOf, wholeOf, yes, type Line, type Question, type Refused, type Row, type Run, type Source, type Standing, type TypedVoucher } from './standing.ts';
import { voucherName } from './names.ts';
import { split } from './split.ts';

const sourceOf = (voucher: TypedVoucher): Source => {
  const worth = textOf(voucher.row['worth']) ?? 'amount';
  return { kind: worth === 'pack' ? 'pack' : 'voucher', offer: null, code: null, voucher: voucher.id, typed: true, name: voucherName({ worth, sold: yes(voucher.row['sold']), name: textOf(voucher.row['public_name']) ?? '' }) };
};

/** Whether a line sells what a voucher or a target names. */
export function sells(line: Line, what: string | null, table: string, row: string): boolean {
  return line.what.some((entry) => entry.as === what && entry.table === table && keyOf(entry.row) === row);
}

/** Whether a line is at one of the places a pack is good at: a tag of the line names it. No places: every line is. */
const isAt = (line: Line, places: readonly string[] | null): boolean => places === null || line.what.some((entry) => entry.as === 'tag' && places.includes(keyOf(entry.row)));

/** The units of the order's own held use of a voucher: its own, and not counted against it. */
function ownUnits(input: AdjustInput, id: string): number {
  return ((input.held?.['redemptions'] ?? []) as Row[]).filter((row) => keyOf(row['voucher_id']) === id).reduce((total, row) => total + (wholeOf(row['uses']) ?? 1), 0);
}

const isPack = (voucher: TypedVoucher): boolean => textOf(voucher.row['worth']) === 'pack';
/** A pack's last day, as text that sorts; a pack with none ends last. */
const lastDayOf = (voucher: TypedVoucher): string => (textOf(voucher.row['expires_on']) ?? '9999-12-31').slice(0, 10);
const leftOf = (voucher: TypedVoucher): number => wholeOf(voucher.row['uses_left']) ?? wholeOf(voucher.row['uses_total']) ?? 1;

/**
 * The order vouchers for a thing and packs are used in: each voucher for a
 * thing where it was typed, and the packs, in the places packs were typed, the
 * one that ends sooner first.
 */
export function inUseOrder(vouchers: readonly TypedVoucher[]): TypedVoucher[] {
  const packs = vouchers
    .map((voucher, at) => ({ voucher, at }))
    .filter((one) => isPack(one.voucher))
    .sort((a, b) => (lastDayOf(a.voucher) < lastDayOf(b.voucher) ? -1 : lastDayOf(a.voucher) > lastDayOf(b.voucher) ? 1 : leftOf(a.voucher) - leftOf(b.voucher) || a.at - b.at))
    .map((one) => one.voucher);
  return vouchers.map((voucher) => (isPack(voucher) ? packs.shift()! : voucher));
}

/**
 * A voucher for a thing covers `units` units, a pack as many units as the
 * lines ask for and it has left — the dearest first, each taken from its own
 * line. A voucher for a thing never takes a unit that has nothing left; a
 * pack does, for a use. Nothing it names in the basket, or nothing at a
 * place it is good at: it is not for these items.
 */
export function things(question: Question, standing: Standing, typed: readonly TypedVoucher[]): Refused[] {
  const refused: Refused[] = [];
  // A line with no price has no value to bring down, so its uses are counted here: a unit one pack took, no other takes.
  const usedUnpriced = new Map<number, number>();
  const unpriced = (at: number): boolean => question.lines[at]!.amount === 0n;
  for (const voucher of inUseOrder(typed)) {
    const worth = textOf(voucher.row['worth']);
    if (worth !== 'thing' && worth !== 'pack') continue;
    const [what, table, row] = [textOf(voucher.row['what']), textOf(voucher.row['source_table']) ?? '', textOf(voucher.row['source_row']) ?? ''];
    const places = placesOf(voucher.row['only_at']);
    const matching = question.lines.filter((line) => line.goods && sells(line, what, table, row) && isAt(line, places));
    if (matching.length === 0) {
      refused.push({ typed: voucher.typed, reason: 'not-for-these-items' });
      continue;
    }
    // An order priced again for a return had its uses already: a pack covers what is kept, whatever it has left by now.
    const most = worth === 'pack' ? (question.earned ? Number.MAX_SAFE_INTEGER : (wholeOf(voucher.row['uses_left']) ?? wholeOf(voucher.row['uses_total']) ?? 1) + ownUnits(question.input, voucher.id)) : Math.max(1, wholeOf(voucher.row['units']) ?? 1);
    // The dearest unit first; of two as dear, the one on the earlier line. A voucher for a thing is never spent on nothing.
    const runs = matching.flatMap((line) => runsOf(standing, line.at).map((run, index) => ({ at: line.at, index, run }))).filter((one) => one.run.value > 0n);
    runs.sort((a, b) => (a.run.value === b.run.value ? a.at - b.at || a.index - b.index : a.run.value > b.run.value ? -1 : 1));
    const change = new Map<number, Run[]>();
    let covered = 0;
    for (const one of runs) {
      if (covered >= most) break;
      const count = Math.min(one.run.count, most - covered);
      covered += count;
      const after = change.get(one.at) ?? runsOf(standing, one.at).map((run) => ({ ...run }));
      // So many units of the run to nothing; the rest as they stood.
      const at = after.findIndex((run) => run.value === one.run.value && run.count >= count);
      after.splice(at, 1, { value: one.run.value, count: after[at]!.count - count }, { value: 0n, count });
      change.set(one.at, after);
    }
    // Then a pack's lines with no price (after the priced ones), each unit a use not taken yet.
    const uses = new Map<number, number>();
    if (worth === 'pack') {
      for (const line of matching) {
        if (covered >= most || !unpriced(line.at)) continue;
        const count = Math.min(line.units - (usedUnpriced.get(line.at) ?? 0), most - covered);
        if (count <= 0) continue;
        covered += count;
        uses.set(line.at, count);
        usedUnpriced.set(line.at, (usedUnpriced.get(line.at) ?? 0) + count);
      }
    }
    if (covered === 0) continue;
    const source = sourceOf(voucher);
    const taken = change.size === 0 ? null : takeUnits(standing, source, change, worth === 'pack' ? covered : undefined);
    if (uses.size === 0) continue;
    // Its uses on lines with no price are said on those lines too, for nothing off.
    if (taken === null) takeUses(standing, source, [...uses.keys()], covered);
    else for (const at of uses.keys()) taken.shares.set(at, 0n);
  }
  return refused;
}

/** The least an order has to come to for a voucher that asks for one; null where it asks for none. */
export function leastSpend(question: Question, voucher: TypedVoucher): bigint | null {
  const asked = toUnits(voucher.row['min_spend'], question.scale);
  // "Only with something else": anything more than nothing, in whatever a currency counts by.
  if (yes(voucher.row['not_alone']) && (asked === null || asked <= 0n)) return 1n;
  return asked === null || asked <= 0n ? null : asked;
}

/** The refusal of a voucher whose least spend is not reached, with the amount it asks for. */
export const underLeast = (question: Question, voucher: TypedVoucher, asked: bigint): Refused => ({ typed: voucher.typed, reason: 'needs-minimum', params: { amount: fromUnits(asked, question.scale) } });

/**
 * A voucher for a thing that asks for something else to be paid for, on an
 * order where nothing else is: the last such voucher typed, with what it asks
 * for. Judged at the very end, on what the goods come to once every reduction
 * is off them, the thing itself among them. A coffee alone is no order.
 */
export function shortOf(question: Question, standing: Standing, vouchers: readonly TypedVoucher[]): { voucher: TypedVoucher; asked: bigint } | null {
  const left = goodsLeft(question, standing);
  for (const voucher of [...vouchers].reverse()) {
    if (textOf(voucher.row['worth']) !== 'thing' || !standing.taken.some((one) => one.source.voucher === voucher.id)) continue;
    const asked = leastSpend(question, voucher);
    if (asked !== null && left < asked) return { voucher, asked };
  }
  return null;
}

/**
 * A voucher worth an amount or a percent, in the order typed, on everything
 * the goods have left. One that asks for a least spend is judged on the goods
 * as they stand when its turn comes, before it takes anything itself.
 */
export function values(question: Question, standing: Standing, vouchers: readonly TypedVoucher[]): Refused[] {
  const refused: Refused[] = [];
  for (const voucher of vouchers) {
    const worth = textOf(voucher.row['worth']);
    if (worth !== 'amount' && worth !== 'percent') continue;
    const asked = leastSpend(question, voucher);
    if (asked !== null && goodsLeft(question, standing) < asked) {
      refused.push(underLeast(question, voucher, asked));
      continue;
    }
    const goods = question.lines.filter((line) => line.goods);
    const left = goods.map((line) => standing.left[line.at]!);
    const total = worth === 'percent' ? percentOf(goodsLeft(question, standing), voucher.row['value']) : (toUnits(voucher.row['value'], question.scale) ?? 0n);
    const shares = split(total, left);
    take(standing, sourceOf(voucher), new Map(goods.map((line, at) => [line.at, shares[at]!])));
  }
  return refused;
}
