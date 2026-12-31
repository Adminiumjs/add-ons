/**
 * MONEY ON A CARD: paying with one, giving money back to one, putting value
 * on one, closing one — and the card a shopper's sale makes, and cancels
 * again when the sale is undone.
 *
 * A card's ledger is rows that take from it (`taken` above nothing) and rows
 * that give to it (`taken` below nothing); Adminium adds them up under the
 * card's lock and refuses a row that would take it below nothing. Every row
 * says what it left on the card, so a receipt printed again still reads true.
 *
 * A line whose card link is empty — a cash payment in a table that also
 * takes cards, an ordinary line beside one that loads a card — is no card's
 * business: nothing is written for it, and staff are told it was not linked.
 * The one exception is a shopper's line that sells a card: it names none
 * because its own sale makes it (`issue`, below).
 */

import type { PostingInput, PostingLine } from '@adminium/add-on-contracts';

import { least, toUnits } from '../units.ts';
import { addDays, addMonths } from './dates.ts';
import { actedBy, amountText, Answer, Balances, endedBy, paidWith, read, reverseCardRows, same, scaleOf, textOf, wayOf, wholeOf, WRITE_OFF, written, yes, type Row, type Scalar } from './ledger.ts';
import { languageOf, plainName, plainWords } from './words.ts';

/** The row that acted, and how what it did stands in the books: `own` is said of this add-on's own rows alone. */
function booked(input: PostingInput, line: PostingLine, own: string | null): ReturnType<typeof actedBy> & { books_way: string | null } {
  const by = actedBy(input, line);
  return { ...by, books_way: wayOf(by.source_table, own) };
}

/** Why a card cannot be used as it stands; null when it can. A card not yet sold holds nothing to use. */
function unusable(card: Row, today: string): 'inactive' | 'void' | 'expired' | null {
  const status = textOf(card['status']);
  if (status === 'inactive') return 'inactive';
  if (status === 'void') return 'void';
  const lastDay = textOf(card['expires_on']);
  return status === 'expired' || (lastDay !== null && lastDay < today) ? 'expired' : null;
}

const scaleFor = (input: PostingInput, names: readonly string[], cards: readonly Row[], more: readonly unknown[] = []): number =>
  scaleOf(...input.lines.flatMap((line) => names.map((name) => line.inputs[name])), ...cards.map((card) => card['balance']), ...more);

/** A card pays what is due, as far as it goes — or exactly what was asked of it. */
export function spend(input: PostingInput, answer: Answer): void {
  const cards = read(input, 'card');
  const balances = new Balances(cards, scaleFor(input, ['due', 'ask'], cards));
  const scale = balances.scale;
  for (const line of input.lines) {
    const id = line.inputs['card'];
    if (textOf(id) === null) {
      answer.note(line.line, 'not-linked');
      continue;
    }
    const card = balances.card(id);
    if (card === undefined) {
      answer.refuse(line.line, 'not-valid');
      continue;
    }
    const state = unusable(card, input.today);
    if (state !== null) {
      answer.refuse(line.line, state);
      continue;
    }
    // Store credit is spent at a desk, where somebody can see whose it is.
    if (textOf(card['kind']) === 'credit' && input.origin === 'public') {
      answer.refuse(line.line, 'not-valid');
      continue;
    }
    // A card dated for a later day has not reached its holder: nobody spends it online before then.
    const sendOn = textOf(card['send_on'])?.slice(0, 10) ?? null;
    if (input.origin === 'public' && textOf(card['notify']) === 'card_dated' && sendOn !== null && sendOn > input.today) {
      answer.refuse(line.line, 'inactive');
      continue;
    }
    const due = toUnits(line.inputs['due'], scale);
    if (due === null || due <= 0n) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const balance = balances.of(id);
    if (balance <= 0n) {
      answer.refuse(line.line, 'empty', balances.text(balance < 0n ? 0n : balance));
      continue;
    }
    const ask = toUnits(line.inputs['ask'], scale);
    if (ask !== null && (ask <= 0n || ask > due)) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    if (ask !== null && balance < ask) {
      answer.refuse(line.line, 'empty', balances.text(balance));
      continue;
    }
    const amount = ask ?? least(balance, due);
    const after = balances.move(id, amount);
    answer.decide(line.line, 'amount', balances.text(amount));
    answer.decide(line.line, 'balance_after', balances.text(after));
    answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind: 'spend', taken: balances.text(amount), value: balances.text(amount), balance_after: balances.text(after), ...booked(input, line, null) });
  }
}

/** Money given back to the card a payment came from: never more than that payment took and has not had back. */
export function refund(input: PostingInput, answer: Answer): void {
  const cards = read(input, 'card');
  const spends = read(input, 'spend');
  const given = read(input, 'given');
  const balances = new Balances(cards, scaleFor(input, ['amount'], cards, [...spends, ...given].flatMap((row) => [row['value'], row['taken']])));
  const scale = balances.scale;
  /** What each spend has had back in this call, beside what its rows say. */
  const back = new Map<string, bigint>();
  for (const line of input.lines) {
    const paid = spends.filter((row) => same(row['source_table'], line.inputs['against_table']) && same(row['source_row'], line.inputs['against_row']));
    // The payment this goes back to was not a card's.
    if (paid.length === 0) {
      answer.note(line.line, 'not-linked');
      continue;
    }
    const amount = toUnits(line.inputs['amount'], scale);
    if (amount === null || amount <= 0n) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    // Every row against a spend: what was given back (a row that gives to the card), less what was taken again.
    const leftOf = (row: Row): bigint => (toUnits(row['value'], scale) ?? 0n) - given.filter((one) => same(one['against_id'], row['id'])).reduce((total, one) => total - (toUnits(one['taken'], scale) ?? 0n), 0n) - (back.get(String(row['id'])) ?? 0n);
    // A payment posted, undone and posted again has a row for each time: the one that still holds the money, whatever order they were read in.
    const byLeft = [...paid].sort((a, b) => (leftOf(a) === leftOf(b) ? (String(a['id']) < String(b['id']) ? -1 : 1) : leftOf(a) > leftOf(b) ? -1 : 1));
    const spent = byLeft[0] as Row;
    const left = leftOf(spent);
    if (amount > left) {
      answer.refuse(line.line, 'refund-over', amountText(left < 0n ? 0n : left, scale));
      continue;
    }
    back.set(String(spent['id']), (back.get(String(spent['id'])) ?? 0n) + amount);
    // Back to the same card, whatever has become of it since.
    const after = balances.move(spent['card_id'], -amount);
    answer.insert('card_ledger', line.line, { card_id: spent['card_id'] ?? null, kind: 'refund', taken: balances.text(-amount), value: balances.text(amount), balance_after: balances.text(after), against_id: spent['id'] ?? null, ...booked(input, line, null) });
  }
  cameBack(input, answer);
}

/**
 * Value an app's row put on a card, taken off it again: a till's ticket or a
 * top-up undone, money given back to a card that did not go through.
 *
 * Where the card was closed meanwhile, by hand or by its last day, that money
 * is off it already, written off as ended. The books lost it then, and would
 * lose it again with the app's own row. So the write-off is taken back for
 * that much and the sale takes it off (`offClosed`): the card holds what it
 * held, and stays closed. What was spent is nowhere to be found, as on a card
 * still in use: staff are told to look.
 */
