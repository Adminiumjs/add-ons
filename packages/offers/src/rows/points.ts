/**
 * POINTS: earned on what is paid, taken back with what is refunded, swapped
 * for a voucher.
 *
 * A ledger of its own beside the one for cards and vouchers. One rule keeps
 * every figure right: the points of an order are always the rate on what is
 * still paid of it. An order, a part refund and a second refund each write
 * only the difference to what the order has already, so nothing is taken back
 * twice and nothing more than was earned.
 *
 * A member's points stand in one lot a month (`points_lots`), each with the
 * day it ends. A swap takes from the lot that ends first. Every row of the
 * ledger names its lot, so a lot's points and a member's balance are sums
 * Adminium adds up itself, under the member's lock.
 *
 * A SALE NEVER FAILS BECAUSE OF POINTS. Earning and taking back refuse
 * nothing: where there is no member, or the programme is off, they write
 * nothing.
 */

import type { PostingInput, PostingLine } from '@adminium/add-on-contracts';

import { toUnits } from '../units.ts';
import { addDays, addMonths } from './dates.ts';
import { letGo, takeIn } from './groups.ts';
import { Answer, read, same, textOf, wholeOf, written, yes, type Row, type Scalar } from './ledger.ts';
import { usesLeft } from './uses.ts';

/** A link to a row this same answer makes, or to one that is there. */
type Key = Scalar | { '@row': string };

/** Money inside this ledger is worked at four decimals: a refund's share of an order rarely falls on a cent. */
const SCALE = 4;
const CENT = 10n ** BigInt(SCALE - 2);
/** The decimals a rate is read to: 1.5 points a euro. */
const RATE = 3;
/** An undone swap puts points back into a lot that has ended: it is good for so many days more. */
const GIVEN_BACK_DAYS = 30;
/** More orders than this for one member on one day are shown to the manager. */
export const MANY_ORDERS = 5;
/** Points written by one save stay whole numbers a database column holds. */
const POINTS_MAX = 1_000_000_000;

const whole = (value: unknown): number => wholeOf(value) ?? 0;
const money = (value: unknown): bigint | null => toUnits(value, SCALE);
/** Money as a column of four decimals takes it, without the noughts nobody wrote. */
function moneyText(units: bigint): string {
  const digits = (units < 0n ? -units : units).toString().padStart(SCALE + 1, '0');
  const text = `${digits.slice(0, -SCALE)}.${digits.slice(-SCALE)}`.replace(/0{1,2}$/, '');
  return units < 0n ? `-${text}` : text;
}
const day = (value: unknown): string | null => textOf(value)?.slice(0, 10) ?? null;

/** The one spelling an email address is kept in. */
const addressOf = (value: unknown): string | null => textOf(value)?.trim().toLowerCase() || null;
/** A mobile number as it is kept: six to fifteen digits, with a plus in front or not. */
const MOBILE = /^\+?\d{6,15}$/;
/** The one spelling a mobile number is kept in: its digits, with a plus in front where it has one (or two noughts). */
export function mobileOf(value: unknown): string | null {
  const text = textOf(value)?.trim() ?? '';
  const digits = text.replace(/\D/g, '');
  if (digits === '') return null;
  if (text.startsWith('+')) return `+${digits}`;
  return digits.startsWith('00') ? `+${digits.slice(2)}` : digits;
}

/**
 * A name as a member's row and a voucher take it: letters and what joins them.
 * An app that brings its own old guests may hold "Tom 2 (blue car)": what
 * cannot stand in a name is left out, and nobody is turned away over it.
 */
