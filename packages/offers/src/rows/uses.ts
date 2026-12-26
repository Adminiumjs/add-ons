/**
 * USES: of an offer, a code, a voucher, a pack.
 *
 * Where an order is posted, Adminium hands over what its price question
 * used, and each use becomes a row: held while the order is only reserved,
 * counted once it is posted, given back when it is cancelled. Adminium counts
 * those rows against an offer's and a code's limit and a pack's uses under
 * their locks, so the fifty-first of fifty is refused whoever asked first.
 * A voucher used by hand at a desk, sold on a sale line, or made by the
 * hundred for a leaflet goes through here too.
 */

import type { PostingInput, PostingLine, PostingUse } from '@adminium/add-on-contracts';

import { placesText } from '../places.ts';
import { toUnits } from '../units.ts';
import { addDays, addMonths } from './dates.ts';
import { actedBy, amountText, Answer, read, same, scaleOf, textOf, wholeOf, written, yes, type Row } from './ledger.ts';
import { languageOf, plainName } from './words.ts';

/** Why a voucher or a pack cannot be used; null when it can. `units`: how many uses are asked of it. */
function unusable(voucher: Row, today: string, units: number): 'void' | 'expired' | 'inactive' | 'used-up' | null {
  const status = textOf(voucher['status']);
  if (status === 'voided') return 'void';
  const lastDay = textOf(voucher['expires_on']);
  if (status === 'expired' || (lastDay !== null && lastDay < today)) return 'expired';
  // Swapped for points by somebody who asked to be forgotten since: it went with them.
  if (yes(voucher['holder_forgotten']) && textOf(voucher['points_member_id']) !== null && textOf(voucher['holder_email']) === null) return 'void';
  // Not sold yet; or swapped for points that went back since: it is good again once the next order has filled them.
  if (yes(voucher['awaiting_sale']) || yes(voucher['points_below'])) return 'inactive';
  // Sold, and not good before a day that is still to come.
  const firstDay = textOf(voucher['usable_from']);
  if (firstDay !== null && firstDay.slice(0, 10) > today) return 'inactive';
  return usesLeft(voucher) < units ? 'used-up' : null;
}

/**
 * The uses a voucher has left. A voucher a batch made has had no use and no
 * balance worked out for it yet: it has all it was made with.
 */
export const usesLeft = (voucher: Row): number => wholeOf(voucher['uses_left']) ?? wholeOf(voucher['uses_total']) ?? 1;

/**
 * What of a sold voucher's price a use takes up: its share by uses, rounded
 * down, with the use that empties it taking the rest — so the uses of a pack
 * sold for $100.00 add up to $100.00 exactly.
 */
function prepaidBy(voucher: Row, uses: number, scale: number, already: bigint | null): string | null {
  if (!yes(voucher['sold'])) return null;
  const price = toUnits(voucher['sale_price'], scale);
  const total = wholeOf(voucher['uses_total']) ?? 1;
  if (price === null || total < 1) return null;
  const before = Math.max(0, total - usesLeft(voucher));
  const through = (count: number): bigint => (price * BigInt(Math.min(count, total))) / BigInt(total);
  // The use that empties it takes what its other uses have not: a use given back and taken again never adds a cent.
  if (already !== null && before + uses >= total) return amountText(price > already ? price - already : 0n, scale);
  return amountText(through(before + uses) - through(before), scale);
}

/** What the uses of a voucher that still stand have taken up of its price; null where they were not read. */
function prepaidSoFar(rows: readonly Row[] | null, voucher: Row, scale: number, without: ReadonlySet<string>, more: bigint): bigint | null {
  if (rows === null) return null;
  return rows.filter((row) => same(row['voucher_id'], voucher['id']) && textOf(row['state']) !== 'given_back' && !without.has(String(row['id']))).reduce((total, row) => total + (toUnits(row['prepaid'], scale) ?? 0n), more);
}