export function takenBack(input: PostingInput, answer: Answer, rows?: readonly Row[]): void {
  const off: WrittenOff = new Map();
  reverseCardRows(input, answer, 'adjust', rows, (row, balances, missing) => {
    const all = writtenOffOn(input, row['card_id'], balances.scale, off, 'closings');
    const part = least(missing, all.reduce((total, one) => total + one.left, 0n));
    if (part > 0n) offClosed(input, answer, lineBy(input, row), balances, row['card_id'] ?? null, part, row['against_id'] ?? row['id'] ?? null, off, { kind: 'adjust', note: UNDONE_CLOSED });
    return part;
  });
}

/** A payment by card taken back: the card has its money again. */
export function unspend(input: PostingInput, answer: Answer): void {
  reverseCardRows(input, answer, 'refund');
  cameBack(input, answer);
}

/** The day a card stops, and the day its holder is reminded: so many months from today, where the place sets a limit at all. */
function lastDays(input: PostingInput): { expires_on: string; remind_on: string | null } | null {
  const months = wholeOf(input.settings['card_expiry_months']);
  const expires = months === null || months < 1 ? null : addMonths(input.today, months);
  if (expires === null) return null;
  return { expires_on: expires, remind_on: addDays(expires, -(wholeOf(input.settings['card_reminder_days']) ?? 30)) };
}

/** Whether the place has stopped making and loading cards: while a till's cards are brought in. */
const cardsPaused = (input: PostingInput): boolean => yes(input.settings['cards_paused']);

/**
 * Whether so much may go on a card that holds `balance`: never nothing, not
 * under the least a card is sold for, and never past the most a card holds.
 * Store credit is money given back, so only the most is asked of it.
 */
function withinLimits(input: PostingInput, amount: bigint, scale: number, on: { balance: bigint; credit: boolean }): boolean {
  const [low, high] = [toUnits(input.settings['card_min'], scale), toUnits(input.settings['card_max'], scale)];
  if (amount <= 0n) return false;
  return !((!on.credit && low !== null && amount < low) || (high !== null && (on.balance + amount > high || (!on.credit && amount > high))));
}

/** What a card's first value writes on it: active from now, until the last day the place gives a card (credit has none). */
function firstLoad(input: PostingInput, credit: boolean): Record<string, Scalar> {
  const days = credit ? null : lastDays(input);
  return { status: 'active', issued_at: input.now, ...(days === null ? {} : days) };
}

/** The ledger row that puts value on a card, and says what the card then holds. */
function loadRow(input: PostingInput, line: PostingLine, balances: Balances, card: Scalar | { '@row': string }, kind: string, amount: bigint, after: bigint, note: string | null, paid: unknown): Record<string, Scalar | { '@row': string }> {
  return { card_id: card, kind, taken: balances.text(-amount), value: balances.text(amount), balance_after: balances.text(after), ...(note === null ? {} : { note }), ...booked(input, line, paidWith(paid)) };
}

/**
 * Value put on a card: by a sale line once its order is paid (`issue`), by
 * a manager's hand (`card-action`, action `issue` or `top_up`), or by the
 * counter that sells a printed card of a batch (`activate`). The first value
 * a card gets makes it active; store credit is money given back, and is
 * written as such.
 */
function load(input: PostingInput, answer: Answer, line: PostingLine, balances: Balances, card: Row, amount: bigint, opts: { byHand: boolean; note: string | null; judged?: boolean; paid?: unknown }): void {
  const status = textOf(card['status']);
  const credit = textOf(card['kind']) === 'credit';
  if (cardsPaused(input) && opts.judged !== true) return answer.refuse(line.line, 'not-allowed');
  if (status === 'void') return answer.refuse(line.line, 'void');
  const lastDay = textOf(card['expires_on']);
  if (status === 'expired' || (lastDay !== null && lastDay < input.today)) return answer.refuse(line.line, 'expired');
  // Store credit is given, never sold.
  if (credit && !opts.byHand) return answer.refuse(line.line, 'not-allowed');
  const balance = balances.of(card['id']);
  if (amount <= 0n || (opts.judged !== true && !withinLimits(input, amount, balances.scale, { balance, credit }))) return answer.refuse(line.line, 'not-allowed');
  const after = balances.move(card['id'], -amount);
  const first = status === 'inactive' && !balances.activated.has(String(card['id']));
  if (first) balances.activated.add(String(card['id']));
  answer.insert('card_ledger', line.line, loadRow(input, line, balances, card['id'] ?? null, credit ? 'refund' : first ? 'issue' : 'top_up', amount, after, opts.note, opts.paid));
  if (first) {
    const sendOn = textOf(card['send_on']);
    answer.update('gift_cards', line.line, card['id'] ?? null, {
      ...firstLoad(input, credit),
      // Which first mail goes out: set once, in the write that makes the card active.
      notify: credit ? 'credit' : sendOn !== null && sendOn > input.today ? 'card_dated' : 'card',
    });
  } else if (!credit) {
    // A card's months start again with every value put on it; credit never runs out.
    const days = lastDays(input);
    if (days !== null) answer.update('gift_cards', line.line, card['id'] ?? null, days);
  }
}

/**
 * A sale line that loads a card, once its order is paid.
 *
 * Two kinds of line come here. A till's line names a card a cashier made a
 * moment before (`card`), and loads it when the ticket is paid — as it always
 * has. A shopper's line names no card: nobody but Offers can make one, and a
 * host is never handed the key of a row Offers makes. So the card is made by
 * the sale itself, in three steps of one round (see `makeCards`, below, and
 * `unissue`): made, inactive and holding nothing, when the order is written;
 * loaded, made active and mailed when it is paid; cancelled when the order is
 * given up unpaid. Such a card carries the line that made it
 * (`source_table`, `source_row`), which is how each step finds it again.
 */
export function issue(input: PostingInput, answer: Answer): void {
  if (input.phase === 'reserve') return makeCards(input, answer);
  const cards = read(input, 'card');
  const made = madeCards(input);
  const balances = new Balances([...cards, ...made], scaleFor(input, ['amount'], [...cards, ...made], [input.settings['card_min'], input.settings['card_max']]));
  for (const line of input.lines) {
    const id = line.inputs['card'];
    const amount = toUnits(line.inputs['amount'], balances.scale);
    if (textOf(id) === null) {
      const mine = madeFor(input, line, made);
      // An ordinary sale line: no card of its own, and none it made. But a line that carries a card's amount and its
      // recipient sold a card all the same — paid in a round that never made one (posted again after a cancel, or a rule
      // with no reserve): nothing is loaded, and staff are told to look rather than that it was not linked.
      if (mine === undefined) answer.note(line.line, amount !== null && textOf(line.inputs['to_email']) !== null ? 'to-check' : 'not-linked');
      /*
       * A guest never pays an order by saving it: the money is recorded by the payment's own path, or by staff. A post
       * that a guest's own save sets off would make a card a sale made active — and mail its code — for money nobody
       * took; `move` refuses a guest for the same reason. The contract has no word of its own for "not from here", so
       * the word is `not-allowed`.
       */
      else if (input.origin === 'public') answer.refuse(line.line, 'not-allowed');
      // A card cancelled by hand while its order waited for its money. The money has come all the same: refusing would
      // refuse the payment, so nothing is put on the card and staff are told to look.
      else if (textOf(mine['status']) === 'void') answer.note(line.line, 'to-check');
      else if (amount === null) answer.refuse(line.line, 'not-allowed');
      // What was judged when the order was written (cards paused, the least and the most a card is sold for) is not
      // judged again: the shopper has paid for this card, and a setting changed since does not take it back.
      else load(input, answer, line, balances, mine, amount, { byHand: false, note: null, judged: true });
      continue;
    }
    const card = balances.card(id);
    if (card === undefined) answer.refuse(line.line, 'not-valid');
    else if (amount === null) answer.refuse(line.line, 'not-allowed');
    else load(input, answer, line, balances, card, amount, { byHand: false, note: null });
  }
}

