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
import { addDays, addMonths, toInstant } from './dates.ts';
import { letGo, takeIn, unname } from './groups.ts';
import { Answer, read, same, textOf, wholeOf, written, yes, type ProofLine, type Row, type Scalar } from './ledger.ts';
import { usesLeft } from './uses.ts';

/** A link to a row this same answer makes, or to one that is there. */
type Key = Scalar | { '@row': string };

/** Money inside this ledger is worked at four decimals: a refund's share of an order rarely falls on a cent. */
const SCALE = 4;
const CENT = 10n ** BigInt(SCALE - 2);
/** The decimals a rate is read to: 1.5 points a euro. */
const RATE = 3;
/** An undone swap whose month has ended since: its points are good for so many days more, in a lot of their own. */
const GIVEN_BACK_DAYS = 30;
/** More orders than this for one member on one day are shown to the manager. */
export const MANY_ORDERS = 5;
/** The most points one entry writes, and the most a member has or has ever earned: figures a database column holds, sums of them too. */
const POINTS_MAX = 1_000_000_000;
export const HELD_MAX = 2_000_000_000;
/** What may still be added where nobody said how much was ever earned. */
const HELD_SAFE = 100_000_000;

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
  let [earned, back, points, counts] = [0n, 0n, 0, 0];
  let [rate, per]: [unknown, string | null] = [null, null];
  let member: Scalar = null;
  const lots: Scalar[] = [];
  /** The order's points by month: what it earned there, less what went back. */
  const inLot = new Map<string, number>();
  for (const row of rows) {
    const kind = textOf(row['kind']);
    if (kind !== 'earn' && kind !== 'return') continue;
    const base = money(row['base']) ?? 0n;
    if (kind === 'earn') earned += base;
    else back -= base;
    points += whole(row['points']);
    counts += whole(row['counts']);
    if (textOf(row['lot_id']) !== null) inLot.set(String(row['lot_id']), (inLot.get(String(row['lot_id'])) ?? 0) + whole(row['points']));
    if (kind === 'earn' && base > 0n) [rate, per] = [row['rate'], textOf(row['per'])];
    if (kind === 'earn' && textOf(row['member_id']) !== null) member = row['member_id'] ?? null;
    if (kind === 'earn' && textOf(row['lot_id']) !== null) lots.push(row['lot_id']!);
  }
  return { earned, back, points, counts, rate, per, member, lots, inLot };
}