const kindOf = (use: PostingUse, voucher: Row | undefined): string => (voucher !== undefined ? (textOf(voucher['worth']) === 'pack' ? 'pack' : 'voucher') : use.code !== null ? 'code' : use.offer !== null ? 'offer' : 'staff');
const sameUse = (row: Row, use: PostingUse): boolean => same(row['offer_id'] ?? '', use.offer ?? '') && same(row['code_id'] ?? '', use.code ?? '') && same(row['voucher_id'] ?? '', use.voucher ?? '');
/** How many uses a use is: one, or the count a pack is asked for. Anything else is no use at all. */
function unitsOf(use: PostingUse): number {
  const units = use.units ?? 1;
  if (!Number.isInteger(units) || units < 1) throw new Error('a use of no whole number of uses');
  return units;
}

/**
 * THE TWO MAILS ABOUT A PACK, each off until the place switches it on.
 *
 * Whose pack is written about: a pack of uses held by an address. Not one
 * whose app does it itself (`own_reminders`), nor a quiet one, a
 * membership's period's, which is told by the app's own mail.
 */
const toldOf = (pack: Row): boolean => textOf(pack['worth']) === 'pack' && textOf(pack['holder_email']) !== null && !yes(pack['holder_forgotten']) && !yes(pack['quiet']) && !yes(pack['own_reminders']);

/** The day the holder is told that the pack ends, so many days before; null when that is not after `after`, a pack too short to be told of. */
function remindDay(input: PostingInput, pack: Row, lastDay: string | null, after: string): string | null {
  const days = wholeOf(input.settings['pack_ends_days']);
  if (!yes(input.settings['pack_ends_mail']) || days === null || days < 1 || lastDay === null || !toldOf(pack)) return null;
  const day = addDays(lastDay, -days);
  return day !== null && day > after ? day : null;
}

/**
 * What a use leaves to say of a pack. Running low is said once, when what is
 * left first comes down to the place's number, and never of a pack with
 * nothing left. The day to remind on is set again too: the mail may have been
 * switched on since the sale, or staff may have moved the last day.
 */
function tell(input: PostingInput, answer: Answer, line: string, pack: Row, left: number): void {
  if (left <= 0 || !toldOf(pack)) return;
  const low = wholeOf(input.settings['pack_low_uses']);
  const day = remindDay(input, pack, textOf(pack['expires_on']), input.today);
  const set: Record<string, string> = {
    ...(yes(input.settings['pack_low_mail']) && low !== null && left <= low && textOf(pack['notify']) === null ? { notify: 'low' } : {}),
    ...(day !== null && day !== (textOf(pack['remind_on'])?.slice(0, 10) ?? null) ? { remind_on: day } : {}),
  };
  if (Object.keys(set).length > 0) answer.also('vouchers', line, pack['id'] ?? null, set);
}

/** How many days a pack is good for after a use came back to it at or past its end. */
const GIVEN_BACK_DAYS = 30;

/**
 * A voucher back in use after a use was given back: issued again, and — where
 * its last day has passed — good for thirty days more. A pack with a hard end
 * (one bound to a membership's period) never moves past its last day: a use
 * given back after it lapses with the pack.
 *
 * `calledOff`: the seller called off what the use was for. The pack is then
 * good for those thirty days from today whether its last day has passed or
 * is only near: a class called off on a pack's last evening does not end the
 * pack with it. A pack that lasts longer keeps its day.
 */
function reopen(input: PostingInput, answer: Answer, line: string, voucher: Row, calledOff = false): void {
  const { today } = input;
  const status = textOf(voucher['status']);
  const lastDay = textOf(voucher['expires_on']);
  const late = lastDay !== null && lastDay < today;
  const again = addDays(today, GIVEN_BACK_DAYS);
  const hard = yes(voucher['ends_hard']);
  const longer = lastDay !== null && (late || (calledOff && !hard && again !== null && lastDay.slice(0, 10) < again));
  if (status === 'voided' || (status === 'issued' && !longer)) return;
  // Swapped for points by a member who left and still owed some: the use comes back, the reward does not.
  if (yes(voucher['points_owing'])) return answer.update('vouchers', line, voucher['id'] ?? null, { status: 'voided' });
  if (late && hard) return;
  const remind = longer ? remindDay(input, voucher, again, today) : null;
  answer.update('vouchers', line, voucher['id'] ?? null, { ...(status === 'issued' ? {} : { status: 'issued' }), ...(longer ? { expires_on: again } : {}), ...(remind === null ? {} : { remind_on: remind }) });
}