/** The most a card's own columns take of a name, an address and a message. */
const NAME_MAX = 80;
const EMAIL_MAX = 254;
const MESSAGE_MAX = 200;
/** Digits a gift message may carry: enough for a date or a year, never a card number or a phone number in full. */
const MESSAGE_DIGITS = 20;
/** An address shaped like one: somebody, an at, a place with a dot in it. The table's own rule judges it again. */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The line a row stands for, as a card a sale made names it. */
const lineOf = (input: PostingInput, line: PostingLine): { table: string; row: string } => ({ table: line.lineTable === '' ? input.source.table : line.lineTable, row: line.line === '' ? input.source.row : line.line });

/**
 * The cards this round made, each as it stands now: what the round wrote,
 * read again for its state where the read has it. A card that is in the
 * read and not in what the round wrote was made by another round.
 */
function madeCards(input: PostingInput): Row[] {
  const fresh = read(input, 'made');
  return written(input, 'gift_cards').map((row) => fresh.find((one) => same(one['id'], row['id'])) ?? row);
}

/** The card a line's own sale made: the one that names the line. */
function madeFor(input: PostingInput, line: PostingLine, made: readonly Row[]): Row | undefined {
  const own = lineOf(input, line);
  return made.find((card) => same(card['source_table'], own.table) && same(card['source_row'], own.row));
}

/**
 * The order is written: a card is made for each line that loads one and
 * names none, inactive and holding nothing, with whom it is for. Whether
 * cards are sold at all, and for how much, is judged here — the shopper
 * hears it before paying. A line that names a card (a till's) loads it when
 * paid and has nothing to do yet.
 *
 * A stranger's words are never a reason to refuse the sale: what the card's
 * own columns would not take of a name or a message is left out (`words.ts`).
 * Only a message too long to keep is refused, here, before anything is paid:
 * it is the buyer's to shorten.
 */
function makeCards(input: PostingInput, answer: Answer): void {
  const scale = scaleOf(...input.lines.map((line) => line.inputs['amount']), input.settings['card_min'], input.settings['card_max']);
  for (const line of input.lines) {
    if (textOf(line.inputs['card']) !== null) continue;
    const amount = toUnits(line.inputs['amount'], scale);
    // An ordinary line: it loads no card.
    if (amount === null) {
      answer.note(line.line, 'not-linked');
      continue;
    }
    if (cardsPaused(input) || !withinLimits(input, amount, scale, { balance: 0n, credit: false })) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const email = textOf(line.inputs['to_email'])?.trim() ?? null;
    const message = plainWords(line.inputs['message'], MESSAGE_DIGITS);
    // A card nobody is sent is a card nobody can use: its code is told to its recipient and to nobody else.
    if (email === null || email.length > EMAIL_MAX || !EMAIL.test(email) || (message !== null && message.length > MESSAGE_MAX)) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const sendOn = sendDay(input, line.inputs['send_on']);
    if (sendOn === false) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const own = lineOf(input, line);
    answer.insert('gift_cards', line.line, {
      kind: 'card',
      status: 'inactive',
      recipient_name: plainName(line.inputs['to_name'], NAME_MAX),
      recipient_email: email,
      sender_name: plainName(line.inputs['sender'], NAME_MAX),
      message,
      language: languageOf(line.inputs['language']),
      ...(sendOn === null ? {} : { send_on: sendOn }),
      source_table: own.table,
      source_row: own.row,
    });
  }
}

/** The furthest ahead a card may be dated. */
const SEND_DAYS_MOST = 366;

/**
 * The day a shopper asked for a card to be sent: null for "now", false for a
 * day it cannot go. Not in the past, not over a year ahead, and not after the
 * last day a card sold today would have, or its mail would be dropped unsent.
 */
function sendDay(input: PostingInput, given: unknown): string | null | false {
  const day = textOf(given)?.slice(0, 10) ?? null;
  if (day === null) return null;
  // A date that does not exist comes back as nothing from the calendar sum.
  if (addDays(day, 0) !== day || day < input.today || day > addDays(input.today, SEND_DAYS_MOST)!) return false;
  const last = lastDays(input)?.expires_on;
  return last !== undefined && day > last ? false : day;
}

/** The words a card cancelled by a sale's own undoing keeps, for staff. Rows hold no language, so they are plain English. */
export const UNPAID_REASON = 'Its order was cancelled before it was paid.';
export const RECALL_REASON = 'Its order was cancelled after it was paid.';
export const REFUND_REASON = 'What was left on it was refunded.';

/**
 * Whether the card's holder was ever sent their card: then they are told,
 * too, when it is cancelled. A card dated for a later day has not been sent
 * yet, and its mail is dropped with the card.
 */
const wasSent = (card: Row, today: string): boolean => {
  const notify = textOf(card['notify']);
  const sendOn = textOf(card['send_on']);
  return textOf(card['recipient_email']) !== null && (notify === 'card' || notify === 'back' || (notify === 'card_dated' && (sendOn === null || sendOn <= today)));
};

/**
 * A sale undone: what it put on a till's card is taken back (`takenBack`). A card the sale made itself is treated by what the
 * round reached:
 *
 *  - never paid — the card holds nothing and nobody has it: it is cancelled;
 *  - paid — it was mailed and may have been spent. A reverse cannot refuse,
 *    and taking back what is on it would let the order's money go back even
 *    when the card was spent. So it is left as it stands, for `recall`, which
 *    the same cancel posts and which runs after every reverse of the save:
 *    it cancels the card while unspent and refuses the cancel when not.
 */
export function unissue(input: PostingInput, answer: Answer): void {
  const made = madeCards(input);
  const ids = new Set(made.map((card) => String(card['id'])));
  const rows = written(input, 'card_ledger');
  takenBack(input, answer, rows.filter((row) => !ids.has(String(row['card_id']))));
  for (const line of input.lines) {
    if (textOf(line.inputs['card']) !== null) continue;
    const card = madeFor(input, line, made);
    if (card === undefined || rows.some((row) => same(row['card_id'], card['id']))) continue;
    const status = textOf(card['status']);
    if (status === 'void') continue;
    // Loaded by a manager's hand since it was made: it holds what somebody gave it, and is not this sale's to cancel.
    if (status !== 'inactive') {
      answer.note(line.line, 'to-check');
      continue;
    }
    answer.update('gift_cards', line.line, card['id'] ?? null, { status: 'void', void_reason: UNPAID_REASON, ...(wasSent(card, input.today) ? { notify: 'cancelled' } : {}) });
  }
}

