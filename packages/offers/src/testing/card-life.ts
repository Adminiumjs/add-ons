/**
 * ONE GIFT CARD'S LIFE, MADE UP.
 *
 * Sold, topped up, spent, payments called off, its sales refunded in parts,
 * refunds that fail and refunds that go through after all, money given back to
 * it and taken again, the top-up undone at the till, the sale or the card
 * cancelled, that cancel of the sale taken back, the card run out: any of it, in any order. After every step
 * the one rule is asked: money refunded, money spent and what stands on the
 * card are together never more than what was put on it. And the books, which
 * hear of a sale, a payment and a refund from the app and of the rest from
 * this add-on, always owe on the card what is left on it.
 *
 * The same lives are led twice: against the row rules alone, many thousand of
 * them (`rows/card-life.test.ts`), and in a running Adminium on each database
 * (`contract/recall.contract.test.ts`). Whole cents throughout.
 */
export interface CardNow {
  status: string;
  balance: number;
  /** What its history adds up to. */
  rows: number;
  /** What of it this add-on tells the books itself: every row that is not an app's to book. */
  told: number;
  /** What of it an app's rows say, and what stands written off as ended. */
  apps: number;
  ended: number;
  /** The mails its holder was sent of its own accord, so far. */
  notify: string | null;
}
export interface Refunded<R> {
  ref?: R;
  /** Refused, with what could still go back. */
  left?: number;
}
/** What the card's world can do. A payment, a sale or a cancel may be refused; a payment called off and a refund that fails never are. */
export interface CardWorld<P, R> {
  /** Another sale that loads the same card. */
  topUp(amount: number): Promise<boolean>;
  /** Value the place gives on top. */
  bonus(amount: number): Promise<boolean>;
  pay(amount: number): Promise<P | null>;
  callOff(payment: P): Promise<void>;
  /** So much of a payment goes back to the card, by a row of its own; and that row did not go through. */
  giveBack(payment: P, amount: number): Promise<P>;
  takeAgain(given: P): Promise<void>;
  /** The second sale undone by its own reverse, as a till undoes a ticket: never refused. */
  undoTopUp(): Promise<void>;
  refund(sale: 'first' | 'second', amount: number): Promise<Refunded<R>>;
  fail(refund: R): Promise<void>;
  /** A refund that had failed goes through after all: false when the card no longer has it. */
  succeed(refund: R): Promise<boolean>;
  cancelSale(): Promise<boolean>;
  /** That cancel taken back: never refused. */
  uncancelSale(): Promise<void>;
  cancelCard(): Promise<void>;
  expire(): Promise<void>;
  look(): Promise<CardNow>;
}