/** What an order used: held at a reserve, counted at a post, given back at a reverse. */
export function redeem(input: PostingInput, answer: Answer): void {
  const line = input.lines[0]?.line ?? '';
  const [offers, codes, vouchers] = [read(input, 'offers'), read(input, 'codes'), read(input, 'vouchers')];
  const mine = written(input, 'redemptions').filter((row) => textOf(row['state']) !== 'given_back');
  const uses = input.phase === 'reverse' ? [] : (input.uses ?? []);
  const spent = input.reads['spent'] === undefined ? null : read(input, 'spent');
  const scale = scaleOf(...uses.map((use) => use.amount), ...mine.map((row) => row['amount']), ...offers.flatMap((row) => [row['budget_left'], row['budget']]), ...vouchers.map((row) => row['sale_price']), ...(spent ?? []).map((row) => row['prepaid']));
  const acted = input.lines[0] === undefined ? null : actedBy(input, input.lines[0]);
  // Said on a give-back only: what the order was for was called off by the seller, not by the customer.
  const calledOff = input.phase === 'reverse' && yes(input.lines[0]?.inputs['called_off']);
  /**
   * WHAT THE ROUND HOLDS AND THE ORDER STILL HAS. A held use is this order's
   * own only while it is the same use for the same amount: an order changed
   * between the hold and the payment gives the old one back and is judged for
   * the new one, since a row once written keeps its figures.
   */
  const kept = new Map<PostingUse, Row>();
  const keptIds = new Set<string>();
  for (const use of uses) {
    const amount = toUnits(use.amount, scale);
    if (amount === null || amount < 0n) throw new Error('a use of no amount');
    const held = mine.find((row) => !keptIds.has(String(row['id'])) && sameUse(row, use) && (toUnits(row['amount'], scale) ?? 0n) === amount && (wholeOf(row['uses']) ?? 1) === unitsOf(use));
    if (held === undefined) continue;
    kept.set(use, held);
    keptIds.add(String(held['id']));
  }
  /** What this call gives back: it frees the room the same order is about to be judged for. */
  const freed = mine.filter((row) => !keptIds.has(String(row['id'])));
  const freedIds = new Set(freed.map((row) => String(row['id'])));
  const freedOf = (column: string, id: unknown): Row[] => freed.filter((row) => same(row[column], id));
  /** What this call adds to each offer's and code's uses and budget, and takes of each voucher's, beside what their rows say. */
  const moreUses = new Map<string, number>();
  const moreGiven = new Map<string, bigint>();
  const taken = new Map<string, number>();
  const morePrepaid = new Map<string, bigint>();

  for (const use of uses) {
    const offer = use.offer === null ? undefined : offers.find((row) => same(row['id'], use.offer));
    const code = use.code === null ? undefined : codes.find((row) => same(row['id'], use.code));
    const voucher = use.voucher === null ? undefined : vouchers.find((row) => same(row['id'], use.voucher));
    if ((use.offer !== null && offer === undefined) || (use.code !== null && code === undefined) || (use.voucher !== null && voucher === undefined)) throw new Error('a use names a row that was not read');
    const units = unitsOf(use);
    // A use this round already holds is this order's own: counted now, and judged no second time.
    const held = kept.get(use);
    if (held !== undefined) {
      if (input.phase === 'post' && textOf(held['state']) === 'held') answer.update('redemptions', line, held['id'] ?? null, { state: 'counted', at: input.now });
      continue;
    }
    const amount = toUnits(use.amount, scale) ?? 0n;
    if (offer !== undefined) {
      const key = String(offer['id']);
      const most = wholeOf(offer['max_uses']);
      const used = (wholeOf(offer['uses']) ?? 0) - freedOf('offer_id', offer['id']).length + (moreUses.get(key) ?? 0);
      const open = offer['budget_open'] === null || offer['budget_open'] === undefined || yes(offer['budget_open']);
      const budget = (toUnits(offer['budget_left'], scale) ?? toUnits(offer['budget'], scale) ?? 0n) + freedOf('offer_id', offer['id']).reduce((total, row) => total + (toUnits(row['amount'], scale) ?? 0n), 0n) - (moreGiven.get(key) ?? 0n);
      if ((most !== null && used >= most) || (!open && budget < amount)) {
        answer.refuse(line, 'used-up');
        continue;
      }
      moreUses.set(key, (moreUses.get(key) ?? 0) + 1);
      moreGiven.set(key, (moreGiven.get(key) ?? 0n) + amount);
      // The flag a list shows: the last use, or a budget this use spends to the last unit.
      if ((most !== null && used + 1 >= most) || (!open && budget === amount)) answer.update('offers', line, offer['id'] ?? null, { used_up: true });
    }
    if (code !== undefined) {
      const key = `code ${String(code['id'])}`;
      const most = wholeOf(code['max_uses']);
      if (most !== null && (wholeOf(code['uses']) ?? 0) - freedOf('code_id', code['id']).length + (moreUses.get(key) ?? 0) >= most) {
        answer.refuse(line, 'used-up');
        continue;
      }
      moreUses.set(key, (moreUses.get(key) ?? 0) + 1);
    }
    let prepaid: string | null = null;
    if (voucher !== undefined) {
      const before = taken.get(String(voucher['id'])) ?? 0;
      const back = freedOf('voucher_id', voucher['id']).reduce((total, one) => total + (wholeOf(one['uses']) ?? 1), 0);
      // An order that had a reward before its points went back keeps it, whatever else of the order changes.
      const row = { ...voucher, uses_left: usesLeft(voucher) + back - before, ...(back > 0 ? { points_below: false } : {}) };
      const state = unusable(row, input.today, units);
      if (state !== null) {
        answer.refuse(line, state);
        continue;
      }
      taken.set(String(voucher['id']), before + units);
      prepaid = prepaidBy(row, units, scale, prepaidSoFar(spent, voucher, scale, freedIds, morePrepaid.get(String(voucher['id'])) ?? 0n));
      if (prepaid !== null) morePrepaid.set(String(voucher['id']), (morePrepaid.get(String(voucher['id'])) ?? 0n) + (toUnits(prepaid, scale) ?? 0n));
      if (usesLeft(row) - units <= 0 && textOf(voucher['status']) !== 'used') answer.update('vouchers', line, voucher['id'] ?? null, { status: 'used' });
    }
    answer.insert('redemptions', line, {
      kind: kindOf(use, voucher),
      offer_id: offer?.['id'] ?? null,
      code_id: code?.['id'] ?? null,
      voucher_id: voucher?.['id'] ?? null,
      // Why staff took something off: the reason on the order, for a reduction that is nobody's but theirs — where it is a reason there is.
      reason_id: use.offer === null && use.voucher === null && use.code === null ? (read(input, 'reasons').find((row) => same(row['id'], input.lines[0]?.inputs['reason']))?.['id'] ?? null) : null,
      source_table: acted?.source_table ?? input.source.table,
      source_row: acted?.source_row ?? input.source.row,
      source_label: acted?.source_label ?? null,
      customer: use.customer ?? null,
      amount: amountText(amount, scale),
      uses: units,
      prepaid,
      state: input.phase === 'reserve' ? 'held' : 'counted',
      at: input.now,
    });
  }

  // What the round holds and the order no longer has — every row of it, on a reverse — is given back.
  for (const row of freed) {
    answer.update('redemptions', line, row['id'] ?? null, { state: 'given_back', given_back_at: input.now });
    const offer = offers.find((one) => same(one['id'], row['offer_id']));
    // The flag comes off unless this same call has just set it again.
    if (offer !== undefined && yes(offer['used_up']) && !moreUses.has(String(offer['id']))) answer.update('offers', line, offer['id'] ?? null, { used_up: false });
    const voucher = vouchers.find((one) => same(one['id'], row['voucher_id']));
    if (voucher !== undefined && !taken.has(String(voucher['id']))) reopen(input, answer, line, voucher, calledOff);
  }

  // What is left on each pack this order used, told once the use is counted: an order only held may still fall through.
  if (input.phase !== 'post') return;
  for (const voucher of vouchers) {
    const id = String(voucher['id']);
    if (!taken.has(id) && ![...kept.values()].some((row) => same(row['voucher_id'], voucher['id']))) continue;
    const back = freed.filter((row) => same(row['voucher_id'], voucher['id'])).reduce((total, row) => total + (wholeOf(row['uses']) ?? 1), 0);
    tell(input, answer, line, voucher, usesLeft(voucher) + back - (taken.get(id) ?? 0));
  }
}