/** What the history of a card says of money that came to it after it was closed. Rows hold no language, so it is plain English. */
export const CAME_BACK = 'Came back after the card was closed.';

/**
 * Money that came to a card this answer found closed.
 *
 * A card is cancelled for two reasons, and only one of them is anybody's
 * will. Where a refund had left nothing on it (`refunded_out`), it was
 * cancelled for being empty: with money on it again it is a card again, for
 * exactly that money, and its holder hears of it — sent it once more if they
 * were told it is cancelled, or sent it on its day if that is still to come.
 * One past its last day by now is of no use to anybody and stays closed.
 *
 * A card a person cancelled, one whose whole sale was cancelled, and one that
 * ran out stay as they are, and nobody is mailed. The money stands on it, its
 * row says so, and whoever saved is told to look.
 *
 * `undone`: the cards whose closing this very answer takes back.
 */
function cameBack(input: PostingInput, answer: Answer, undone: ReadonlySet<string> = new Set()): void {
  const cards = read(input, 'card');
  const seen = new Set<string>();
  const all = [...answer.rows];
  for (const [n, row] of all.entries()) {
    if (row.op !== 'insert' || row.table !== 'card_ledger' || !String(row.values['taken']).startsWith('-')) continue;
    // Written off again in the next row: nothing came to the card.
    const after = all[n + 1];
    if (after?.op === 'insert' && after.values['kind'] === WRITE_OFF && !String(after.values['taken']).startsWith('-') && same(after.values['card_id'], row.values['card_id'])) {
      row.values['note'] = STAYS_CLOSED;
      after.values['note'] = STAYS_CLOSED;
      continue;
    }
    const card = cards.find((one) => same(one['id'], row.values['card_id']));
    const status = textOf(card?.['status']);
    if (card === undefined || (status !== 'void' && status !== 'expired')) continue;
    const lastDay = textOf(card['expires_on']);
    const over = lastDay !== null && lastDay < input.today;
    const again = status === 'void' && !over && (yes(card['refunded_out']) || undone.has(String(card['id'])));
    if (!again) {
      row.values['note'] = CAME_BACK;
      answer.note(row.line, 'to-check');
    } else if (!seen.has(String(card['id']))) {
      seen.add(String(card['id']));
      answer.update('gift_cards', row.line, card['id'] ?? null, { status: 'active', void_reason: null, refunded_out: false, ...mailedAgain(card, input.today) });
    }
  }
}

/**
 * What a card that is one again has to say to its holder. Its mails that wait
 * for a day — the card itself, the word before its last day — were dropped
 * with it: `mail_round` counts on, and Adminium queues them anew, once.
 */
function mailedAgain(card: Row, today: string): Record<string, Scalar> {
  const notify = textOf(card['notify']);
  const sendOn = textOf(card['send_on']);
  const remindOn = textOf(card['remind_on']);
  const unsent = notify === 'card_dated';
  const waits = unsent && sendOn !== null && sendOn > today;
  return {
    // Told it is cancelled, or never sent it because its day came meanwhile: now.
    ...(notify === 'cancelled' || (unsent && !waits) ? { notify: 'back' } : {}),
    ...(waits || (remindOn !== null && remindOn > today) ? { mail_round: (wholeOf(card['mail_round']) ?? 0) + 1 } : {}),
  };
}

const atLeastNone = (amount: bigint): bigint => (amount > 0n ? amount : 0n);

/** What the rows took from their card, together (below nothing: gave to it). */
const sumOf = (rows: readonly Row[], scale: number): bigint => rows.reduce((total, row) => total + (toUnits(row['taken'], scale) ?? 0n), 0n);

/** The rows of a card's payments: each payment, and what was given back to it or taken again. */
function paymentsOf(rows: readonly Row[]): Set<Row> {
  const spends = new Set(rows.filter((row) => textOf(row['kind']) === 'spend').map((row) => String(row['id'])));
  return new Set(rows.filter((row) => spends.has(String(row['id'])) || spends.has(String(row['against_id']))));
}

/**
 * Of what one load of a sale put on its card: what can still be taken off it
 * (`live`), and what is off it without anybody having spent it (`gone`) —
 * with how much of that was written off as ended when the card was closed by
 * hand or ran out (`ended`), which the books must not lose twice.
 */
interface Left {
  live: bigint;
  gone: bigint;
  ended: bigint;
}
const NOTHING: Left = { live: 0n, gone: 0n, ended: 0n };

/** What this call has given back of each load so far, by the load's key: a second line that names the same sale has only the rest. */
type GivenBack = Map<string, Left>;

/** A row that closed a card, or that took a closed card's money with its whole sale: neither is written against a load. */
const closes = (row: Row): boolean => ['void', 'expire'].includes(String(row['kind'])) || (['recall', WRITE_OFF].includes(String(row['kind'])) && textOf(row['against_id']) === null);

/** The rows that wrote off what was on a card when it was closed, and any that took that back. */
function closingsOf(rows: readonly Row[], which: (row: Row) => boolean = () => true): Set<Row> {
  const ended = new Set(rows.filter((row) => closes(row) && which(row)).map((row) => String(row['id'])));
  return new Set(rows.filter((row) => ended.has(String(row['id'])) || ended.has(String(row['against_id']))));
}

/** Whether what a closing wrote off is this add-on's to say to the books: closed by hand, run out, or somebody else's money that went with a sale. */
const endedHere = (row: Row): boolean => (textOf(row['books_way']) ?? wayOf(row['source_table'], 'ended')) === 'ended';

/** Whether the sale that made a card was cancelled as a whole: the row that says so, not taken back since. */
function saleOver(rows: readonly Row[], scale: number): boolean {
  return rows.some((row) => {
    if (!closes(row) || endedHere(row)) return false;
    const chain = rows.filter((one) => same(one['against_id'], row['id']));
    return (toUnits(row['taken'], scale) ?? 0n) === 0n ? chain.length === 0 : sumOf([row, ...chain], scale) > 0n;
  });
}

/** What stands written off as ended on each card, by the row that wrote it off; what this call takes back of it is taken off here. */
type WrittenOff = Map<string, { id: Scalar; left: bigint }[]>;
function writtenOffOn(input: PostingInput, card: unknown, scale: number, known: WrittenOff, from: 'history' | 'closings' = 'history'): { id: Scalar; left: bigint }[] {
  const found = known.get(String(card));
  if (found !== undefined) return found;
  const rows = (from === 'history' ? read(input, 'history') : [...new Map([...read(input, 'closings'), ...read(input, 'reopened')].map((row) => [String(row['id']), row])).values()]).filter((row) => same(row['card_id'], card));
  const all = rows.filter((row) => closes(row) && endedHere(row)).map((row) => ({ id: row['id'] ?? null, left: atLeastNone(sumOf(rows.filter((one) => same(one['id'], row['id']) || same(one['against_id'], row['id'])), scale)) }));
  known.set(String(card), all);
  return all;
}