const FIRST = 5000;
/** The same numbers for the same seed, on every machine. */
export function dice(seed: number): (sides: number) => number {
  let now = seed >>> 0;
  return (sides) => {
    now = (now + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(now ^ (now >>> 15), now | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) % sides;
  };
}
const money = (cents: number): string => (cents / 100).toFixed(2);

/** Leads one life of so many steps on a card just sold for 50.00, and says what happened; throws, with the whole life, where a rule is broken. */
export async function liveOn<P, R>(world: CardWorld<P, R>, roll: (sides: number) => number, steps: number): Promise<string[]> {
  const told: string[] = ['sold for 50.00'];
  const sales = { first: { paid: FIRST, back: 0 }, second: { paid: 0, back: 0 } };
  /** What the app's own days say is owed for each sale: sold, less what went back of it. A sale cancelled as a whole owes nothing more. */
  const owed = { first: FIRST, second: 0 };
  /** What each refund took of that, so that much is owed again when it fails. */
  const took = new Map<R, number>();
  const booksBack = (ref: R, sale: 'first' | 'second', amount: number): void => {
    took.set(ref, Math.min(amount, owed[sale]));
    owed[sale] -= took.get(ref)!;
  };
  let bonus = 0;
  let saleCancelled = false;
  /** Whether a person cancelled it or its last day passed: then it is never a card again. */
  let closed: string | null = null;
  let mailedAtClosing: string | null = null;
  /** `short`: what of it was to be taken again and was not there. Called off, it gives back that much less. */
  const payments: { ref: P; amount: number; short: number }[] = [];
  /** What went back to the card from a payment, and may still be taken again: nothing, once the payment itself was called off. */
  const returned: { ref: P; of: P; amount: number; over?: true }[] = [];
  /** What an app's row took back that the card did not hold: spent, so nobody but a person can put it right. Staff were told. */
  let short = 0;
  let undone = false;
  /** `late`: money of a sale that was cancelled by then. */
  const standing: { ref: R; sale: 'first' | 'second'; amount: number; late: boolean }[] = [];
  const failed: typeof standing = [];
  let now = await world.look();
  const wrong = (what: string): never => {
    throw new Error(`${what}\n   ${told.join('\n   ')}\n   now ${now.status} ${money(now.balance)}`);
  };
  /**
   * How much less than `wanted` an app's row took off the card. Only what was spent may be missing: what stood on the
   * card, and what was written off as ended when it was closed, is found.
   */
  const missing = (before: CardNow, after: CardNow, wanted: number): number => {
    const took = before.apps - after.apps;
    const there = before.balance + before.ended;
    if (took !== Math.min(wanted, there)) wrong(`${money(took)} of ${money(wanted)} taken off, and ${money(there)} was there`);
    return wanted - took;
  };
  const cents = (most: number): number => Math.min(most, 1 + roll(5) * 1000 + roll(3) * 333 + (roll(4) === 0 ? most : 0));
  for (let step = 0; step < steps; step += 1) {
    const what = roll(20);
    const active = now.status === 'active';
    if (what <= 2) {
      if (!active) continue;
      const amount = cents(FIRST);
      const ref = await world.pay(amount);
      if (ref === null) {
        if (now.balance >= amount) wrong(`a payment of ${money(amount)} was refused`);
        continue;
      }
      payments.push({ ref, amount, short: 0 });
      told.push(`spent ${money(amount)}`);
    } else if (what <= 4) {
      const [one] = payments.splice(roll(payments.length || 1), 1);
      if (one === undefined) continue;
      await world.callOff(one.ref);
      for (let n = returned.length - 1; n >= 0; n -= 1) if (returned[n]!.of === one.ref) returned[n]!.over = true;
      short -= one.short;
      told.push(`the payment of ${money(one.amount)} called off`);
    } else if (what <= 8) {
      const name = sales.second.paid > 0 && roll(3) === 0 ? 'second' : 'first';
      // A sale that was undone is over: nothing of it is refunded any more.
      if (name === 'second' && undone) continue;
      const sale = sales[name];
      // What the app itself holds to: never more than was paid and not given back.
      const most = sale.paid - sale.back;
      if (most <= 0) continue;
      const amount = cents(most);
      const { ref, left } = await world.refund(name, amount);
      if (ref === undefined) {
        told.push(`refund of ${money(amount)} of the ${name} sale refused, ${money(left ?? -1)} left`);
        if (left === undefined || left < 0 || left >= amount) wrong('refused although it was there');
        // What stands on the card of its only sale can always go back.
        if (sales.second.paid === 0 && bonus === 0 && left! < Math.min(most, now.balance)) wrong(`refused although ${money(now.balance)} stand on it`);
        continue;
      }
      sale.back += amount;
      booksBack(ref, name, amount);
      standing.push({ ref, sale: name, amount, late: name === 'first' && saleCancelled });
      told.push(`${money(amount)} of the ${name} sale refunded`);
    } else if (what <= 11) {
      const [one] = standing.splice(roll(standing.length || 1), 1);
      if (one === undefined) continue;
      await world.fail(one.ref);
      sales[one.sale].back -= one.amount;
      // Once the sale is cancelled a refund that fails is money owed to the buyer, and no card's.
      if (one.sale !== 'first' || !saleCancelled) owed[one.sale] += took.get(one.ref) ?? 0;
      failed.push(one);
      told.push(`the refund of ${money(one.amount)} failed`);
    } else if (what === 12) {
      const at = roll(failed.length || 1);
      const one = failed[at];
      // The app's own limit again: the money may have gone back another way since.
      if (one === undefined || (one.sale === 'second' && undone) || sales[one.sale].paid - sales[one.sale].back < one.amount) continue;
      const went = await world.succeed(one.ref);
      told.push(`the refund of ${money(one.amount)} ${went ? 'went through after all' : 'could not go through: the card no longer has it'}`);
      if (went) {
        failed.splice(at, 1);
        sales[one.sale].back += one.amount;
        booksBack(one.ref, one.sale, one.amount);
        one.late = one.sale === 'first' && saleCancelled;
        standing.push(one);
      }
    } else if (what === 13) {
      const amount = [2500, 1000][roll(2)]!;
      if (roll(2) === 0) {
        if (sales.second.paid > 0 || !(await world.topUp(2500))) continue;
        sales.second.paid = 2500;
        owed.second = 2500;
        told.push('topped up by a second sale of 25.00');
      } else if (await world.bonus(amount)) {
        bonus += amount;
        told.push(`${money(amount)} given on top`);
      }
    } else if (what === 16) {
      const one = payments[roll(payments.length || 1)];
      if (one === undefined || one.amount - one.short <= 0) continue;
      const amount = cents(one.amount - one.short);
      returned.push({ ref: await world.giveBack(one.ref, amount), of: one.ref, amount });
      one.amount -= amount;
      told.push(`${money(amount)} of a payment given back to it`);
    } else if (what === 17) {
      const [one] = returned.splice(roll(returned.length || 1), 1);
      if (one === undefined) continue;
      const before = await world.look();
      await world.takeAgain(one.ref);
      if (one.over === true) {
        const after = await world.look();
        if (after.balance !== before.balance || after.apps !== before.apps) wrong('its payment was called off, and what went back of it is taken again');
        told.push('money given back of a payment called off did not go through');
        continue;
      }
      const paid = payments.find((other) => other.ref === one.of)!;
      const lost = missing(before, await world.look(), one.amount);
      paid.amount += one.amount;
      paid.short += lost;
      short += lost;
      told.push(`${money(one.amount)} given back taken again`);
    } else if (what === 18) {
      if (sales.second.paid === 0 || undone) continue;
      const before = await world.look();
      const wanted = sales.second.paid - sales.second.back;
      await world.undoTopUp();
      undone = true;
      sales.second.back = sales.second.paid;
      const lost = missing(before, await world.look(), wanted);
      owed.second = 0;
      short += lost;
      told.push(`the top-up undone${lost > 0 ? `, ${money(lost)} of it was not there` : ''}`);
    } else if (what === 19) {
      // A cancelled sale whose money went back since stays cancelled: what a refund took of it then is no longer written down.
      if (!saleCancelled || standing.some((one) => one.late)) continue;
      await world.uncancelSale();
      saleCancelled = false;
      // The sale stands again, less what was refunded of it.
      owed.first = sales.first.paid - sales.first.back;
      told.push('that cancel taken back');
    } else if (what === 14) {
      if (saleCancelled || roll(2) === 0) continue;
      const went = await world.cancelSale();
      if (went) {
        saleCancelled = true;
        owed.first = 0;
      }
      told.push(`the first sale ${went ? 'cancelled' : 'could not be cancelled'}`);
      // All of its money goes back now: none of it stays on the card, whatever state it is in.
      if (went && (await world.look()).balance > sales.second.paid - sales.second.back + bonus + short) wrong('the sale is cancelled and its money still on the card');
    } else {
      if (!active || roll(2) === 0) continue;
      if (roll(2) === 0) await world.cancelCard();
      else await world.expire();
      closed = (await world.look()).status;
      mailedAtClosing = (await world.look()).notify;
      told.push(closed === 'void' ? 'cancelled by hand' : 'run out');
    }
    now = await world.look();
    if (now.rows !== now.balance || now.balance < 0) wrong(`its history adds up to ${money(now.rows)}`);
    const back = sales.first.back + sales.second.back;
    const spent = payments.reduce((total, one) => total + one.amount, 0);
    const paid = sales.first.paid + sales.second.paid;
    if (back + spent + now.balance > paid + bonus + short) wrong(`refunded ${money(back)}, spent ${money(spent)}, on the card ${money(now.balance)}: more than the ${money(paid)} paid and ${money(bonus)} given`);
    const books = owed.first + owed.second - spent + now.told;
    if (books !== now.balance - short) wrong(`the books owe ${money(books)} on it`);
    if (closed !== null && (now.status !== closed || now.notify !== mailedAtClosing)) wrong('a closed card is a card again, or its holder was mailed');
    if (now.status === 'active' && now.ended !== 0) wrong(`${money(now.ended)} stands written off, and the card is in use`);
    // Cancelled for being empty: never with money on it.
    if (closed === null && !saleCancelled && now.status === 'void' && now.balance > 0) wrong('money on a card nobody cancelled, and nobody can spend it');
  }
  return told;
}