/** A voucher used, given a use back, or cancelled, by hand at a desk. */
export function voucherAction(input: PostingInput, answer: Answer): void {
  const vouchers = read(input, 'voucher');
  const counted = read(input, 'last');
  const scale = scaleOf(...vouchers.map((row) => row['sale_price']));
  for (const line of input.lines) {
    const voucher = vouchers.find((row) => same(row['id'], line.inputs['voucher']));
    if (voucher === undefined) throw new Error('a hand action names a voucher that was not read');
    const action = textOf(line.inputs['action']);
    if (action === 'use') {
      const state = unusable(voucher, input.today, 1);
      if (state !== null) {
        answer.refuse(line.line, state);
        continue;
      }
      answer.insert('redemptions', line.line, {
        kind: textOf(voucher['worth']) === 'pack' ? 'pack' : 'voucher',
        offer_id: null,
        code_id: null,
        voucher_id: voucher['id'] ?? null,
        reason_id: null,
        ...actedBy(input, line),
        customer: null,
        amount: amountText(0n, scale),
        uses: 1,
        prepaid: prepaidBy(voucher, 1, scale, prepaidSoFar(input.reads['spent'] === undefined ? null : read(input, 'spent'), voucher, scale, new Set(), 0n)),
        state: 'counted',
      });
      if (usesLeft(voucher) - 1 <= 0) answer.update('vouchers', line.line, voucher['id'] ?? null, { status: 'used' });
      else tell(input, answer, line.line, voucher, usesLeft(voucher) - 1);
    } else if (action === 'give_back') {
      // The newest counted use of this voucher.
      const last = counted.filter((row) => same(row['voucher_id'], voucher['id'])).sort((a, b) => (String(a['at'] ?? '') === String(b['at'] ?? '') ? (Number.isFinite(Number(a['id'])) && Number.isFinite(Number(b['id'])) ? Number(b['id']) - Number(a['id']) : String(a['id']) < String(b['id']) ? 1 : -1) : String(a['at'] ?? '') < String(b['at'] ?? '') ? 1 : -1))[0];
      if (last === undefined || textOf(voucher['status']) === 'voided') {
        answer.refuse(line.line, 'not-allowed');
        continue;
      }
      answer.update('redemptions', line.line, last['id'] ?? null, { state: 'given_back', given_back_at: input.now });
      reopen(input, answer, line.line, voucher);
    } else if (action === 'void') {
      if (textOf(voucher['status']) === 'voided') answer.refuse(line.line, 'void');
      else answer.update('vouchers', line.line, voucher['id'] ?? null, { status: 'voided' });
    } else throw new Error(`a hand action of an unknown kind: ${String(action)}`);
  }
}