/** What of a load its sale may still give back. */
function leftOf(input: PostingInput, balances: Balances, load: Row, already: Left, off: WrittenOff): Left {
  const scale = balances.scale;
  const card = balances.card(load['card_id']);
  if (card === undefined) throw new Error('a sale names a card that was not read');
  const against = read(input, 'given').filter((row) => same(row['against_id'], load['id']));
  // The sale undone by its own reverse, which writes an adjustment under the line that sold the card.
  const undone = sumOf(against.filter((row) => textOf(row['kind']) === 'adjust' && same(row['source_table'], load['source_table']) && same(row['source_row'], load['source_row'])), scale) - already.gone;
  const still = (toUnits(load['value'], scale) ?? 0n) - sumOf(against, scale) - already.live;
  const rows = read(input, 'history').filter((row) => same(row['card_id'], load['card_id']));
  const [payments, closings] = [paymentsOf(rows), closingsOf(rows)];
  const later = rows.filter((row) => Number(row['id']) > Number(load['id']) && !same(row['against_id'], load['id']) && !closings.has(row));
  // Value somebody else put on the card since is not this sale's to give back.
  const others = -sumOf(later.filter((row) => !payments.has(row)), scale);
  const held = atLeastNone(balances.of(load['card_id']));
  // The sale that made the card, cancelled as a whole, took so much off already: that is no money that ended, nor any that stands there, nor another sale's.
  const withSale = atLeastNone(sumOf([...closingsOf(rows, (row) => !endedHere(row))], scale));
  const bySale = textOf(load['kind']) === 'issue' ? withSale : 0n;
  // As the card would stand had nobody closed it: its oldest money is spent first.
  const own = atLeastNone(least(still, held + sumOf([...closings], scale) - withSale + bySale - atLeastNone(others)));
  // What stands on the card comes off it, whatever has become of the card since.
  const live = least(atLeastNone(own - bySale), held);
  // What was written off when it was closed is off it already. It may go back only where not a cent was spent.
  const unspent = sumOf(later.filter((row) => payments.has(row)), scale) <= 0n;
  const closed = unspent ? own - live : 0n;
  const stands = writtenOffOn(input, load['card_id'], scale, off).reduce((total, one) => total + one.left, 0n);
  return { live, gone: undone + closed, ended: atLeastNone(least(closed - bySale - already.ended, stands)) };
}

/**
 * Money of a sale goes back that was written off when its card was closed.
 * The books lost it then, as value that ended; they lose it now, as money
 * given back. So the write-off is taken back for that much and the refund
 * takes it off: two rows of one moment, and the card holds what it held.
 */
function offClosed(input: PostingInput, answer: Answer, line: PostingLine, balances: Balances, card: Scalar, amount: bigint, against: Scalar, off: WrittenOff, as: { kind: string; note: string } = { kind: 'recall', note: AFTER_CLOSED }): void {
  for (const one of writtenOffOn(input, card, balances.scale, off)) {
    const part = least(amount, one.left);
    if (part <= 0n) continue;
    amount -= part;
    one.left -= part;
    const value = balances.text(part);
    answer.insert('card_ledger', line.line, { card_id: card, kind: WRITE_OFF, taken: balances.text(-part), value, balance_after: balances.text(balances.move(card, -part)), against_id: one.id, note: as.note, ...booked(input, line, 'ended'), ...endedBy(card) });
    answer.insert('card_ledger', line.line, { card_id: card, kind: as.kind, taken: value, value, balance_after: balances.text(balances.move(card, part)), against_id: against, note: as.note, ...booked(input, line, null) });
  }
}
/** What stands beside such rows in the card's history, and beside the ones that take them back. */
const AFTER_CLOSED = 'Its sale was refunded after the card was closed.';
export const UNDONE_CLOSED = 'Taken back after the card was closed.';
const STAYS_CLOSED = 'The refund did not go through. The card stays closed.';

/**
 * A part of a sale's card refunded: so much is taken off the card, in the
 * save that sends the money back, and the card goes on with the rest.
 *
 * At most what is left of what the sale put on it: a card's oldest money is
 * spent first, and value put on it later by somebody else is not the sale's.
 * More is refused with what is left (`used-up`), and nothing is written.
 * Each refund leaves a row of its own (`recall`) against the load it takes
 * back, so the next refund, and a cancel of the whole sale, see what is
 * already gone.
 *
 * With nothing left on it, the card this sale made is cancelled and its
 * holder told, as when its sale is cancelled. It says of itself that a refund
 * did that (`refunded_out`): money that comes to it later makes it a card
 * again (`cameBack`). A card that was only topped up stays: it is somebody's
 * card without this sale.
 *
 * A card that is cancelled or has run out is no way round this. What stands
 * on it — a payment called off, a refund that failed — comes off it like off
 * any card, and it stays closed. What was written off when it was closed is
 * off it already: where not a cent of the sale's money was spent, that money
 * may go back too (`offClosed`). What the sale's own cancel or reverse took
 * off may go back, and nothing is written. Where some was spent it is
 * refused, like any spent card.
 */
function recallPart(input: PostingInput, answer: Answer, line: PostingLine, balances: Balances, loads: readonly Row[], givenBack: GivenBack, off: WrittenOff): void {
  const amount = toUnits(line.inputs['amount'], balances.scale);
  if (amount === null || amount <= 0n) return answer.refuse(line.line, 'not-allowed');
  const before = (load: Row): Left => givenBack.get(String(load['id'])) ?? NOTHING;
  const lefts = loads.map((load) => ({ load, ...leftOf(input, balances, load, before(load), off) }));
  const most = lefts.reduce((total, one) => total + one.live + one.gone, 0n);
  if (amount > most) return answer.refuse(line.line, 'used-up', balances.text(most));
  let rest = amount;
  for (const { load, live } of lefts) {
    const taken = least(rest, live);
    if (taken <= 0n) continue;
    rest -= taken;
    givenBack.set(String(load['id']), { ...before(load), live: before(load).live + taken });
    const card = balances.card(load['card_id']) as Row;
    const after = balances.move(card['id'], taken);
    answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind: 'recall', taken: balances.text(taken), value: balances.text(taken), balance_after: balances.text(after), against_id: load['id'] ?? null, ...booked(input, line, null) });
    if (after === 0n && textOf(load['kind']) === 'issue' && textOf(card['status']) === 'active') answer.update('gift_cards', line.line, card['id'] ?? null, { status: 'void', refunded_out: true, void_reason: textOf(line.inputs['reason']) ?? REFUND_REASON, ...(wasSent(card, input.today) ? { notify: 'cancelled' } : {}) });
  }
  // The rest is money no card holds any more: first what its sale took off already, then what ended.
  for (const { load, gone, ended } of lefts) {
    const taken = least(rest, gone);
    if (taken <= 0n) continue;
    rest -= taken;
    const back = atLeastNone(taken - (gone - ended));
    if (back > 0n) offClosed(input, answer, line, balances, load['card_id'] ?? null, back, load['id'] ?? null, off);
    // A row against the load says so itself from the next call on; in this one it is said here.
    givenBack.set(String(load['id']), { ...before(load), gone: before(load).gone + taken, ended: before(load).ended + back });
  }
}

/**
 * A refund that did not go through: what it took off the card is put back,
 * once. What that makes of a card closed since is `cameBack`'s to say; a card
 * whose whole sale this very row had cancelled is one again; and once its
 * whole sale is cancelled by another, nothing comes back to it.
 *
 * A whole sale's cancel taken back gives the card what still stands written
 * off by it, and no more: a part refunded or undone in between came out of
 * it. And what a refund that failed in between left with the sale
 * (`goesWithSale`) is the card's again too.
 */