interface Lot {
  id: Key;
  month: string;
  ends: string | null;
  open: boolean;
  left: number;
  /** The points that ended here with nobody having used them. */
  ended: number;
  /** The points that were lost here when the member left. */
  lost: number;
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
  /** For staff. */
  reason?: string | null;
  /** For the member themselves. */
  said?: string | null;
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

/** A swap and its undoing are told by the reward's name, which the member knows. The ticket or order an app names is for staff. */
function named(from: From, reward: unknown): { from: From; reason: string | null } {
  const name = textOf(reward)?.slice(0, LABEL_MAX) ?? null;
  return { from: { ...from, label: name ?? from.label }, reason: name === null || from.label === name ? null : from.label };
}

/** One member, as a call goes: what the rows say, then what this answer has done to it so far. */
class Member {
  readonly lots: Lot[];
  balance: number;
  ever: number;
  /** How much of what is written may still count for the level; null for all of it. Whoever left and came back started again, so an older order takes nothing off that. */
  counted: number | null = null;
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
      .map((lot) => ({ id: lot['id'] ?? null, month: textOf(lot['month']) ?? '', ends: day(lot['ends_on']), open: textOf(lot['state']) !== 'ended', left: whole(lot['points_left']), ended: Math.max(0, -whole(lot['ended'])), lost: Math.max(0, -whole(lot['lost'])) }));
    // Joined into another member whose own row this call did not read: their months say what they have.
    if (this.elsewhere) this.balance = this.lots.reduce((total, lot) => total + lot.left, 0);
  }
  /** Whether only the member's months were read, and not their own row (`standsFor`). */
  get elsewhere(): boolean {
    return yes(this.row['elsewhere']);
  }
  /** How many points more the member can have. */
  room(): number {
    return Math.max(0, this.elsewhere ? Math.min(HELD_SAFE, HELD_MAX - Math.max(0, this.balance)) : HELD_MAX - Math.max(this.balance, this.ever, ...this.lots.map((lot) => lot.left)));
  }
  get active(): boolean {
    // Whoever asked to be forgotten is nobody any more: the row is left with its sums.
    return (textOf(this.row['state']) ?? 'active') === 'active' && !yes(this.row['forgotten']);
  }
  /** The lots in the order points are taken from them: the one that ends first, then the older one. */
  private first(): Lot[] {
    return [...this.lots].sort((a, b) => ((a.ends ?? '9999') === (b.ends ?? '9999') ? (a.month < b.month ? -1 : 1) : (a.ends ?? '9999') < (b.ends ?? '9999') ? -1 : 1));
  }
  entry(from: From, entry: Entry): void {
    const lot = entry.lot ?? null;
    if (lot !== null) lot.left += entry.points;
    if (lot !== null && entry.kind === 'end') lot.ended -= entry.points;
    if (lot !== null && entry.kind === 'leave') lot.lost -= entry.points;
    const said = entry.counts ?? 0;
    const counts = this.counted === null ? said : Math.sign(said) * Math.min(Math.abs(said), this.counted);
    if (this.counted !== null) this.counted -= Math.abs(counts);
    this.balance += entry.points;
    this.ever += counts;
    this.answer.insert('points_entries', this.line, entryValues(this.input, from, this.id, { ...entry, counts }));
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
    // A month that has ended stays ended: it ends once, and what is put into it after that would never end.
    if (found !== undefined) return found.open ? found : this.fresh(lasts(month));
    return this.made(month, lasts(month));
  }
  private made(month: string, ends: string | null): Lot {
    const label = `lot ${this.line} ${month}`;
    const remind = this.remind(ends);
    this.answer.insert('points_lots', this.line, { member_id: this.id as never, month, ends_on: ends, ...(remind === null ? {} : { remind_on: remind }) }, label);
    const made: Lot = { id: { '@row': label }, month, ends, open: true, left: 0, ended: 0, lost: 0 };
    this.lots.push(made);
    return made;
  }
  /** A lot of its own for a day (`2027-03-14`), beside those of the months, ending when it is told to. */
  private fresh(ends: string | null): Lot {
    const there = this.lots.find((lot) => lot.open && lot.ends === ends && lot.month.startsWith(this.input.today));
    return there ?? this.made(this.unused(this.input.today), ends);
  }
  /** A name no lot of the member has yet: the day, then the day and a number. */
  unused(day: string): string {
    let name = day;
    for (let n = 2; this.lots.some((lot) => lot.month === name); n += 1) name = `${day}.${String(n)}`;
    return name;
  }
  private remind(ends: string | null): string | null {
    const before = wholeOf(this.input.settings['points_warn_days']) ?? 0;
    const on = ends === null || before <= 0 ? null : addDays(ends, -before);
    return on !== null && on > this.input.today ? on : null;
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
  /**
   * Points an order gives back. What it earned that ended with nobody having
   * used it is gone already: it is written as given back and no longer as
   * ended, which takes nothing from the member. The same goes for points that
   * were lost by leaving, whichever order brought them. The rest is still
   * there, or was used, and comes off what they have. Answers that rest.
   */
  gone(from: From, points: number, order: ReturnType<typeof orderOf>, entry: Omit<Entry, 'points' | 'lot' | 'counts'>): { rest: number; said: boolean } {
    let [rest, said] = [points, false];
    for (const lot of this.lots) {
      const part = Math.min(rest, lot.ended, order.inLot.get(String(lot.id)) ?? 0);
      if (part <= 0) continue;
      this.entry(from, { ...entry, base: said ? null : (entry.base ?? null), points: -part, counts: -part, lot });
      this.entry(from, { kind: 'end', points: part, lot });
      order.inLot.set(String(lot.id), (order.inLot.get(String(lot.id)) ?? 0) - part);
      [rest, said] = [rest - part, true];
    }
    for (const lot of this.lots) {
      const part = Math.min(rest, lot.lost);
      if (part <= 0) continue;
      this.entry(from, { ...entry, base: said ? null : (entry.base ?? null), points: -part, counts: -part, lot });
      this.entry(from, { kind: 'leave', points: part, lot });
      [rest, said] = [rest - part, true];
    }
    return { rest, said };
  }
  /** A swap undone: its points go back to the months they came from, and the voucher can no longer be used. */
  undo(by: From, voucher: Row): void {
    const { from, reason } = named(by, voucher['public_name']);
    const parts = (textOf(voucher['points_lots']) ?? '').split(',').flatMap((part) => {
      const match = /^(\d{4}-\d{2}(?:-\d{2}(?:\.\d+)?)?):(\d+)$/.exec(part);
      return match === null ? [] : [{ month: match[1]!, points: Number(match[2]) }];
    });
    for (const { month, points } of parts) {
      const own = this.lots.find((one) => one.month === month);
      const lot = own !== undefined && own.open && (own.ends ?? '9999') >= this.input.today ? own : this.fresh(addDays(this.input.today, GIVEN_BACK_DAYS));
      this.entry(from, { kind: 'undo', points, lot, voucher: voucher['id'] ?? null, reason });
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
  /** Every month brought to nothing: what was there is lost, and what was owed is owed no longer. */
  letDown(from: From): void {
    for (const lot of this.lots) if (lot.left !== 0) this.entry(from, { kind: 'leave', points: -lot.left, lot });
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
    // A row made by this answer has it all; one that was not read cannot be changed, and follows with the next order.
    if (this.elsewhere || (typeof this.id === 'object' && this.id !== null)) return;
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
    said: entry.said ?? null,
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
/**
 * The member a row stands for. Two members who are one person were joined:
 * the row that went names the one who stays (`merged_into`), and whatever is
 * found by it — a link on an order still open, the address that was dropped —
 * is theirs. The one who stays names itself. Where that row was not read
 * (an order names the old one, by a link alone) only its months were, and
 * the level follows with the next order.
 */
function standsFor(row: Row | undefined, rows: readonly Row[]): Row | undefined {
  const into = row?.['merged_into'] ?? null;
  if (row === undefined || textOf(into) === null || same(into, row['id'])) return row;
  return rows.find((one) => same(one['id'], into)) ?? { id: into, state: 'active', elsewhere: true };
}
const hasLeft = (row: Row): boolean => textOf(row['state']) === 'left';
/** The count of a member's orders on one day, kept as `2027-03-14:3`. */
const ordersOn = (row: Row, today: string): number => (textOf(row['day_orders'])?.startsWith(`${today}:`) === true ? Number(textOf(row['day_orders'])!.slice(today.length + 1)) || 0 : 0);
const memberOf = (input: PostingInput, answer: Answer, line: string, row: Row): Member => new Member(input, answer, line, row['id'] ?? null, row, read(input, 'lots'));

// ── the rate, and the rates before it ────────────────────────────────────────

/** A rule points were earned by, and the moment it began; none for the first one known. */
interface Rule {
  since: string | null;
  by: 'money' | 'order';
  each: string;
  from: string;
}
/** A page may have stood open while the rate changed: what it showed so long ago is still true for the order. */
const PAGE_OPEN_MS = 60 * 60_000;
/** An order finished later than this after it was made goes by the oldest rule kept. */
const RATES_DAYS = 400;
const RATES_MAX = 60;

const ruleOf = (by: unknown, each: unknown, from: unknown, since: string | null = null): Rule => ({ since, by: textOf(by) === 'order' ? 'order' : 'money', each: textOf(each) ?? '1', from: textOf(from) ?? '0' });
const alike = (one: Rule, two: Rule): boolean => one.by === two.by && money(one.each) === money(two.each) && money(one.from) === money(two.from);
/** The rules so far, the oldest first. What cannot be read is as good as none. */
function rulesOf(kept: unknown): Rule[] {
  let list: unknown;
  try {
    list = JSON.parse(textOf(kept) ?? '[]');
  } catch {
    return [];
  }
  return Array.isArray(list) ? list.flatMap((one: Record<string, unknown> | null) => (one === null || typeof one !== 'object' ? [] : [ruleOf(one['by'], one['each'], one['from'], textOf(one['since']))])) : [];
}

/**
 * The rule an order earns by. Today's, unless the app says when the order was
 * made: then the one in force at that moment. What the page showed is taken
 * where it is a rule that was in force then or shortly before; anything else
 * an app or a browser says is not listened to, and refuses nothing.
 */
function ruleFor(input: PostingInput, line: PostingLine): Rule {
  const now = ruleOf(input.settings['points_by'], input.settings['points_each'], input.settings['points_from']);
  const at = toInstant(line.inputs['rated_at']);
  const rules = rulesOf(input.settings['points_rates']);
  if (at === null || rules.length === 0) return now;
  const began = rules.map((rule) => toInstant(rule.since) ?? -Infinity);
  const then = began.reduce((found, since, index) => (since <= at ? index : found), 0);
  const shown = rules
    .slice(0, then + 1)
    .filter((_, index) => (began[index + 1] ?? Infinity) > at - PAGE_OPEN_MS)
    .reverse()
    .find((rule) => saidSo(line, rule));
  const rule = shown ?? rules[then]!;
  // The last one is the settings' own. Where the two differ, a change was not written down, and today's rate is the one known.
  return rule === rules.at(-1) && shown === undefined && !alike(rule, now) ? now : rule;
}
/** Whether a rule is the one the page showed: every figure that was sent is its own, and one was. */
function saidSo(line: PostingLine, rule: Rule): boolean {
  const { rate, rate_by: by, rate_from: from } = line.inputs;
  const sent = [rate, by, from].map((value) => textOf(value) !== null);
  return sent.includes(true) && (!sent[0] || money(rate) === money(rule.each)) && (!sent[1] || textOf(by) === rule.by) && (!sent[2] || money(from) === money(rule.from));
}

/**
 * The rate is written down with its moment, so that an order made before a
 * change goes by the one it was promised. A change typed on the Points page is
 * a row of its own that names the three figures: they are set here, in the
 * same save. Switching on, and the clock's own first look at a program that
 * is on already, name none: the settings' own are written down.
 */
export function keepRate(input: PostingInput, answer: Answer): void {
  const line = input.lines[0];
  const row = read(input, 'book')[0];
  if (input.phase === 'reverse' || line === undefined || row === undefined) return;
  const { by = null, each = null, from = null } = line.inputs;
  const typed = by !== null || each !== null || from !== null;
  const old = ruleOf(row['points_by'], row['points_each'], row['points_from']);
  const next = typed ? ruleOf(by ?? old.by, each ?? old.each, from ?? old.from) : old;
  const set: Record<string, Scalar> = typed ? { points_by: next.by, points_each: next.each, points_from: next.from } : {};
  const rules = rulesOf(row['points_rates']);
  // Nobody was promised a rate while there were no points yet: the first one known is the one they start with.
  const starting = rules.length === 0 && typed && textOf(row['points_state']) === 'off';
  const all = [...rules];
  if (!starting) for (const rule of [old, next]) if (all.length === 0 || !alike(all.at(-1)!, rule)) all.push({ ...rule, since: all.length === 0 ? null : input.now });
  const oldest = (toInstant(input.now) ?? 0) - RATES_DAYS * 86_400_000;
  // A rule goes once the one after it has been in force for long enough.
  const kept = all.filter((_, index) => index === all.length - 1 || (toInstant(all[index + 1]!.since) ?? 0) >= oldest).slice(-RATES_MAX);
  if (!typed && all.length === rules.length) return;
  answer.update('settings', line.line, row['id'] ?? null, { ...set, ...(all.length === rules.length ? {} : { points_rates: JSON.stringify(kept) }) });
}

// ── an order is finished, and what is given back of it ───────────────────────

/** The finished order: the rate on what is still paid of it, less what it has already. */
export function earn(input: PostingInput, answer: Answer): void {
  if (input.phase === 'reverse') return unearn(input, answer);
  if (stateOf(input) !== 'on') return;
  const { today } = input;
  for (const line of input.lines) {
    const base = money(line.inputs['base']);
    const members = [...read(input, 'member'), ...read(input, 'named')];
    const address = addressOf(line.inputs['email']);
    const row = standsFor(members.find((one) => same(one['id'], line.inputs['member'])) ?? (textOf(line.inputs['member']) === null && address !== null ? members.find((one) => addressOf(one['email']) === address) : undefined), members);
    if (base === null || base < 0n || row === undefined) continue;
    const member = memberOf(input, answer, line.line, row);
    if (!member.active) continue;
    const from = { ...fromOf(input, line), table: input.source.table, row: input.source.row };
    const order = orderOf(read(input, 'mine'));
    const kept = order.earned + base - order.back;
    const rule = ruleFor(input, line);
    const per = rule.by;
    // An order too small to earn says so in its rate, so a refund of it takes nothing back either.
    const rate = kept < (money(rule.from) ?? 0n) ? '0' : rule.each;
    const worthNow = worth(kept, rate, per) - order.points;
    // The sale stands whatever the points come to: past what a member can have, nothing is added, and staff are told.
    const points = Math.min(worthNow, member.room());
    if (points < worthNow) answer.note(line.line, 'to-check');
    if (points < 0) member.counted = Math.max(0, member.ever);
    if (points < 0) member.take(from, -points, [], () => member.lotOf(today), { kind: 'earn', base, rate, per }, true);
    else member.give(from, points, () => member.lotOf(day(line.inputs['on']) ?? today), { kind: 'earn', base, rate, per }, true);
    const orders = ordersOn(row, today) + 1;
    member.put({ last_at: input.now, last_app: from.app, day_orders: `${today}:${String(orders)}`, ...(orders > MANY_ORDERS ? { many_on: today } : {}), ...(member.elsewhere ? {} : member.level(read(input, 'levels'), read(input, 'people'))) });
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
  member.counted = Math.max(0, member.ever);
  const order = orderOf(mine);
  const points = Math.max(0, order.points - worth(order.earned - base - order.back, order.rate, order.per));
  const own = member.lots.filter((lot) => order.lots.some((id) => same(id, lot.id)));
  const from = { ...fromOf(input, line), table: input.source.table, row: input.source.row };
  const entry = { kind: 'earn', base: -base, rate: order.rate, per: order.per };
  const { rest, said } = member.gone(from, points, order, entry);
  if (rest > 0 || !said) member.take(from, rest, own, () => own[0] ?? member.lotOf(input.today), said ? { ...entry, base: null } : entry, true);
  if (member.active) member.put(member.level(read(input, 'levels'), read(input, 'people')));
  member.save();
}

/**
 * Money given back on an order. Its part of the goods is what counts: of an
 * order of 119.00 with 100.00 of goods, 59.50 back is 50.00 of goods back.
 * Points of the order that ended unused are gone already and are not asked
 * for. Where the rest is spent, the rewards nobody used are undone first;
 * only then the balance goes below nothing, and the next order fills it.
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
      // While points are off as well: they may be on again by then.
      if (!reverse || mine.length > 0) answer.insert('points_entries', line.line, entryValues(input, from, null, { kind: 'return', points: 0, base: change }));
      continue;
    }
    const who = (member ??= memberOf(input, answer, line.line, row));
    // What came off the level for this order: all its points, or less where the member had left in between.
    who.counted ??= !reverse ? Math.max(0, who.ever) : order.counts === order.points ? null : -written(input, 'points_entries').filter((one) => textOf(one['kind']) === 'return').reduce((total, one) => total + whole(one['counts']), 0);
    const own = who.lots.filter((lot) => order.lots.some((id) => same(id, lot.id)));
    const worthNow = worth(order.earned - order.back, order.rate, order.per) - order.points;
    const entry = { kind: 'return', base: change, rate: order.rate, per: order.per };
    if (reverse) {
      // The refund was not sent: the order has the points of what is kept of it again, whichever of two refunds took the
      // last one, and what had ended before it has ended still.
      let rest = Math.max(0, worthNow);
      let said = false;
      for (const row of written(input, 'points_entries').filter((one) => ['end', 'leave'].includes(textOf(one['kind']) ?? '') && whole(one['points']) > 0)) {
        const lot = who.lots.find((one) => same(one.id, row['lot_id']));
        const part = Math.min(rest, whole(row['points']));
        if (lot === undefined || part <= 0) continue;
        who.entry(from, { ...entry, base: said ? null : change, points: part, counts: part, lot });
        who.entry(from, { kind: textOf(row['kind'])!, points: -part, lot });
        [rest, said] = [rest - part, true];
      }
      rest = Math.min(rest, who.room());
      if (rest > 0 || !said) who.give(from, rest, () => own.find((lot) => lot.open) ?? who.lotOf(input.today), said ? { ...entry, base: null } : entry, true);
      continue;
    }
    // Never more points for a refund: an order whose points were cut at what a member can have has fewer than its money says.
    const points = Math.max(0, -worthNow);
    order.points -= points;
    const { rest, said } = who.gone(from, points, order, entry);
    who.undoWhileBelow(from, vouchers, rest);
    if (rest > 0 || !said) who.take(from, rest, own, () => own[0] ?? who.lotOf(input.today), said ? { ...entry, base: null } : entry, true);
  }
  if (member === null) return;
  // Somebody who has left pays nothing more: what is still open in a reward goes too, one an open order holds as well.
  if (!member.active && member.balance < 0) {
    voidUnused(answer, member.line, vouchers, member);
    member.put({ left_owing: true });
  }
  // Whoever left is still known for a while: longer where something is owed.
  if (!member.active && textOf(member.row['kept_until']) !== null) {
    const left = day(member.row['left_at']) ?? input.today;
    member.put({ kept_until: knownUntil(left, member.row['last_swap'], member.balance < 0) ?? left, ...(member.balance < 0 ? {} : { left_owing: false }) });
  }
  if (member.active) member.put(member.level(read(input, 'levels'), read(input, 'people')));
  member.save();
}

/** The money a round of refunds took off an order: what is put on again when the provider would not send it. */
const tookOff = (input: PostingInput): bigint => -written(input, 'points_entries').filter((row) => textOf(row['kind']) === 'return').reduce((total, row) => total + (money(row['base']) ?? 0n), 0n);

/**
 * The part of an order's goods a refund gives back. Where the app says how
 * much of the money is for goods, that is what counts, against what the goods
 * cost the customer; else the money's part of the whole order.
 */
function shareOf(line: PostingLine): bigint {
  const said = money(line.inputs['goods']);
  if (said !== null) {
    const [back, base] = [money(line.inputs['amount']) ?? said, money(line.inputs['order_base']) ?? 0n];
    const cost = money(line.inputs['order_goods']) ?? base;
    const part = said > back ? back : said;
    if (part <= 0n || base <= 0n || cost <= 0n) return 0n;
    const share = (part * base * 2n + cost) / (cost * 2n);
    return share > base ? base : share;
  }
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
    const byEmail = email === null ? undefined : whoStays(input, read(input, 'by_email').find((row) => addressOf(row['email']) === email));
    const byMobile = mobile === null ? undefined : whoStays(input, read(input, 'by_mobile').find((row) => textOf(row['mobile']) === mobile));
    // The number of somebody who left stands in nobody's way: what they owed comes along with it.
    const before = byMobile !== undefined && hasLeft(byMobile) && byEmail !== undefined && !same(byEmail['id'], byMobile['id']) ? byMobile : undefined;
    // The address is one member's and the number another's: a manager joins the two.
    if (before === undefined && byEmail !== undefined && byMobile !== undefined && !same(byEmail['id'], byMobile['id'])) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const known = byEmail ?? byMobile;
    // Known by the number alone, and an address comes with it: an address opens the account online, so nobody at a desk
    // puts one on it. The guest joins by the address, and a manager joins the two.
    if (byMobile !== undefined && !hasLeft(byMobile) && byEmail === undefined && email !== null) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const [kept, ever] = [Math.max(0, whole(inputs['kept'])), Math.max(0, whole(inputs['ever']))];
    const brings = wholeOf(inputs['kept']) !== null || wholeOf(inputs['ever']) !== null || textOf(inputs['old_number']) !== null;
    const old: Record<string, Scalar> = brings ? { old_table: input.source.table, old_row: input.source.row, old_number: textOf(inputs['old_number'])?.slice(0, 40) ?? null } : {};
    if (kept > POINTS_MAX || ever > POINTS_MAX) {
      answer.refuse(line.line, 'over-limit');
      continue;
    }
    const app = textOf(inputs['app'])?.slice(0, 40) ?? null;
    const from: From = { ...fromOf(input, line), app };
    const name = nameOf(inputs['name']);
    const language = textOf(inputs['language'])?.slice(0, 12) ?? null;
    const label = `member ${line.line}`;
    const wasThere = known !== undefined;
    const row: Row = known ?? { id: null, email: null, state: 'active', balance: 0, ever: 0 };
    const member = new Member(input, answer, line.line, wasThere ? (known['id'] ?? null) : { '@row': label }, row, wasThere ? read(input, 'lots') : []);
    if (Math.max(kept, ever) > member.room()) {
      answer.refuse(line.line, 'over-limit');
      continue;
    }
    // Somebody who left comes back to their own row, with what they owed. Found by the number, they have the address they give now.
    const back = wasThere && hasLeft(row);
    const moved = back && email !== null && addressOf(row['email']) !== email;
    const again: Record<string, Scalar> = back ? { state: 'active', merged_into: null, kept_until: null, left_owing: false, terms_version: terms, ...(moved ? { email, address_too: email } : {}) } : {};
    const address = wasThere && !moved ? addressOf(row['email']) : email;
    const had = member.ever;
    member.ever += ever;
    const level = member.level(read(input, 'levels'), read(input, 'people'), address);
    member.ever = had;
    if (!wasThere) {
      answer.insert(
        'points_members',
        line.line,
        {
          ...(email === null ? {} : { email, address_too: email }),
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
        ...again,
        ...(textOf(row['mobile']) === null && mobile !== null ? { mobile } : {}),
        ...(textOf(row['name']) === null && name !== null ? { name } : {}),
        ...(textOf(row['language']) === null && language !== null ? { language } : {}),
        ...(brings && textOf(row['old_row']) === null ? old : {}),
        ...level,
      });
    }
    if (before !== undefined && textOf(row['mobile']) === null) takeOver(input, answer, line.line, from, member, before);
    if (kept > 0) member.give(from, kept, () => member.lotOf(input.today), { kind: 'bring' }, false);
    // What they had ever earned decides the level: a row of its own, with no points in it.
    if (ever > 0) member.entry(from, { kind: 'bring', points: 0, counts: ever });
    member.save();
  }
}

/** The number of a row somebody left is another member's from now on, and what was owed there with it. */
function takeOver(input: PostingInput, answer: Answer, line: string, from: From, member: Member, left: Row): void {
  const old = memberOf(input, answer, line, left);
  const owed = Math.max(0, -old.balance);
  old.letDown(from);
  old.put({ email: null, mobile: null, address_too: null, kept_until: null });
  old.save();
  if (owed > 0) member.take(from, owed, [], () => member.lotOf(input.today), { kind: 'bring' }, false);
}

/** Who a row found by an address or a number stands for. Where that member left or was forgotten, the row is nobody's but its own. */
function whoStays(input: PostingInput, row: Row | undefined): Row | undefined {
  const stays = standsFor(row, read(input, 'stays'));
  return stays === row || (stays !== undefined && !yes(stays['elsewhere']) && textOf(stays['state']) === 'active' && !yes(stays['forgotten'])) ? stays : row;
}

/** The address, name, number and proof typed for a request are not kept once it is done: the member's row has what is needed. */
export function wipe(input: PostingInput, answer: Answer): void {
  for (const line of input.lines) {
    const asked = read(input, 'asked').find((row) => same(row['id'], line.inputs['asked']));
    const typed = ['email', 'name', 'mobile', 'proof'].filter((column) => textOf(asked?.[column]) !== null);
    if (asked !== undefined && typed.length > 0) answer.update('points_actions', line.line, asked['id'] ?? null, Object.fromEntries(typed.map((column) => [column, null])));
  }
}

// ── a reward ─────────────────────────────────────────────────────────────────

/** The member a request names: by the link staff send, or by the address (proved online, typed as the proof at a till). Whoever left is found by no address. */
function whoAsks(input: PostingInput, line: PostingLine): Row | undefined {
  const link = line.inputs['member'];
  const address = addressOf(line.inputs['email']);
  const rows = read(input, 'member');
  if (textOf(link) !== null) return input.origin === 'public' ? undefined : rows.find((row) => same(row['id'], link));
  const found = address === null ? undefined : standsFor(rows.find((row) => addressOf(row['email']) === address), rows);
  return found === undefined || hasLeft(found) ? undefined : found;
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
  const row = whoAsks(input, line);
  if (row === undefined) return answer.refuse(line.line, 'needs-customer');
  const undoing = textOf(line.inputs['kind']) === 'undo';
  // What was typed is looked at before anything else can refuse: a right one is no try, whatever comes of the swap. By what is known of whoever was joined into them as well.
  const typed = !undoing && input.origin !== 'public' && textOf(line.inputs['proof']) !== null;
  const shown = typed && [row, ...read(input, 'others')].some((one) => proves(one, line.inputs['proof']));
  if (typed) answer.proved(line.line, shown);
  const member = memberOf(input, answer, line.line, row);
  if (!member.active) return answer.refuse(line.line, 'void');
  const from = fromOf(input, line);
  if (undoing) {
    const voucher = read(input, 'voucher').find((one) => same(one['id'], line.inputs['voucher']));
    // Whatever was sent, only a reward of this member's own is undone.
    if (voucher === undefined || !same(voucher['points_member_id'], member.id)) return answer.refuse(line.line, 'not-allowed');
    const reason = unusedReason(voucher, input.today);
    if (reason !== null) return answer.refuse(line.line, reason);
    member.undo(from, voucher);
    return member.save();
  }
  const state = stateOf(input);
  if (state !== 'on' && state !== 'ending') return answer.refuse(line.line, 'inactive');
  // Named by a number said aloud, a member has to show it is them, unless whoever serves them reads their details anyway. Whoever proved the address online has shown it.
  if (input.origin !== 'public' && (line as ProofLine).known !== true && textOf(line.inputs['member']) !== null && !shown) return answer.refuse(line.line, 'not-allowed');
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
  // Proved online, the reward is good at the address that was proved: one dropped when two members were joined as well.
  const holder = (input.origin === 'public' ? addressOf(line.inputs['email']) : null) ?? textOf(row['email']);
  answer.insert(
    'vouchers',
    line.line,
    {
      worth: thing ? 'thing' : 'amount',
      ...(thing ? { what: reward['what'] ?? 'item', source_table: textOf(reward['source_table']) ?? '', source_row: textOf(reward['source_row']) ?? '', units: 1 } : { value: reward['value'] ?? null }),
      public_name: textOf(reward['name']) ?? '',
      uses_total: 1,
      expires_on: addDays(input.today, Math.max(1, wholeOf(reward['valid_days']) ?? 30)),
      // A name stands only beside an address: a voucher is found by its holder's address when somebody asks to be forgotten, and by nothing else.
      ...(holder === null ? {} : { holder_email: holder, ...(textOf(row['name']) === null ? {} : { holder_name: textOf(row['name']) }) }),
      ...(language === null ? {} : { language }),
      // A swap at the till is told in a mail of its own, with who did it: the code is on the ticket.
      quiet: input.origin !== 'public',
      min_spend: reward['min_spend'] ?? null,
      not_alone: yes(reward['not_alone']),
      points_member_id: member.id as never,
      points_reward_id: reward['id'] ?? null,
      points_spent: price,
      points_lots: [...taken].map(([month, points]) => `${month}:${String(points)}`).join(','),
    },
    label,
  );
  const told = named(from, reward['name']);
  for (const [month, points] of taken) member.entry(told.from, { kind: 'swap', points: -points, lot: lots.find((lot) => lot.month === month)!, voucher: { '@row': label }, reason: told.reason });
}

// ── leaving, by hand, and the end of a month's points ────────────────────────

/** What ends points: a member who leaves, a manager's hand, and a month whose last day has passed. */
export function closing(input: PostingInput, answer: Answer): void {
  const line = input.lines[0];
  if (line === undefined) return;
  const kind = textOf(line.inputs['kind']);
  const row = whoAsks(input, line);
  const from = fromOf(input, line);
  if (kind === 'end') {
    // One month's points reached their last day: whatever is left of them goes. Points somebody still owes are never brought down.
    const member = row === undefined ? null : memberOf(input, answer, line.line, row);
    const lot = member?.lots.find((one) => same(one.id, input.source.row));
    const points = member === null || lot === undefined ? 0 : Math.min(lot.left, Math.max(0, member.balance));
    if (points > 0) member!.entry(from, { kind: 'end', points: -points, lot: lot! });
    return;
  }
  if (kind === 'forget') {
    // The time somebody who left is still known for is over. Whoever came back in the meantime is a member.
    if (row === undefined || !hasLeft(row)) return;
    const member = memberOf(input, answer, line.line, row);
    member.letDown(from);
    member.put({ email: null, mobile: null, address_too: null, kept_until: null });
    return member.save();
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
    if (points > member.room()) return answer.refuse(line.line, 'over-limit');
    const said = saidTo(line);
    if (points > 0) member.give(from, points, () => member.lotOf(input.today), { kind: 'adjust', reason, said }, false);
    else member.take(from, -points, [], () => member.lotOf(input.today), { kind: 'adjust', reason, said }, false);
    member.save();
    return;
  }
  if (kind !== 'leave') throw new Error(`an end of points of an unknown kind: ${String(kind)}`);
  // Below nothing, the rewards not used yet go too: nobody leaves with a reward they never paid for, and nobody owes for one they never had.
  member.undoWhileBelow(from, read(input, 'vouchers'));
  const owing = member.balance < 0;
  if (owing) voidUnused(answer, line.line, read(input, 'vouchers'), member);
  // What is owed waits for whoever comes back. So does the number of somebody who swapped points a short while ago: what they bought with it may still come back.
  const until = knownUntil(input.today, row['last_swap'], owing);
  const known = until !== null && until >= input.today ? until : null;
  if (!owing) member.letDown(from);
  // Coming back starts the level again.
  if (known !== null && member.ever > 0) member.entry(from, { kind: 'leave', points: 0, counts: -member.ever });
  if (textOf(row['group_id']) !== null) letGo(answer, line.line, read(input, 'people'), row['group_id'], addressOf(row['email']));
  unname(answer, line.line, read(input, 'people'), addressOf(row['email']));
  // The rows joined into this member keep an address or a number of theirs too.
  for (const one of read(input, 'others')) if (!same(one['id'], row['id'])) answer.update('points_members', line.line, one['id'] ?? null, { email: null, mobile: null, address_too: null, merged_into: null });
  member.put({ ...GONE, ...(owing ? { left_owing: true } : {}), ...(known === null ? {} : { email: row['email'] ?? null, mobile: row['mobile'] ?? null, kept_until: known }) });
  member.save();
}

/** How long somebody who left is still known by their address and number: with something owed, and with points swapped a short while ago. */
const OWED_DAYS = 365;
const SWAPPED_DAYS = 60;
/** Until which day: a year from leaving with something owed, or sixty days from the last swap; null where there was none. */
const knownUntil = (left: string, swapped: unknown, owing: boolean): string | null => (owing ? addDays(left, OWED_DAYS) : addDays(day(swapped), SWAPPED_DAYS));

/** What the member themselves reads beside a change: typed for them, and never taken from what staff wrote for each other. */
const saidTo = (line: PostingLine): string | null => textOf(line.inputs['said'])?.trim().slice(0, 200) || null;

/**
 * Points a till brought in, taken back: off the balance, and off what counts
 * for a level. How much counted is what the same row of the till's brought,
 * unless the till says it.
 */
export function unbring(input: PostingInput, answer: Answer): void {
  const line = input.lines[0];
  if (line === undefined) return;
  const rows = [...read(input, 'member'), ...read(input, 'stays')];
  const row = standsFor(rows.find((one) => same(one['id'], line.inputs['member'])), rows);
  if (row === undefined) return answer.refuse(line.line, 'needs-customer');
  const member = memberOf(input, answer, line.line, row);
  if (!member.active || member.elsewhere) return answer.refuse(line.line, 'void');
  const [points, given, reason] = [Math.abs(whole(line.inputs['points'])), wholeOf(line.inputs['ever']), textOf(line.inputs['reason'])];
  const brought = read(input, 'mine').filter((one) => same(one['member_id'], member.id)).reduce((total, one) => total + whole(one['counts']), 0);
  const ever = Math.min(Math.max(0, given === null ? brought : Math.abs(given)), Math.max(0, member.ever));
  if (points > POINTS_MAX || reason === null) return answer.refuse(line.line, 'not-valid');
  if (points === 0 && ever === 0) return;
  if (points > 0 && member.balance < points) return answer.refuse(line.line, 'empty', String(Math.max(0, member.balance)));
  const from = fromOf(input, line);
  const said = saidTo(line);
  if (points > 0) member.take(from, points, [], () => member.lotOf(input.today), { kind: 'adjust', reason, said }, false);
  if (ever > 0) member.entry(from, { kind: 'adjust', points: 0, counts: -ever, reason });
  member.put(member.level(read(input, 'levels'), read(input, 'people')));
  member.save();
}

/** What is left of somebody who left: their number and the sums of their orders, and nothing that says who they were. */
const GONE: Readonly<Record<string, Scalar>> = { state: 'left', email: null, mobile: null, name: null, language: null, old_table: null, old_row: null, old_number: null, level_id: null, group_id: null, last_app: null, many_on: null, day_orders: null, address_too: null, merged_into: null };

// ── one person, twice a member ───────────────────────────────────────────────

/** The most rows that change in one save: an answer holds five hundred. */
export const MERGE_ROWS_MAX = 480;

/**
 * One person who joined twice (a mobile at the till, an address online): the
 * second member's months and every entry move to the first, each with its own
 * end, their rewards are the first's to use, and the second is no member any
 * more. Its row stays as a sign: it names the one who stays, and keeps the
 * address or the number that would be lost, so that an order still open and
 * whoever comes by the old address are the first's (`standsFor`).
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
  // Others were joined into the one who goes, and name it: it is the one that has to stay.
  if (same(goes['merged_into'], goes['id'])) return answer.refuse(line.line, 'not-allowed');
  const entries = read(input, 'entries').filter((row) => same(row['member_id'], goes['id']));
  const moved = read(input, 'vouchers').filter((row) => same(row['points_member_id'], goes['id']));
  if (entries.length + other.lots.length + moved.length > MERGE_ROWS_MAX || Math.max(member.balance, 0) + Math.max(other.balance, 0) > HELD_MAX || member.ever + other.ever > HELD_MAX) return answer.refuse(line.line, 'over-limit');
  const [email, name] = [addressOf(stays['email']) ?? addressOf(goes['email']), textOf(stays['name']) ?? textOf(goes['name'])];
  const into = new Map<string, Scalar>();
  for (const lot of other.lots) {
    const there = member.lots.find((one) => one.month === lot.month);
    if (there === undefined) {
      answer.update('points_lots', line.line, lot.id as Scalar, { member_id: stays['id'] ?? null });
      continue;
    }
    // One of the two has ended and the other has not: they stay two, the one that comes under a name of its own.
    if (lot.open !== there.open) {
      const month = member.unused(`${lot.month.slice(0, 7)}-01`);
      member.lots.push({ ...lot, month });
      answer.update('points_lots', line.line, lot.id as Scalar, { member_id: stays['id'] ?? null, month });
      continue;
    }
    into.set(String(lot.id), there.id as Scalar);
    // Two lots of one month are one, with the later end of the two.
    const ends = there.ends === null || lot.ends === null ? null : there.ends > lot.ends ? there.ends : lot.ends;
    if (ends !== there.ends) answer.update('points_lots', line.line, there.id as Scalar, { ends_on: ends });
  }
  for (const row of entries) {
    const lot = into.get(String(row['lot_id']));
    answer.update('points_entries', line.line, row['id'] ?? null, { member_id: stays['id'] ?? null, ...(lot === undefined ? {} : { lot_id: lot }) });
  }
  // A reward nobody has used yet is good for the one who stays, whose address it has from now on.
  for (const voucher of moved) answer.update('vouchers', line.line, voucher['id'] ?? null, { points_member_id: stays['id'] ?? null, ...(textOf(voucher['status']) === 'issued' && usesLeft(voucher) > 0 ? { holder_email: email, holder_name: email === null ? null : name } : {}) });
  const people = read(input, 'people');
  if (textOf(goes['group_id']) !== null) letGo(answer, line.line, people, goes['group_id'], addressOf(goes['email']));
  // The one who goes gives up first what the one who stays takes over: an address and a number are one row's.
  const keeps = (column: 'email' | 'mobile'): Scalar => (textOf(stays[column]) === null ? null : (goes[column] ?? null));
  other.put({ ...GONE, email: keeps('email'), mobile: keeps('mobile'), address_too: goes['address_too'] ?? null, merged_into: stays['id'] ?? null });
  other.save();
  member.ever += other.ever;
  member.balance += other.balance;
  const later = (column: string): Scalar => ((textOf(goes[column]) ?? '') > (textOf(stays[column]) ?? '') ? (goes[column] ?? null) : (stays[column] ?? null));
  const newer = later('last_at') !== (stays['last_at'] ?? null);
  const level = member.level(read(input, 'levels'), people.filter((one) => addressOf(one['email']) !== null), email);
  if (addressOf(goes['email']) !== email) unname(answer, line.line, people, addressOf(goes['email']));
  member.put({
    ...Object.fromEntries((['email', 'mobile', 'name', 'language'] as const).flatMap((column) => (textOf(stays[column]) === null && textOf(goes[column]) !== null ? [[column, goes[column] ?? null]] : []))),
    ...(textOf(stays['old_row']) === null && textOf(goes['old_row']) !== null ? { old_table: goes['old_table'] ?? null, old_row: goes['old_row'] ?? null, old_number: goes['old_number'] ?? null } : {}),
    ...(newer ? { last_at: goes['last_at'] ?? null, last_app: goes['last_app'] ?? null } : {}),
    ...level,
    address_too: email,
    // Its own name: others stand for it.
    merged_into: stays['id'] ?? null,
  });
  member.save();
}