/** A voucher or a pack sold on a sale line, once its order is paid: no longer waiting, and carrying what it was sold for. */
export function sell(input: PostingInput, answer: Answer): void {
  const vouchers = read(input, 'voucher');
  const scale = scaleOf(...input.lines.map((line) => line.inputs['amount']));
  for (const line of input.lines) {
    const id = line.inputs['voucher'];
    // An ordinary sale line.
    if (textOf(id) === null) {
      answer.note(line.line, 'not-linked');
      continue;
    }
    const voucher = vouchers.find((row) => same(row['id'], id));
    const amount = toUnits(line.inputs['amount'], scale);
    if (voucher === undefined) throw new Error('a sale line names a voucher that was not read');
    if (input.phase === 'reverse') {
      // The sale undone: waiting again, unless somebody has used it since.
      if (usesLeft(voucher) < (wholeOf(voucher['uses_total']) ?? 1) || textOf(voucher['status']) !== 'issued') answer.note(line.line, 'to-check');
      else if (yes(voucher['sold'])) answer.update('vouchers', line.line, voucher['id'] ?? null, { sold: false, awaiting_sale: true, sale_price: null, tax_later: false });
      continue;
    }
    // A voucher cancelled or past its day while it waited is not sold: nobody could use it.
    const status = textOf(voucher['status']);
    const lastDay = textOf(voucher['expires_on']);
    if (status === 'voided' || status === 'expired' || (lastDay !== null && lastDay < input.today)) {
      answer.refuse(line.line, status === 'voided' ? 'void' : 'expired');
      continue;
    }
    if (!yes(voucher['awaiting_sale']) || amount === null || amount < 0n) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    answer.update('vouchers', line.line, voucher['id'] ?? null, { sold: true, awaiting_sale: false, sale_price: amountText(amount, scale), tax_later: yes(line.inputs['tax_later']) });
  }
}