export function unrecall(input: PostingInput, answer: Answer): void {
  // The last row first: what a refund took off a closed card comes back before the write-off is made whole again.
  const mine = [...written(input, 'card_ledger')].sort((a, b) => Number(b['id']) - Number(a['id']) || 0);
  const cards = read(input, 'card');
  const balances = new Balances(cards, scaleFor(input, [], cards, mine.flatMap((row) => [row['value'], row['taken']])));
  const history = read(input, 'history');
  const before = history.filter((row) => !mine.some((one) => same(one['id'], row['id'])));
  /** A closing that was taken back since: nothing is written off by it any more. */
  const reopened = (closing: Scalar): boolean => before.some((row) => same(row['against_id'], closing) && textOf(row['kind']) !== WRITE_OFF);
  /** What stands in the card's history as having gone with the sale after this row ended it. */
  const wentWith = (over: Row): Row[] => before.filter((row) => textOf(row['kind']) === WRITE_OFF && textOf(row['against_id']) === null && !endedHere(row) && same(row['card_id'], over['card_id']) && Number(row['id']) > Number(over['id']) && !before.some((one) => same(one['against_id'], row['id'])));
  const over = new Set(cards.filter((card) => saleOver(before.filter((row) => same(row['card_id'], card['id'])), balances.scale)).map((card) => String(card['id'])));
  const first = new Set(read(input, 'sold').filter((row) => textOf(row['kind']) === 'issue').map((row) => String(row['id'])));
  const undo: Row[] = [];
  let kept = false;
  for (const row of mine) {
    const taken = toUnits(row['taken'], balances.scale) ?? 0n;
    // The write-off a refund set right goes the way of that refund's own row, the one before it here.
    if (textOf(row['kind']) === WRITE_OFF && (kept || reopened(row['against_id'] ?? null))) continue;
    // The row that ended the sale: what went with it since comes back with it.
    if (closes(row) && !endedHere(row)) undo.push(...wentWith(row).filter((one) => !undo.includes(one)));
    kept = textOf(row['kind']) === 'recall' && taken > 0n && first.has(String(row['against_id'])) && over.has(String(row['card_id']));
    if (kept) goesWithSale(input, answer, row, balances, taken);
    else if (textOf(row['kind']) === 'recall' && taken === 0n) {
      const { id, card_id } = row;
      answer.insert('card_ledger', lineBy(input, row).line, { card_id: card_id ?? null, kind: 'refund', taken: balances.text(0n), value: balances.text(0n), balance_after: balances.text(balances.of(card_id)), against_id: id ?? null, ...booked(input, lineBy(input, row), null) });
    } else undo.push(row);
  }
  reverseCardRows(input, answer, 'refund', undo, undefined, history);
  cameBack(input, answer, new Set(undo.filter((row) => textOf(row['kind']) === 'void').map((row) => String(row['card_id']))));
}

/** The line of this call that wrote a row. */
const lineBy = (input: PostingInput, row: Row): PostingLine => input.lines.find((one) => one.line === String(row['source_row'])) ?? (input.lines[0] as PostingLine);

/**
 * A refund that failed after its whole sale was cancelled: the money is owed
 * to the buyer and is no card's any more. It leaves the refund and goes with
 * the sale, like the rest did, and the card stays as it is.
 */
function goesWithSale(input: PostingInput, answer: Answer, row: Row, balances: Balances, amount: bigint): void {
  const line = lineBy(input, row);
  const both = { card_id: row['card_id'] ?? null, value: balances.text(amount), note: STAYS_CLOSED, ...booked(input, line, null) };
  answer.insert('card_ledger', line.line, { ...both, kind: 'refund', taken: balances.text(-amount), balance_after: balances.text(balances.move(row['card_id'], -amount)), against_id: row['against_id'] ?? null });
  answer.insert('card_ledger', line.line, { ...both, kind: WRITE_OFF, taken: balances.text(amount), balance_after: balances.text(balances.move(row['card_id'], amount)) });
}

/**
 * A card a sale loaded, cancelled because the sale is: named by the line
 * that sold it, under the card's own lock — the lock a payment by the card
 * takes — so a spend and a recall take turns, and the second sees what the
 * first did.
 *
 * Only the sale that first loaded a card — the one that made it a card a
 * holder could use — recalls it: a top-up on a card somebody already held is
 * taken back by the sale's own reverse, as it always was.
 *
 * Refused when the card has paid for anything — what its payments took, less
 * what went back to them — or, while it is still in use, holds less than the
 * sale put on it: giving the order's money back would then pay for goods
 * twice. Spending is read from the card's own rows, never from its balance
 * or its state alone: a top-up since, or a manager cancelling the card by
 * hand after it was spent, would hide it. Otherwise what is on the card is
 * written off with one row and the card is cancelled; a recipient who was
 * sent the card is told, and staff are told to look when anything but the
 * sale put value on it. A line that loaded no card and a sale already taken
 * back have nothing to recall. A card cancelled or run out by its last day
 * without a cent of it spent is dead already, and the order's money may go
 * back: what came to it since — a payment called off — is taken off it, and
 * what was written off when it was closed is set right (`offClosed`).
 *
 * A card that ran out by its last day after being spent is refused like any
 * spent card: its order is not cancelled and refunded through the recall,
 * and staff refund by hand what they judge is owed.
 *
 * The refusal's word is `used-up`, with what is left: the contract a ledger
 * answers in has no word of its own for "partly spent".
 *
 * With an `amount`, so much is given back and no more (`recallPart`, above).
 */