export function nameOf(value: unknown): string | null {
  const text = textOf(value)?.trim() ?? '';
  const plain = /^[\p{L}\p{M} '’.,-]*$/u.test(text) && !/\S\.\S/u.test(text) ? text : text.replace(/[^\p{L}\p{M} '’,-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  return plain.slice(0, 80) || null;
}

/** What an order's kept money is worth in points: the rate on it, or the same once an order while anything of it is left. */
function worth(kept: bigint, rate: unknown, per: string | null): number {
  const points = toUnits(rate, RATE);
  if (points === null || points <= 0n) return 0;
  // To the cent first: three part refunds of a third each leave nothing, not a ten-thousandth.
  const cents = kept <= 0n ? 0n : (kept + CENT / 2n) / CENT;
  if (cents <= 0n) return 0;
  const bottom = 10n ** BigInt(RATE);
  const total = per === 'order' ? points / bottom : (cents * points) / (100n * bottom);
  return total > BigInt(POINTS_MAX) ? POINTS_MAX : Number(total);
}

/** What the rows of one order say: the money earned on, the money taken back, the points it has now, and the rule it earned by. */
function orderOf(rows: readonly Row[]) {
  let [earned, back, points] = [0n, 0n, 0];
  let [rate, per]: [unknown, string | null] = [null, null];
  let member: Scalar = null;
  const lots: Scalar[] = [];
  for (const row of rows) {
    const kind = textOf(row['kind']);
    if (kind !== 'earn' && kind !== 'return') continue;
    const base = money(row['base']) ?? 0n;
    if (kind === 'earn') earned += base;
    else back -= base;
    points += whole(row['points']);
    if (kind === 'earn' && base > 0n) [rate, per] = [row['rate'], textOf(row['per'])];
    if (kind === 'earn' && textOf(row['member_id']) !== null) member = row['member_id'] ?? null;
    if (kind === 'earn' && textOf(row['lot_id']) !== null) lots.push(row['lot_id']!);
  }
  return { earned, back, points, rate, per, member, lots };
}

interface Lot {
  id: Key;
  month: string;
  ends: string | null;
  open: boolean;
  left: number;
}
interface Entry {
  kind: string;
  points: number;
  counts?: number;
  lot?: Lot | null;
  base?: bigint | null;
  rate?: unknown;
  per?: string | null;
  voucher?: Key;
  reason?: string | null;
}
/** The row an entry stands for, and the app that sent it. */
interface From {
  table: string;
  row: string;
  label: string | null;
  app: string | null;
}

const LABEL_MAX = 80;
const fromOf = (input: PostingInput, line: PostingLine): From => ({ table: line.lineTable === '' ? input.source.table : line.lineTable, row: line.line === '' ? input.source.row : line.line, label: textOf(line.inputs['label'])?.slice(0, LABEL_MAX) ?? null, app: textOf(line.inputs['app'])?.slice(0, 40) ?? null });

/** One member, as a call goes: what the rows say, then what this answer has done to it so far. */
class Member {
  readonly lots: Lot[];
  balance: number;
  ever: number;
  /** What this answer sets on the member's own row, written once at the end. */
  private readonly set: Record<string, Scalar> = {};
  private readonly input: PostingInput;
  private readonly answer: Answer;
  readonly line: string;
  readonly id: Key;
  readonly row: Row;
  constructor(input: PostingInput, answer: Answer, line: string, id: Key, row: Row, lots: readonly Row[]) {
    this.input = input;
    this.answer = answer;
    this.line = line;
    this.id = id;
    this.row = row;
    this.balance = whole(row['balance']);
    this.ever = whole(row['ever']);
    this.lots = lots
      .filter((lot) => same(lot['member_id'], row['id']))
      .map((lot) => ({ id: lot['id'] ?? null, month: textOf(lot['month']) ?? '', ends: day(lot['ends_on']), open: textOf(lot['state']) !== 'ended', left: whole(lot['points_left']) }));
  }
  get active(): boolean {
    return (textOf(this.row['state']) ?? 'active') === 'active';
  }
  /** The lots in the order points are taken from them: the one that ends first, then the older one. */
  private first(): Lot[] {
    return [...this.lots].sort((a, b) => ((a.ends ?? '9999') === (b.ends ?? '9999') ? (a.month < b.month ? -1 : 1) : (a.ends ?? '9999') < (b.ends ?? '9999') ? -1 : 1));
  }
  entry(from: From, entry: Entry): void {
    const lot = entry.lot ?? null;
    if (lot !== null) lot.left += entry.points;
    this.balance += entry.points;
    this.ever += entry.counts ?? 0;
    this.answer.insert('points_entries', this.line, entryValues(this.input, from, this.id, entry));
  }
  /** The lot of a month, made when the member has none: its last day is the end of the month so many months on, and stays. */
  lotOf(on: string): Lot {
    const { today, settings } = this.input;
    const lasts = (month: string): string | null => {
      const since = day(settings['points_months_since']);
      const months = since !== null && `${month}-01` < since ? (wholeOf(settings['points_months_before']) ?? 36) : (wholeOf(settings['points_months']) ?? 36);
      if (months <= 0) return null;
      const next = addMonths(`${month}-01`, months + 1);
      return next === null ? null : addDays(next, -1);
    };
    // A sale of an earlier day counts in its own month, unless those points would have ended already.
    let month = (on > today ? today : on).slice(0, 7);
    const there = (): Lot | undefined => this.lots.find((lot) => lot.month === month);
    if (there()?.open === false || (lasts(month) ?? '9999') < today) month = today.slice(0, 7);
    const found = there();
    if (found !== undefined) {
      if (!found.open) this.reopen(found);
      return found;
    }
    const ends = lasts(month);
    const label = `lot ${this.line} ${month}`;
    const remind = this.remind(ends);
    this.answer.insert('points_lots', this.line, { member_id: this.id as never, month, ends_on: ends, ...(remind === null ? {} : { remind_on: remind }) }, label);
    const made: Lot = { id: { '@row': label }, month, ends, open: true, left: 0 };
    this.lots.push(made);
    return made;
  }
  private remind(ends: string | null): string | null {
    const before = wholeOf(this.input.settings['points_warn_days']) ?? 0;
    const on = ends === null || before <= 0 ? null : addDays(ends, -before);
    return on !== null && on > this.input.today ? on : null;
  }
  private reopen(lot: Lot): void {
    const ends = addDays(this.input.today, GIVEN_BACK_DAYS);
    Object.assign(lot, { open: true, ends });
    if (typeof lot.id !== 'object') this.answer.also('points_lots', this.line, lot.id, { state: 'open', ends_on: ends });
  }
  /** Points earned: a lot below nothing is filled first, the rest goes where it belongs. The money is said on the first row. */
  give(from: From, points: number, into: () => Lot, entry: Omit<Entry, 'points' | 'lot' | 'counts'>, counts: boolean): void {
    let rest = points;
    let said = entry;
    const put = (part: number, lot: Lot | null): void => {
      this.entry(from, { ...said, points: part, counts: counts ? part : 0, lot });
      if (said.base !== undefined) said = { ...entry, base: null };
      rest -= part;
    };
    for (const lot of this.first()) if (rest > 0 && lot.left < 0) put(Math.min(rest, -lot.left), lot);
    if (rest > 0) put(rest, into());
    else if (points === 0) put(0, null);
  }
  /** Points taken: from the lots named first, then from the ones that end first; what is not there leaves `debt` below nothing. */
  take(from: From, points: number, own: readonly Lot[], debt: () => Lot, entry: Omit<Entry, 'points' | 'lot' | 'counts'>, counts: boolean): Lot[] {
    let rest = points;
    let said = entry;
    const used: Lot[] = [];
    const put = (part: number, lot: Lot | null): void => {
      this.entry(from, { ...said, points: -part, counts: counts ? -part : 0, lot });
      if (said.base !== undefined) said = { ...entry, base: null };
      if (lot !== null) used.push(lot);
      rest -= part;
    };
    for (const lot of [...own, ...this.first().filter((lot) => !own.includes(lot))]) if (rest > 0 && lot.left > 0) put(Math.min(rest, lot.left), lot);
    if (rest > 0) put(rest, debt());
    else if (points === 0) put(0, null);
    return used;
  }
  /** A swap undone: its points go back to the months they came from, and the voucher can no longer be used. */
  undo(from: From, voucher: Row): void {
    const parts = (textOf(voucher['points_lots']) ?? '').split(',').flatMap((part) => {
      const match = /^(\d{4}-\d{2}):(\d+)$/.exec(part);
      return match === null ? [] : [{ month: match[1]!, points: Number(match[2]) }];
    });
    for (const { month, points } of parts) {
      const lot = this.lots.find((one) => one.month === month) ?? this.lotOf(this.input.today);
      if (!lot.open || (lot.ends !== null && lot.ends < this.input.today)) this.reopen(lot);
      this.entry(from, { kind: 'undo', points, lot, voucher: voucher['id'] ?? null });
    }
    this.answer.also('vouchers', this.line, voucher['id'] ?? null, { status: 'voided' });
  }
  /** While the member is below nothing, the rewards they have not used are undone, the newest first. */
  undoWhileBelow(from: From, vouchers: readonly Row[], more = 0): void {
    const unused = vouchers.filter((voucher) => same(voucher['points_member_id'], this.id) && unusedReason(voucher, this.input.today) === null).sort((a, b) => Number(b['id']) - Number(a['id']));
    for (const voucher of unused) {
      if (this.balance - more >= 0) return;
      this.undo(from, voucher);
    }
  }
  put(values: Record<string, Scalar>): void {
    Object.assign(this.set, values);
  }
  /**
   * The level the points ever earned come to, and the group its member price
   * is given by. Being in a group goes by the address, so a member known by a
   * mobile alone has the level and no price. `address`: the one they have now.
   */
  level(levels: readonly Row[], people: readonly Row[], address: string | null = addressOf(this.row['email'])): { level_id: Scalar; group_id: Scalar } {
    const reached = levels
      // A level taken away has no figure to reach.
      .filter((level) => wholeOf(level['from_points']) !== null && whole(level['from_points']) <= Math.max(0, this.ever))
      .sort((a, b) => whole(b['from_points']) - whole(a['from_points']))[0];
    const group = address === null ? null : (reached?.['group_id'] ?? null);
    const [had, before] = [this.row['group_id'] ?? null, addressOf(this.row['email'])];
    if (textOf(had) !== null && (!same(had, group) || before !== address)) letGo(this.answer, this.line, people, had, before);
    if (textOf(group) !== null && (!same(had, group) || before !== address)) takeIn(this.answer, this.line, people, group, address!);
    return { level_id: reached?.['id'] ?? null, group_id: group };
  }
  /** Writes what changed on the member's row; nothing where nothing did. */
  save(): void {
    if (typeof this.id === 'object' && this.id !== null) return;
    // Below nothing, a reward not used yet rests: each of the member's vouchers follows this mark, whatever took the points.
    this.set['below'] = this.balance < 0;
    const changed = Object.fromEntries(Object.entries(this.set).filter(([column, value]) => (typeof value === 'boolean' ? yes(this.row[column]) !== value : String(this.row[column] ?? '') !== String(value ?? ''))));
    if (Object.keys(changed).length > 0) this.answer.update('points_members', this.line, this.id, changed);
  }
}

/** A row of the ledger, as it is written. */
function entryValues(input: PostingInput, from: From, member: Key, entry: Entry): Record<string, never> {
  return {
    member_id: member,
    lot_id: entry.lot?.id ?? null,
    kind: entry.kind,
    points: entry.points,
    counts: entry.counts ?? 0,
    base: entry.base === undefined || entry.base === null ? null : moneyText(entry.base),
    rate: entry.rate === undefined || entry.rate === null ? null : String(entry.rate),
    per: entry.per ?? null,
    app: from.app,
    source_table: from.table,
    source_row: from.row,
    source_label: from.label,
    voucher_id: entry.voucher ?? null,
    reason: entry.reason ?? null,
    at: input.now,
  } as unknown as Record<string, never>;
}

/** Why a reward's voucher cannot be undone; null while nobody has used it, held it in an order or let it end. */
function unusedReason(voucher: Row, today: string): 'void' | 'expired' | 'used-up' | null {
  const status = textOf(voucher['status']);
  if (status === 'voided') return 'void';
  const lastDay = day(voucher['expires_on']);
  if (status === 'expired' || (lastDay !== null && lastDay < today)) return 'expired';
  return status !== 'issued' || usesLeft(voucher) < (wholeOf(voucher['uses_total']) ?? 1) ? 'used-up' : null;
}

const stateOf = (input: PostingInput): string => textOf(input.settings['points_state']) ?? 'off';
const memberOf = (input: PostingInput, answer: Answer, line: string, row: Row): Member => new Member(input, answer, line, row['id'] ?? null, row, read(input, 'lots'));

// ── an order is finished, and what is given back of it ───────────────────────

/** The finished order: the rate on what is still paid of it, less what it has already. */
export function earn(input: PostingInput, answer: Answer): void {
  if (input.phase === 'reverse') return unearn(input, answer);
  if (stateOf(input) !== 'on') return;
  const { settings, today } = input;
  for (const line of input.lines) {
    const base = money(line.inputs['base']);
    const members = read(input, 'member');
    const address = addressOf(line.inputs['email']);
    const row = members.find((one) => same(one['id'], line.inputs['member'])) ?? (textOf(line.inputs['member']) === null && address !== null ? members.find((one) => addressOf(one['email']) === address) : undefined);
    if (base === null || base < 0n || row === undefined) continue;
    const member = memberOf(input, answer, line.line, row);
    if (!member.active) continue;
    const from = { ...fromOf(input, line), table: input.source.table, row: input.source.row };
    const order = orderOf(read(input, 'mine'));
    const kept = order.earned + base - order.back;
    const per = textOf(settings['points_by']) === 'order' ? 'order' : 'money';
    // An order too small to earn says so in its rate, so a refund of it takes nothing back either.
    const rate = kept < (money(settings['points_from']) ?? 0n) ? '0' : (textOf(settings['points_each']) ?? '1');
    const points = worth(kept, rate, per) - order.points;
    if (points < 0) member.take(from, -points, [], () => member.lotOf(today), { kind: 'earn', base, rate, per }, true);
    else member.give(from, points, () => member.lotOf(day(line.inputs['on']) ?? today), { kind: 'earn', base, rate, per }, true);
    const orders = day(row['day_on']) === today ? whole(row['day_orders']) + 1 : 1;
    member.put({ last_at: input.now, last_app: from.app, day_on: today, day_orders: orders, ...(orders > MANY_ORDERS ? { many_on: today, many_orders: orders } : {}), ...member.level(read(input, 'levels'), read(input, 'people')) });
    member.save();
  }
}

/** The finish undone (by a manager, at the desk): the order has no points until it is finished again. */
function unearn(input: PostingInput, answer: Answer): void {
  const mine = read(input, 'mine');
  const wrote = written(input, 'points_entries').filter((row) => textOf(row['kind']) === 'earn');
  const base = wrote.reduce((total, row) => total + (money(row['base']) ?? 0n), 0n);
  const row = read(input, 'member').find((one) => wrote.some((entry) => same(entry['member_id'], one['id'])) || same(one['id'], orderOf(mine).member));
  const line = input.lines[0];
  if (line === undefined || row === undefined || wrote.length === 0) return;
  const member = memberOf(input, answer, line.line, row);
  const order = orderOf(mine);
  const points = Math.max(0, order.points - worth(order.earned - base - order.back, order.rate, order.per));
  const own = member.lots.filter((lot) => order.lots.some((id) => same(id, lot.id)));
  member.take({ ...fromOf(input, line), table: input.source.table, row: input.source.row }, points, own, () => own[0] ?? member.lotOf(input.today), { kind: 'earn', base: -base, rate: order.rate, per: order.per }, true);
  if (member.active) member.put(member.level(read(input, 'levels'), read(input, 'people')));
  member.save();
}

/**
 * Money given back on an order. Its part of the goods is what counts: of an
 * order of 119.00 with 100.00 of goods, 59.50 back is 50.00 of goods back.
 * Where the points are spent already, the rewards nobody used are undone
 * first; only then the balance goes below nothing, and the next order fills
 * it.
 */
export function giveBack(input: PostingInput, answer: Answer): void {
  const mine = read(input, 'mine');
  const order = orderOf(mine);
  const reverse = input.phase === 'reverse';
  const vouchers = read(input, 'vouchers');
  const row = read(input, 'member').find((one) => same(one['id'], order.member));
  let member: Member | null = null;
  for (const line of input.lines) {
    const place = line.inputs['order'] as unknown as { table?: string; row?: string } | null;
    const from: From = { ...fromOf(input, line), table: textOf(place?.table) ?? input.source.table, row: textOf(place?.row) ?? input.source.row };
    from.label ??= mine.map((one) => textOf(one['source_label'])).find((label) => label !== null) ?? null;
    from.app ??= mine.map((one) => textOf(one['app'])).find((app) => app !== null) ?? null;
    // How much of the goods comes back; where the provider would not send a refund, what its round took off is put on again.
    const base = reverse ? (line === input.lines[0] ? tookOff(input) : 0n) : shareOf(line);
    if (base <= 0n) continue;
    const change = reverse ? base : -base;
    order.back -= change;
    if (row === undefined) {
      // Nobody has earned on it yet. The money is noted, so an order finished later earns on what is left of it.
      if (reverse ? mine.length > 0 : stateOf(input) === 'on') answer.insert('points_entries', line.line, entryValues(input, from, null, { kind: 'return', points: 0, base: change }));
      continue;
    }
    const who = (member ??= memberOf(input, answer, line.line, row));
    const own = who.lots.filter((lot) => order.lots.some((id) => same(id, lot.id)));
    const points = worth(order.earned - order.back, order.rate, order.per) - order.points;
    order.points += points;
    const entry = { kind: 'return', base: change, rate: order.rate, per: order.per };
    if (points > 0) {
      who.give(from, points, () => own.find((lot) => lot.open) ?? who.lotOf(input.today), entry, true);
      continue;
    }
    if (!reverse) who.undoWhileBelow(from, vouchers, -points);
    who.take(from, -points, own, () => own[0] ?? who.lotOf(input.today), entry, true);
  }
  if (member === null) return;
  // Somebody who has left pays nothing more: what is still open in a reward goes too, one an open order holds as well.
  if (!member.active && member.balance < 0) {
    voidUnused(answer, member.line, vouchers, member);
    member.put({ left_owing: true });
  }
  if (member.active) member.put(member.level(read(input, 'levels'), read(input, 'people')));
  member.save();
}

/** The money a round of refunds took off an order: what is put on again when the provider would not send it. */
const tookOff = (input: PostingInput): bigint => -written(input, 'points_entries').filter((row) => textOf(row['kind']) === 'return').reduce((total, row) => total + (money(row['base']) ?? 0n), 0n);

/** The part of an order's goods a refund gives back. */
function shareOf(line: PostingLine): bigint {
  const [amount, goods, total] = [money(line.inputs['amount']), money(line.inputs['order_base']), money(line.inputs['order_total'])];
  if (amount === null || amount <= 0n || goods === null || goods <= 0n) return 0n;
  const share = total === null || total <= 0n ? amount : (amount * goods * 2n + total) / (total * 2n);
  return share > goods ? goods : share;
}

/**
 * Every reward of a member that lies unused is cancelled. One an open order
 * holds is cancelled when that order gives it back: its member's row says
 * something was still owed (`left_owing`), and each of their vouchers follows it.
 */
function voidUnused(answer: Answer, line: string, vouchers: readonly Row[], member: Member): void {
  for (const voucher of vouchers) if (same(voucher['points_member_id'], member.id) && textOf(voucher['status']) === 'issued') answer.also('vouchers', line, voucher['id'] ?? null, { status: 'voided' });
}

// ── joining ──────────────────────────────────────────────────────────────────

const TERMS_MAX = 30;

/**
 * Somebody said yes: a member from now on. Known by an address or a mobile;
 * somebody already known by one of them is not made twice, and gains what was
 * missing. A guest of an app's own older programme brings their points, once.
 */
export function join(input: PostingInput, answer: Answer): void {
  const terms = textOf(input.settings['points_terms_version'])?.slice(0, TERMS_MAX) ?? null;
  for (const line of input.lines) {
    const inputs = line.inputs;
    const asked = read(input, 'asked').find((row) => same(row['id'], inputs['asked']));
    const open = input.origin === 'public';
    const email = addressOf(inputs['email']);
    // Only an address is proved online: a mobile somebody typed there is nobody's yet.
    const mobile = open ? null : mobileOf(inputs['mobile']);
    if (stateOf(input) !== 'on' || terms === null) {
      answer.refuse(line.line, 'inactive');
      continue;
    }
    if (email === null && mobile === null) {
      answer.refuse(line.line, 'needs-customer');
      continue;
    }
    // The number is looked up as it came: one written another way would be a second member.
    if (mobile !== null && (mobile !== textOf(inputs['mobile']) || !MOBILE.test(mobile))) {
      answer.refuse(line.line, 'not-valid');
      continue;
    }
    const byEmail = email === null ? undefined : read(input, 'by_email').find((row) => addressOf(row['email']) === email);
    const byMobile = mobile === null ? undefined : read(input, 'by_mobile').find((row) => textOf(row['mobile']) === mobile);
    // The address is one member's and the number another's: a manager joins the two.
    if (byEmail !== undefined && byMobile !== undefined && !same(byEmail['id'], byMobile['id'])) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const known = byEmail ?? byMobile;
    // Whoever is known by a number that has another address already is somebody else.
    if (known !== undefined && email !== null && addressOf(known['email']) !== null && addressOf(known['email']) !== email) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const [kept, ever] = [Math.max(0, whole(inputs['kept'])), Math.max(0, whole(inputs['ever']))];
    const brings = wholeOf(inputs['kept']) !== null || wholeOf(inputs['ever']) !== null || textOf(inputs['old_number']) !== null;
    const old: Record<string, Scalar> = brings ? { old_table: input.source.table, old_row: input.source.row, old_number: textOf(inputs['old_number'])?.slice(0, 40) ?? null } : {};
    const app = textOf(inputs['app'])?.slice(0, 40) ?? null;
    const from: From = { ...fromOf(input, line), app };
    const name = nameOf(inputs['name']);
    const language = textOf(inputs['language'])?.slice(0, 12) ?? null;
    const label = `member ${line.line}`;
    const wasThere = known !== undefined;
    const row: Row = known ?? { id: null, email: null, state: 'active', balance: 0, ever: 0 };
    const member = new Member(input, answer, line.line, wasThere ? (known['id'] ?? null) : { '@row': label }, row, wasThere ? read(input, 'lots') : []);
    const address = email ?? addressOf(row['email']);
    const before = member.ever;
    member.ever += ever;
    const level = member.level(read(input, 'levels'), read(input, 'people'), address);
    member.ever = before;
    if (!wasThere) {
      answer.insert(
        'points_members',
        line.line,
        {
          ...(email === null ? {} : { email }),
          ...(mobile === null ? {} : { mobile }),
          name,
          language,
          joined_at: input.now,
          joined_in: app ?? 'offers',
          joined_by: open ? 'customer' : (textOf(inputs['by'])?.slice(0, 120) ?? 'staff'),
          terms_version: terms,
          ...old,
          ...level,
        },
        label,
      );
    } else {
      member.put({
        ...(addressOf(row['email']) === null && email !== null ? { email } : {}),
        ...(textOf(row['mobile']) === null && mobile !== null ? { mobile } : {}),
        ...(textOf(row['name']) === null && name !== null ? { name } : {}),
        ...(textOf(row['language']) === null && language !== null ? { language } : {}),
        ...(brings && textOf(row['old_row']) === null ? old : {}),
        ...level,
      });
    }
    if (kept > 0) member.give(from, kept, () => member.lotOf(input.today), { kind: 'bring' }, false);
    // What they had ever earned decides the level: a row of its own, with no points in it.
    if (ever > 0) member.entry(from, { kind: 'bring', points: 0, counts: ever });
    member.save();
    forget(answer, line.line, asked);
  }
}

/** The address, name, number and proof typed for a request are not kept once it is done: the member's row has what is needed. */
function forget(answer: Answer, line: string, asked: Row | undefined): void {
  if (asked === undefined) return;
  const typed = ['email', 'name', 'mobile', 'proof'].filter((column) => textOf(asked[column]) !== null);
  if (typed.length > 0) answer.update('points_actions', line, asked['id'] ?? null, Object.fromEntries(typed.map((column) => [column, null])));
}

// ── a reward ─────────────────────────────────────────────────────────────────

/** The member a request names: by the link staff send, or by the address (proved online, typed as the proof at a till). */
function named(input: PostingInput, line: PostingLine): Row | undefined {
  const link = line.inputs['member'];
  const address = addressOf(line.inputs['email']);
  const rows = read(input, 'member');
  if (textOf(link) !== null) return input.origin === 'public' ? undefined : rows.find((row) => same(row['id'], link));
  return address === null ? undefined : rows.find((row) => addressOf(row['email']) === address);
}

/** Whether what was typed at the till shows that the guest is who they say: the last three digits of the mobile, or the address. */
function proves(member: Row, proof: unknown): boolean {
  const typed = textOf(proof)?.trim() ?? '';
  const address = addressOf(member['email']);
  if (address !== null && addressOf(typed) === address) return true;
  const digits = (textOf(member['mobile']) ?? '').replace(/\D/g, '');
  return digits.length >= 6 && /^\d{3}$/.test(typed) && digits.endsWith(typed);
}

/** Points for a voucher, and a voucher nobody used for its points. */
export function swap(input: PostingInput, answer: Answer): void {
  const line = input.lines[0];
  if (line === undefined) return;
  const asked = read(input, 'asked').find((row) => same(row['id'], line.inputs['asked']));
  const row = named(input, line);
  if (row === undefined) return answer.refuse(line.line, 'needs-customer');
  const member = memberOf(input, answer, line.line, row);
  if (!member.active) return answer.refuse(line.line, 'void');
  const from = fromOf(input, line);
  if (textOf(line.inputs['kind']) === 'undo') {
    const voucher = read(input, 'voucher').find((one) => same(one['id'], line.inputs['voucher']));
    // Whatever was sent, only a reward of this member's own is undone.
    if (voucher === undefined || !same(voucher['points_member_id'], member.id)) return answer.refuse(line.line, 'not-allowed');
    const reason = unusedReason(voucher, input.today);
    if (reason !== null) return answer.refuse(line.line, reason);
    from.label ??= textOf(voucher['public_name'])?.slice(0, LABEL_MAX) ?? null;
    member.undo(from, voucher);
    member.save();
    return forget(answer, line.line, asked);
  }
  const state = stateOf(input);
  if (state !== 'on' && state !== 'ending') return answer.refuse(line.line, 'inactive');
  // Named by a number said aloud, a member has to show it is them. Whoever proved the address online has.
  if (input.origin !== 'public' && textOf(line.inputs['member']) !== null && !proves(row, line.inputs['proof'])) return answer.refuse(line.line, 'not-allowed');
  const reward = read(input, 'reward').find((one) => same(one['id'], line.inputs['reward']));
  const price = whole(reward?.['points']);
  if (reward === undefined || !yes(reward['active']) || price < 1) return answer.refuse(line.line, 'not-valid');
  if (member.balance < price) return answer.refuse(line.line, 'empty', String(Math.max(0, member.balance)));
  const label = `voucher ${line.line}`;
  // Which months it takes from, worked out before the voucher is written: the voucher carries it for an undo.
  const taken = new Map<string, number>();
  let rest = price;
  const lots = [...member.lots].sort((a, b) => ((a.ends ?? '9999') === (b.ends ?? '9999') ? (a.month < b.month ? -1 : 1) : (a.ends ?? '9999') < (b.ends ?? '9999') ? -1 : 1));
  for (const lot of lots) {
    const part = Math.min(rest, Math.max(0, lot.left));
    if (part <= 0) continue;
    taken.set(lot.month, part);
    rest -= part;
  }
  if (rest > 0) throw new Error('a balance its months do not add up to');
  const thing = textOf(reward['worth']) === 'thing';
  const language = textOf(row['language']);
  answer.insert(
    'vouchers',
    line.line,
    {
      worth: thing ? 'thing' : 'amount',
      ...(thing ? { what: reward['what'] ?? 'item', source_table: textOf(reward['source_table']) ?? '', source_row: textOf(reward['source_row']) ?? '', units: 1 } : { value: reward['value'] ?? null }),
      public_name: textOf(reward['name']) ?? '',
      uses_total: 1,
      expires_on: addDays(input.today, Math.max(1, wholeOf(reward['valid_days']) ?? 30)),
      ...(textOf(row['email']) === null ? {} : { holder_email: textOf(row['email']) }),
      ...(textOf(row['name']) === null ? {} : { holder_name: textOf(row['name']) }),
      ...(language === null ? {} : { language }),
      // A swap at the till is told in a mail of its own, with who did it: the code is on the ticket.
      quiet: input.origin !== 'public',
      min_spend: reward['min_spend'] ?? null,
      points_member_id: member.id as never,
      points_reward_id: reward['id'] ?? null,
      points_spent: price,
      points_lots: [...taken].map(([month, points]) => `${month}:${String(points)}`).join(','),
    },
    label,
  );
  from.label ??= textOf(reward['name'])?.slice(0, LABEL_MAX) ?? null;
  for (const [month, points] of taken) member.entry(from, { kind: 'swap', points: -points, lot: lots.find((lot) => lot.month === month)!, voucher: { '@row': label } });
  forget(answer, line.line, asked);
}

// ── leaving, by hand, and the end of a month's points ────────────────────────

/** What ends points: a member who leaves, a manager's hand, and a month whose last day has passed. */
export function closing(input: PostingInput, answer: Answer): void {
  const line = input.lines[0];
  if (line === undefined) return;
  const kind = textOf(line.inputs['kind']);
  const row = named(input, line);
  const from = fromOf(input, line);
  if (kind === 'end') {
    // One month's points reached their last day: whatever is left of them goes. Points somebody still owes are never brought down.
    const member = row === undefined ? null : memberOf(input, answer, line.line, row);
    const lot = member?.lots.find((one) => same(one.id, input.source.row));
    const points = member === null || lot === undefined ? 0 : Math.min(lot.left, Math.max(0, member.balance));
    if (points > 0) member!.entry(from, { kind: 'end', points: -points, lot: lot! });
    return;
  }
  if (row === undefined) return answer.refuse(line.line, 'needs-customer');
  const member = memberOf(input, answer, line.line, row);
  if (!member.active) return answer.refuse(line.line, 'void');
  if (kind === 'adjust') {
    const points = wholeOf(line.inputs['points']) ?? 0;
    const reason = textOf(line.inputs['reason']);
    if (points === 0 || Math.abs(points) > POINTS_MAX || reason === null) return answer.refuse(line.line, 'not-valid');
    // By hand nobody is put below nothing: only a refund may do that, for points it gave.
    if (points < 0 && member.balance + points < 0) return answer.refuse(line.line, 'empty', String(Math.max(0, member.balance)));
    if (points > 0) member.give(from, points, () => member.lotOf(input.today), { kind: 'adjust', reason }, false);
    else member.take(from, -points, [], () => member.lotOf(input.today), { kind: 'adjust', reason }, false);
    member.save();
    return;
  }
  if (kind !== 'leave') throw new Error(`an end of points of an unknown kind: ${String(kind)}`);
  // Below nothing, the rewards not used yet go too: nobody leaves with a reward they never paid for.
  const owing = member.balance < 0;
  if (owing) voidUnused(answer, line.line, read(input, 'vouchers'), member);
  for (const lot of member.lots) if (lot.left !== 0) member.entry(from, { kind: 'leave', points: -lot.left, lot });
  if (textOf(row['group_id']) !== null) letGo(answer, line.line, read(input, 'people'), row['group_id'], addressOf(row['email']));
  member.put({ ...GONE(input.now), ...(owing ? { left_owing: true } : {}) });
  member.save();
  forget(answer, line.line, read(input, 'asked').find((one) => same(one['id'], line.inputs['asked'])));
}

/** What is left of somebody who left: their number and the sums of their orders, and nothing that says who they were. */
const GONE = (now: string): Record<string, Scalar> => ({ state: 'left', left_at: now, email: null, mobile: null, name: null, language: null, old_table: null, old_row: null, old_number: null, level_id: null, group_id: null, last_app: null, many_on: null, many_orders: null, day_on: null, day_orders: null });

// ── one person, twice a member ───────────────────────────────────────────────

/** The most entries that move in one save: an answer holds five hundred rows. */
export const MERGE_ENTRIES_MAX = 400;

/**
 * One person who joined twice (a mobile at the till, an address online): the
 * second member's months and every entry move to the first, each with its own
 * end, and the second is no member any more. The refund of an old order finds
 * the one who stays.
 */
export function merge(input: PostingInput, answer: Answer): void {
  const line = input.lines[0];
  if (line === undefined) return;
  const both = read(input, 'member');
  const [stays, goes] = [both.find((row) => same(row['id'], line.inputs['member'])), both.find((row) => same(row['id'], line.inputs['other']))];
  if (stays === undefined || goes === undefined) return answer.refuse(line.line, 'needs-customer');
  if (same(stays['id'], goes['id'])) return answer.refuse(line.line, 'not-allowed');
  const [member, other] = [memberOf(input, answer, line.line, stays), memberOf(input, answer, line.line, goes)];
  if (!member.active || !other.active) return answer.refuse(line.line, 'void');
  const entries = read(input, 'entries').filter((row) => same(row['member_id'], goes['id']));
  if (entries.length > MERGE_ENTRIES_MAX) return answer.refuse(line.line, 'over-limit');
  const into = new Map<string, Scalar>();
  for (const lot of other.lots) {
    const there = member.lots.find((one) => one.month === lot.month);
    if (there === undefined) {
      answer.update('points_lots', line.line, lot.id as Scalar, { member_id: stays['id'] ?? null });
      continue;
    }
    into.set(String(lot.id), there.id as Scalar);
    // Two lots of one month are one: with the later end of the two, and open while either is.
    const ends = there.ends === null || lot.ends === null ? null : there.ends > lot.ends ? there.ends : lot.ends;
    if (ends !== there.ends || (lot.open && !there.open)) answer.update('points_lots', line.line, there.id as Scalar, { ends_on: ends, ...(lot.open && !there.open ? { state: 'open' } : {}) });
  }
  for (const row of entries) {
    const lot = into.get(String(row['lot_id']));
    answer.update('points_entries', line.line, row['id'] ?? null, { member_id: stays['id'] ?? null, ...(lot === undefined ? {} : { lot_id: lot }) });
  }
  for (const voucher of read(input, 'vouchers')) if (same(voucher['points_member_id'], goes['id'])) answer.update('vouchers', line.line, voucher['id'] ?? null, { points_member_id: stays['id'] ?? null });
  const people = read(input, 'people');
  if (textOf(goes['group_id']) !== null) letGo(answer, line.line, people, goes['group_id'], addressOf(goes['email']));
  // The one who goes gives up the address and the number first: each is one member's.
  other.put(GONE(input.now));
  other.save();
  const email = addressOf(stays['email']) ?? addressOf(goes['email']);
  member.ever += other.ever;
  member.balance += other.balance;
  const later = (column: string): Scalar => ((textOf(goes[column]) ?? '') > (textOf(stays[column]) ?? '') ? (goes[column] ?? null) : (stays[column] ?? null));
  const newer = later('last_at') !== (stays['last_at'] ?? null);
  member.put({
    ...Object.fromEntries((['email', 'mobile', 'name', 'language'] as const).flatMap((column) => (textOf(stays[column]) === null && textOf(goes[column]) !== null ? [[column, goes[column] ?? null]] : []))),
    ...(textOf(stays['old_row']) === null && textOf(goes['old_row']) !== null ? { old_table: goes['old_table'] ?? null, old_row: goes['old_row'] ?? null, old_number: goes['old_number'] ?? null } : {}),
    ...(newer ? { last_at: goes['last_at'] ?? null, last_app: goes['last_app'] ?? null } : {}),
    ...member.level(read(input, 'levels'), people.filter((one) => addressOf(one['email']) !== null), email),
  });
  member.save();
}