/** The most uses a pack holds, and the most a pack's words may hold: what the voucher's own columns take. */
const PACK_USES_MAX = 50;
const PACK_NAME_MAX = 120;
const EMAIL_MAX = 254;
const HOLDER_NAME_MAX = 80;
const PACK_TARGETS: readonly string[] = ['item', 'category', 'type', 'tag'];
/** The most days a pack's `valid_days` may give it: ten years. */
const PACK_DAYS_MAX = 3650;
/** The furthest ahead a pack's first day may be: a year and a day. */
const PACK_AHEAD_MAX = 366;
/** A day as text, and a day there is; null for a moment or anything else. */
const realDay = (value: unknown): string | null => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? addDays(value, 0) : null);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The line a row stands for, as a pack a sale made names it. */
const saleOf = (input: PostingInput, line: PostingLine): { table: string; row: string } => ({ table: line.lineTable === '' ? input.source.table : line.lineTable, row: line.line === '' ? input.source.row : line.line });

/**
 * A PACK MADE BY A SALE.
 *
 * **Reserve**, when the order is written: nothing is made, and everything is
 * judged, so the buyer hears a refusal before paying. A guest's order must
 * have proved who is buying (`proved`), because a pack belongs to one person.
 * **Post**, when the order is paid: the pack is made, sold, with its holder,
 * what it covers, its uses and its last day. Its mail is the one a named
 * voucher gets when it is made, so it goes once and only for a paid pack, and
 * until then nobody can list or spend what does not exist. **Reverse**: a
 * cancel of an unpaid order has nothing to undo, and a paid pack is left for
 * `recallPack`, which the same cancel posts and which can refuse.
 *
 * **Its last day**, first of these that is given: `valid_until`, a date, the
 * last day it can be used, which makes that end hard (`reopen`) — a
 * membership's period end as Adminium writes it, which is already the
 * period's last day on the venue's clock; `valid_days` after the day it is paid;
 * the place's `pack_expiry_months`. A pack bound to a period may have no
 * price: the period's payment is its sale. `quiet` makes a pack whose holder
 * is not mailed: the app's own mail about the period tells them.
 * `own_reminders` leaves out only the two later mails, that the pack is
 * running low and that it ends soon, for an app that sends its own.
 *
 * **Its first day**, `usable_from`: the pack is sold and paid now and good
 * from that day (a buyer who did not ask to start inside their withdrawal
 * period). `valid_days` and the place's months are counted from it. A day
 * that has come by the time the pack is paid holds nothing back, and the pack
 * lasts from the day it is paid. `at_once`, a yes, sets the day aside: the
 * buyer asked to start now, or bought it at the counter.
 *
 * **Where it is good**, `only_at`: the keys of the places, with commas
 * between them, compared with the tags of the lines it is used on
 * (`places.ts`). `everywhere`, the seller's own yes or no, is held to it: a
 * pack that is not good everywhere and names no place is refused, never sold
 * as good everywhere.
 */