export function recall(input: PostingInput, answer: Answer): void {
  const sold = read(input, 'sold');
  const cards = read(input, 'card');
  const given = read(input, 'given');
  /** Every row of each card the sales loaded: what was spent from it is read here. */
  const history = read(input, 'history');
  const balances = new Balances(cards, scaleFor(input, ['amount'], cards, [...sold, ...given, ...history].flatMap((row) => [row['value'], row['taken']])));
  const scale = balances.scale;
  const cancelled = new Set<string>();
  const givenBack: GivenBack = new Map();
  const off: WrittenOff = new Map();
  for (const line of input.lines) {
    const part = textOf(line.inputs['amount']) !== null;
    const sale = line.inputs['sale'] as { table?: unknown; row?: unknown } | null | undefined;
    const loads = sold.filter((row) => same(row['source_table'], sale?.table) && same(row['source_row'], sale?.row) && (part || textOf(row['kind']) === 'issue'));
    if (loads.length === 0) {
      answer.note(line.line, 'not-linked');
      continue;
    }
    if (part) {
      recallPart(input, answer, line, balances, loads, givenBack, off);
      continue;
    }
    // What the sale put on each card and still has there: each load, less what a reverse took back against it.
    const put = new Map<string, bigint>();
    for (const row of loads) {
      const back = given.filter((one) => same(one['against_id'], row['id'])).reduce((total, one) => total + (toUnits(one['taken'], scale) ?? 0n), 0n);
      put.set(String(row['card_id']), (put.get(String(row['card_id'])) ?? 0n) + (toUnits(row['value'], scale) ?? 0n) - back);
    }
    for (const [id, loaded] of put) {
      const card = balances.card(id);
      if (card === undefined) throw new Error('a sale names a card that was not read');
      if (cancelled.has(id)) continue;
      if (loaded <= 0n) {
        // All of it was refunded, and now its sale is over too. A row of nothing says so: what a failed refund gives back later is no card's.
        const all = history.filter((row) => same(row['card_id'], id));
        if (given.some((row) => textOf(row['kind']) === 'recall' && same(row['card_id'], id)) && !saleOver(all, scale)) {
          answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind: 'recall', taken: balances.text(0n), value: balances.text(0n), balance_after: balances.text(balances.of(id)), ...booked(input, line, null) });
        }
        continue;
      }
      const rows = history.filter((row) => same(row['card_id'], id));
      const isLoad = (ref: unknown): boolean => loads.some((row) => same(row['id'], ref));
      const payments = paymentsOf(rows);
      // What the card's payments took, less what went back to them, plus what was taken again: the whole of each payment's chain.
      const spent = sumOf([...payments], scale);
      const status = textOf(card['status']);
      const dead = status === 'void' || status === 'expired';
      const balance = dead ? 0n : balances.of(id);
      if (spent > 0n || (!dead && balance < loaded)) {
        answer.refuse(line.line, 'used-up', balances.text(balance < 0n ? 0n : balance));
        continue;
      }
      if (dead) {
        // The sale's money goes, load by load: what came to the card after it was closed, and what was written off then. The card stays as it is.
        for (const load of loads.filter((row) => same(row['card_id'], id))) {
          const { live, ended } = leftOf(input, balances, load, NOTHING, off);
          if (live > 0n) answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind: 'recall', taken: balances.text(live), value: balances.text(live), balance_after: balances.text(balances.move(id, live)), ...booked(input, line, null) });
          offClosed(input, answer, line, balances, card['id'] ?? null, ended, null, off);
        }
        cancelled.add(id);
        continue;
      }
      cancelled.add(id);
      // Value put on by somebody else — a top-up, a correction by hand — goes with the card, and staff are told to look.
      const others = rows.some((row) => !isLoad(row['id']) && !isLoad(row['against_id']) && !payments.has(row));
      if (others || balance > loaded) answer.note(line.line, 'to-check');
      const ends = { card_id: card['id'] ?? null, kind: 'void' };
      answer.insert('card_ledger', line.line, { ...ends, taken: balances.text(loaded), value: balances.text(loaded), balance_after: balances.text(balances.move(id, loaded)), ...booked(input, line, 'ended') });
      // What was not the sale's ends here, and is no part of what the sale's app gives back.
      const more = balance - loaded;
      if (more > 0n) answer.insert('card_ledger', line.line, { ...ends, taken: balances.text(more), value: balances.text(more), balance_after: balances.text(balances.move(id, more)), ...booked(input, line, 'ended'), ...endedBy(id) });
      answer.update('gift_cards', line.line, card['id'] ?? null, { status: 'void', void_reason: textOf(line.inputs['reason']) ?? RECALL_REASON, ...(wasSent(card, input.today) ? { notify: 'cancelled' } : {}) });
    }
  }
}

/** What a manager does to a card by hand: the first value, more value, or a correction either way. */
export function cardAction(input: PostingInput, answer: Answer): void {
  const cards = read(input, 'card');
  const balances = new Balances(cards, scaleFor(input, ['amount'], cards, [input.settings['card_min'], input.settings['card_max']]));
  for (const line of input.lines) {
    const card = balances.card(line.inputs['card']);
    if (card === undefined) throw new Error('a hand action names a card that was not read');
    const action = textOf(line.inputs['action']);
    const amount = toUnits(line.inputs['amount'], balances.scale);
    const note = textOf(line.inputs['reason']);
    if (action === 'issue' || action === 'top_up') {
      if (amount === null) answer.refuse(line.line, 'not-allowed');
      else load(input, answer, line, balances, card, amount, { byHand: true, note, paid: line.inputs['paid_by'] });
      continue;
    }
    if (action !== 'adjust') throw new Error(`a hand action of an unknown kind: ${String(action)}`);
    // A correction is signed as the holder sees it: more on the card, or less.
    const state = unusable(card, input.today);
    if (state !== null) {
      answer.refuse(line.line, state);
      continue;
    }
    if (amount === null || amount === 0n) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const balance = balances.of(card['id']);
    if (amount < 0n && -amount > balance) {
      answer.refuse(line.line, 'empty', balances.text(balance));
      continue;
    }
    const after = balances.move(card['id'], -amount);
    answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind: 'adjust', taken: balances.text(-amount), value: balances.text(amount < 0n ? -amount : amount), balance_after: balances.text(after), ...(note === null ? {} : { note }), ...booked(input, line, 'corrected') });
  }
}

/** The most cards one batch makes: two rows each when they are sold at once, inside the most rows one answer may hold. */
export const BATCH_CARDS_MAX = 200;

/**
 * A BATCH OF PRINTED CARDS: so many cards of one amount, made in the save
 * that writes the batch, all of them or none.
 *
 * Each card remembers the batch it came from and the value it carries
 * (`face`), which is what its print shows. Made to be sold later — a card
 * at a market stall, paid for when somebody takes it — it is inactive and
 * holds nothing until the counter activates it (`activate`, below). Made
 * already paid for, each is active at once and loaded with its value by the
 * same row a card issued by hand gets, with the same last day.
 *
 * Whether cards are made at all, and of what amount, is judged as for any
 * card sold: never while a till's cards are brought in, never under the least
 * nor over the most a card holds.
 *
 * The batch names itself by its key (`map: {batch: "id"}`, a link), not as a
 * row (`{row: true}`): before the save writes it — when Adminium names the
 * locks — a new row has no key, and a row named without one is looked for
 * by the text "undefined", which Postgres refuses for a number. Nor is the
 * batch locked: nobody else sees it until its save commits.
 */
export function makeBatch(input: PostingInput, answer: Answer): void {
  const batches = read(input, 'batch');
  for (const line of input.lines) {
    // The batch by its own key, as a link: a row being made has none until it is written, and is then read by it.
    // Asked before then (to name what the save locks), there is nothing to make yet.
    if (textOf(line.inputs['batch']) === null) continue;
    const batch = batches.find((one) => same(one['id'], line.inputs['batch']));
    if (batch === undefined) throw new Error('a batch was made that was not read');
    const count = wholeOf(batch['count']);
    const balances = new Balances([], scaleOf(batch['amount'], input.settings['card_min'], input.settings['card_max']));
    const amount = toUnits(batch['amount'], balances.scale);
    if (cardsPaused(input) || count === null || count < 1 || count > BATCH_CARDS_MAX || amount === null || !withinLimits(input, amount, balances.scale, { balance: 0n, credit: false })) {
      answer.refuse(line.line, 'not-allowed');
      continue;
    }
    const sold = yes(batch['active']);
    const face = balances.text(amount);
    const source = actedBy(input, line);
    const note = textOf(batch['note']);
    for (let made = 1; made <= count; made += 1) {
      const label = `card:${String(made)}`;
      answer.insert('gift_cards', line.line, { kind: 'card', status: 'inactive', batch_id: batch['id'] ?? null, face, source_table: source.source_table, source_row: source.source_row, ...(sold ? firstLoad(input, false) : {}) }, label);
      if (sold) answer.insert('card_ledger', line.line, loadRow(input, line, balances, { '@row': label }, 'issue', amount, balances.move(label, -amount), note, batch['paid_by']));
    }
  }
}