export function sellPack(input: PostingInput, answer: Answer): void {
  if (input.phase === 'reverse') return;
  const scale = scaleOf(...input.lines.map((line) => line.inputs['amount']));
  for (const line of input.lines) {
    const amount = toUnits(line.inputs['amount'], scale);
    const uses = wholeOf(line.inputs['uses']);
    const what = textOf(line.inputs['what']);
    const target = line.inputs['target'] as { table?: unknown; row?: unknown } | null | undefined;
    const email = textOf(line.inputs['holder_email'])?.trim() ?? null;
    const name = textOf(line.inputs['name'])?.trim() ?? '';
    const until = line.inputs['valid_until'] ?? null;
    // A day, never a moment: the posting file has no clock of the venue's to read a moment on.
    const lastDay = realDay(until);
    const from = yes(line.inputs['at_once']) ? null : (line.inputs['usable_from'] ?? null);
    const firstDay = realDay(from);
    const fromOk = from === null || (firstDay !== null && firstDay <= addDays(input.today, PACK_AHEAD_MAX)! && (lastDay === null || lastDay >= firstDay));
    const all = line.inputs['everywhere'] ?? null;
    const limited = all === null ? textOf(line.inputs['only_at']) !== null : !yes(all);
    const onlyAt = limited ? placesText(line.inputs['only_at']) : null;
    const days = line.inputs['valid_days'] ?? null;
    const daysOk = days === null || (wholeOf(days) !== null && wholeOf(days)! >= 1 && wholeOf(days)! <= PACK_DAYS_MAX);
    const bound = amount === 0n && lastDay !== null;
    if (amount === null || (amount <= 0n && !bound) || (until !== null && lastDay === null) || !daysOk || !fromOk || (limited && onlyAt === null) || uses === null || uses < 1 || uses > PACK_USES_MAX || what === null || !PACK_TARGETS.includes(what) || textOf(target?.table) === null || textOf(target?.row) === null || name === '' || name.length > PACK_NAME_MAX || email === null || email.length > EMAIL_MAX || !EMAIL.test(email)) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    if (input.phase === 'reserve') {
      if (input.origin === 'public' && !yes(line.inputs['proved'])) answer.refuse(line.line, 'needs-customer');
      continue;
    }
    // A guest never pays by saving: the money is recorded by the payment's own path, or by staff.
    if (input.origin === 'public') {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const sale = saleOf(input, line);
    // Posted again in the same round: the pack this line made is the one it has.
    if (written(input, 'vouchers').some((row) => same(row['sale_table'], sale.table) && same(row['sale_row'], sale.row))) continue;
    const months = wholeOf(input.settings['pack_expiry_months']);
    // A first day still to come; one that has come holds nothing back.
    const starts = firstDay !== null && firstDay > input.today ? firstDay : null;
    const counted = starts ?? input.today;
    const expires = lastDay ?? (days !== null ? addDays(counted, wholeOf(days)!) : months === null || months < 1 ? null : addMonths(counted, months));
    const holds = { worth: 'pack', holder_email: email, quiet: yes(line.inputs['quiet']), own_reminders: yes(line.inputs['own_reminders']) };
    const remind = remindDay(input, holds, expires, counted);
    answer.insert('vouchers', line.line, {
      worth: 'pack',
      what,
      source_table: String(target!.table),
      source_row: String(target!.row),
      units: 1,
      public_name: name,
      uses_total: uses,
      holder_email: email,
      // Never a reason to refuse: the pack is made once its order is paid, and the buyer typed the name.
      holder_name: plainName(line.inputs['holder_name'], HOLDER_NAME_MAX),
      language: languageOf(line.inputs['language']),
      sold: true,
      sale_price: amountText(amount, scale),
      tax_later: yes(line.inputs['tax_later']),
      sale_table: sale.table,
      sale_row: sale.row,
      ...(expires === null ? {} : { expires_on: expires }),
      ...(lastDay === null ? {} : { ends_hard: true }),
      ...(yes(line.inputs['quiet']) ? { quiet: true } : {}),
      ...(starts === null ? {} : { usable_from: starts }),
      ...(onlyAt === null ? {} : { only_at: onlyAt }),
      ...(holds.own_reminders ? { own_reminders: true } : {}),
      ...(remind === null ? {} : { remind_on: remind }),
    });
  }
}

/**
 * A paid pack, cancelled with its sale, under the pack's own lock, the lock a
 * use takes, so a use and a recall take turns. Refused (`used-up`, with the
 * uses left) once any use stands, held or counted: the order's money cannot
 * then go back. A use given back no longer counts. `even_if_used` (a
 * membership's period refunded, which is decided elsewhere and cannot be
 * refused here) cancels it all the same: the uses taken stand, the rest is
 * gone. A pack already cancelled
 * or past its last day with nothing used passes and writes nothing. The
 * posting's reverse fires when the order is paid, so a cancel, a new payment
 * and a second cancel each recall what that payment made.
 */
export function recallPack(input: PostingInput, answer: Answer): void {
  // The order paid (again): nothing to give back, and the next cancel is a recall of its own.
  if (input.phase === 'reverse') return;
  const packs = read(input, 'pack');
  const spent = read(input, 'spent');
  for (const line of input.lines) {
    const sale = line.inputs['sale'] as { table?: unknown; row?: unknown } | null | undefined;
    const mine = packs.filter((pack) => same(pack['sale_table'], sale?.table) && same(pack['sale_row'], sale?.row));
    if (mine.length === 0) {
      answer.note(line.line, 'not-linked');
      continue;
    }
    for (const pack of mine) {
      const stands = spent.some((row) => same(row['voucher_id'], pack['id']) && textOf(row['state']) !== 'given_back');
      if (stands && !yes(line.inputs['even_if_used'])) {
        answer.refuse(line.line, 'used-up', String(Math.max(0, usesLeft(pack))));
        continue;
      }
      const status = textOf(pack['status']);
      if (status === 'voided' || status === 'expired') continue;
      answer.update('vouchers', line.line, pack['id'] ?? null, { status: 'voided' });
    }
  }
}

/** The most vouchers one part of a batch makes: what one answer may hold. */
export const PART_MAX = 500;

/** A part of a batch: so many vouchers, each a copy of the batch's own description. Adminium makes each one's code. */
export function make(input: PostingInput, answer: Answer): void {
  const batches = read(input, 'batch');
  for (const line of input.lines) {
    const batch = batches.find((row) => same(row['id'], line.inputs['batch']));
    const size = wholeOf(line.inputs['size']);
    if (batch === undefined || size === null || size < 1 || size > PART_MAX) throw new Error('a part of a batch that was not read, or of a size no part has');
    for (let made = 0; made < size; made += 1) {
      answer.insert('vouchers', line.line, {
        batch_id: batch['id'] ?? null,
        worth: batch['worth'] ?? null,
        value: batch['value'] ?? null,
        what: batch['what'] ?? null,
        source_table: batch['source_table'] ?? '',
        source_row: batch['source_row'] ?? '',
        units: batch['units'] ?? 1,
        public_name: batch['public_name'] ?? '',
        uses_total: batch['uses_total'] ?? 1,
        expires_on: batch['expires_on'] ?? null,
        note: batch['note'] ?? null,
      });
    }
  }
}