/** A code as it is compared: capitals, letters and digits only, read as Adminium reads a typed code (O is 0, I and L are 1). */
const folded = (code: string): string => code.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');

/** Whether a typed code is this card's: with its two letters or without them, spaced and cased any way. */
export function isCodeOf(typed: unknown, stored: unknown): boolean {
  const [given, kept] = [folded(textOf(typed) ?? ''), folded(textOf(stored) ?? '')];
  if (given === '' || kept === '') return false;
  return given === kept || (kept.startsWith('GC') && given === kept.slice(2));
}

/**
 * A PRINTED CARD SOLD AT THE COUNTER: the person holding it types or scans
 * its code, and the card is loaded with exactly the value it was printed
 * with, and made active, with its last day from today.
 *
 * Adminium finds the card by the code typed (the row's link is its to fill);
 * the code is checked here once more, so a row that names a card without its
 * code activates nothing. Refused, by name, for a card that is already
 * active (`used-up`), cancelled (`void`), past its last day (`expired`), or
 * carries no printed value (`not-valid`: it was not made in a batch, and is
 * loaded by hand). Cards paused, and a value outside what a card is sold
 * for today, are refused as any load is (`not-allowed`).
 */
export function activate(input: PostingInput, answer: Answer): void {
  const cards = read(input, 'card');
  const balances = new Balances(cards, scaleFor(input, [], cards, [input.settings['card_min'], input.settings['card_max'], ...cards.map((card) => card['face'])]));
  for (const line of input.lines) {
    const card = balances.card(line.inputs['card']);
    if (card === undefined || textOf(card['kind']) !== 'card' || !isCodeOf(line.inputs['code'], card['code'])) {
      answer.refuse(line.line, 'not-valid');
      continue;
    }
    const status = textOf(card['status']);
    const lastDay = textOf(card['expires_on']);
    if (status === 'void') answer.refuse(line.line, 'void');
    else if (status === 'expired' || (lastDay !== null && lastDay < input.today)) answer.refuse(line.line, 'expired');
    else if (status !== 'inactive' || balances.activated.has(String(card['id']))) answer.refuse(line.line, 'used-up');
    else {
      const face = toUnits(card['face'], balances.scale);
      if (face === null || face <= 0n) answer.refuse(line.line, 'not-valid');
      else load(input, answer, line, balances, card, face, { byHand: true, note: textOf(line.inputs['reason']), paid: line.inputs['paid_by'] });
    }
  }
}

/** A card cancelled, or past its last day: what was left on it is closed out with one row. A card holding nothing needs none. */
export function close(input: PostingInput, answer: Answer, kind: 'void' | 'expire'): void {
  const cards = read(input, 'card');
  const balances = new Balances(cards, scaleFor(input, [], cards));
  for (const line of input.lines) {
    const named = line.inputs['card'] as { row?: unknown } | null | undefined;
    const card = cards.find((one) => same(one['id'], named?.row)) ?? (cards.length === 1 ? cards[0] : undefined);
    if (card === undefined) throw new Error('a card was closed that was not read');
    const balance = balances.of(card['id']);
    if (balance <= 0n) continue;
    answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind, taken: balances.text(balance), value: balances.text(balance), balance_after: balances.text(balances.move(card['id'], balance)), ...booked(input, line, 'ended') });
  }
}

/**
 * A card brought in from a till, one old row at a time: the old row's amount,
 * in the holder's sign, at the moment it happened. The first row makes the
 * card active; no mail goes out for a card somebody already holds, and it
 * keeps no last day.
 */
export function move(input: PostingInput, answer: Answer): void {
  const cards = read(input, 'card');
  const balances = new Balances(cards, scaleFor(input, ['amount'], cards));
  const KINDS: Readonly<Record<string, string>> = { issue: 'issue', reload: 'top_up', top_up: 'top_up', redeem: 'spend', spend: 'spend', refund: 'refund', adjust: 'adjust' };
  const activated = new Set<string>();
  /** Old cards this answer makes, by the till's key for them: the name each goes by for the rest of the answer. */
  const made = new Map<string, string>();
  for (const line of input.lines) {
    const old = textOf(line.inputs['old_card']);
    const card = cards.find((one) => same(one['moved_from'], line.inputs['old_card']));
    const amount = toUnits(line.inputs['amount'], balances.scale);
    const kind = KINDS[textOf(line.inputs['kind']) ?? ''];
    const at = textOf(line.inputs['at']) ?? input.now;
    const note = textOf(line.inputs['note']);
    if (card === undefined) {
      /*
       * The card's first old row, and no card yet: it is made here, under the
       * code it has always had. Nobody types that code — it comes from the
       * till's own row — and a second row of the same card in this answer
       * points at the card this one made.
       */
      const code = oldCode(line.inputs['old_code']);
      if (old === null || code === null) throw new Error('an old row was brought in for a card that was not made, and it names no code to make it with');
      /*
       * A card is made only while the move runs: its latch (`cards_paused`) is
       * the one thing only a Super Admin sets, and nothing a guest or a rule
       * of somebody's own can stand in for. Without it a row written into a
       * table that posts here would mint a card of any worth under any code.
       */
      if (!yes(input.settings['cards_paused']) || input.origin === 'public') {
        answer.refuse(line.line, 'not-allowed');
        continue;
      }
      if (amount === null || kind === undefined) throw new Error('an old row with no amount, or of an unknown kind');
      let label = made.get(old);
      if (label === undefined) {
        label = `card:${old}`;
        made.set(old, label);
        answer.insert('gift_cards', line.line, { kind: 'card', code, status: 'active', issued_at: at, moved_from: old, moved_table: textOf(line.inputs['old_table']) ?? '', moving: true }, label);
      }
      // The till wrote what the holder gained; the ledger writes what was taken.
      const after = balances.move(label, -amount);
      answer.insert('card_ledger', line.line, { card_id: { '@row': label }, kind, taken: balances.text(-amount), value: balances.text(amount < 0n ? -amount : amount), balance_after: balances.text(after), ...(note === null ? {} : { note }), ...actedBy(input, line), books_way: 'brought', at });
      continue;
    }
    if (amount === null || kind === undefined) throw new Error('an old row with no amount, or of an unknown kind');
    const after = balances.move(card['id'], -amount);
    answer.insert('card_ledger', line.line, { card_id: card['id'] ?? null, kind, taken: balances.text(-amount), value: balances.text(amount < 0n ? -amount : amount), balance_after: balances.text(after), ...(note === null ? {} : { note }), ...actedBy(input, line), books_way: 'brought', at });
    if (textOf(card['status']) === 'inactive' && !activated.has(String(card['id']))) {
      activated.add(String(card['id']));
      answer.update('gift_cards', line.line, card['id'] ?? null, { status: 'active', issued_at: at });
    }
  }
}

/**
 * An old card's code as it is kept: capitals, letters and digits only, behind
 * the word every card's code has. Only a written `GC-` is that word: a till's
 * code that happens to begin with the two letters keeps them.
 */
function oldCode(given: unknown): string | null {
  const raw = (textOf(given) ?? '').trim().toUpperCase();
  const body = (raw.startsWith('GC-') ? raw.slice(3) : raw).replace(/[^0-9A-Z]/g, '');
  return body === '' ? null : `GC-${body}`;
}
