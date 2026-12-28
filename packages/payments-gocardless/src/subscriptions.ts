/**
 * THE MEMBERSHIPS HALF: `subscription-provider@1` spoken to GoCardless.
 *
 * How a bank debit differs from a card, and what this half does about it:
 *
 *   - No prices. A price is its own reference (`terms.ts`), and a
 *     subscription is a GoCardless one with that amount. It can count its
 *     payments, so a fixed number of them ends by itself.
 *   - The page sets up a MANDATE, not a subscription: GoCardless makes none on
 *     its page for SEPA or Bacs. So `signupStatus`, when it finds the mandate
 *     set up, makes the subscription (once: its key is the sign-up's, and the
 *     mandate's subscriptions are read first) and only then answers "completed".
 *   - The first debit is days away, and each one is on its way for days. A
 *     period is `open` while its payment waits to go to the bank, `processing`
 *     once it went, `paid` when the bank confirmed it.
 *   - A debit that was confirmed can fail or be taken back afterwards. The
 *     contract has no word for a paid period that was reversed: the period
 *     reads failed from then on, and the payment is told as a lost dispute
 *     (`news.ts`), which takes its money and its time back.
 *   - GoCardless has no end at a date and no end that can be taken back. An
 *     end asked for is written in the subscription's own notes, and the
 *     subscription is PAUSED there as soon as no wanted payment is left: a
 *     pause makes no further payment and can be undone. When the day comes it
 *     is cancelled. A pause asked for is written there too.
 *   - WHAT IS WRITTEN IS KEPT. Most of what is done here takes several calls,
 *     and any of them can fail. So an end or a pause is written down first,
 *     and taken off last when it is taken back; every read puts the
 *     subscription and its waiting debits where the notes say (`keep`). A
 *     call that failed half way is finished, or undone, by whatever comes
 *     next: the same call again, or a mere look.
 *   - Pausing or ending does not stop a payment GoCardless has already made.
 *     One that has not gone to the bank is cancelled here; one that has is
 *     collected, and the member keeps the time it pays for.
 *   - No page to change a bank account on: a new account is a new sign-up.
 */

import {
  FIRST_CHARGE_MIN_LEAD_MS,
  providerError,
  type CancelInput,
  type ChangeInput,
  type ChangeMade,
  type ChangePreview,
  type CreateSubscriptionProvider,
  type CredentialCheck,
  type CustomerEnsured,
  type CustomerInput,
  type ManageLink,
  type ManageLinkInput,
  type PaymentProviderContext,
  type PeriodsQuery,
  type PortalEnsured,
  type PortalInput,
  type PriceEnsured,
  type PriceInput,
  type ProviderError,
  type RefundInput,
  type RefundState,
  type ResumeInput,
  type SignupInput,
  type SignupStarted,
  type SignupState,
  type SubscriptionEvent,
  type SubscriptionMissedEvents,
  type SubscriptionPeriod,
  type SubscriptionPeriods,
  type SubscriptionProvider,
  type SubscriptionState,
  type SubscriptionStatus,
  type WebhookDelivery,
} from '@adminium/add-on-host/contracts';

import { asObject, createClient, isError, isRefusal, linkOf, list, metaOf, momentOf, noWayBack, text, type Json, type Refusal } from './client.ts';
import { decimalOf, readMinor, toCollect, toMinor } from './money.ts';
import { pageLanguage } from './locale.ts';
import { membershipNews, worstFirst } from './news.ts';
import { chargeDay, DAY_MS, dayMs, dayText, later, markOf, notesOf, notesText, priceRefOf, termsOf, type Notes, type Terms } from './terms.ts';
import { GOCARDLESS_ADD_ON_KEY, type GocardlessOptions } from './transport.ts';
import { MAX_INTERVAL, META, METHOD, PATHS, SCHEMES, SIGNUP_LIFETIME_MS } from './wire.ts';

const UNITS = { week: 'weekly', month: 'monthly', year: 'yearly' } as const;
/** Periods in one answer: as many as the contract takes. */
const PERIODS_PAGE = 100;
/**
 * A debit due on a weekend or a bank holiday moves to the next working day,
 * four days at most (Easter). A payment due this close before an end asked for
 * would pay for time after it.
 */
const ROLL_MS = 5 * DAY_MS;

/** A payment of a subscription, as this half reads it. */
interface Charge {
  id: string;
  status: string;
  minor: number;
  currency: string;
  /** The day it is taken, as its first moment in UTC. */
  day: number;
  fee: boolean;
  scheme: string | null;
  /** Which of the subscription's own days it is for, counted from its start; null when that cannot be told. */
  slot: number | null;
  /** The end of the time it pays for. */
  end: number;
}

/** A subscription with everything a call reads of it. */
interface Held {
  ref: string;
  body: Json;
  status: string;
  notes: Notes;
  terms: Terms | null;
  charges: Charge[];
  mandate: string | null;
}

const FAILED = new Set(['failed', 'charged_back']);
const PAID = new Set(['confirmed', 'paid_out']);
const VOID = new Set(['cancelled', 'customer_approval_denied']);
/** Not gone to the bank yet: it can still be stopped. */
const WAITING = new Set(['pending_submission', 'pending_customer_approval']);
/** What a debit asked for here, in place of one the subscription will not make, carries where a sign-up keeps its notes: the day it is for. */
const IN_PLACE = 'for:';
/** A change is tried so often against a look that pauses the subscription again meanwhile. */
const TRIES = 3;
/** What GoCardless answers to a change of a subscription that has made its last payment. */
const LAST_MADE = 'subscription_already_ended';

const stateOfCharge = (charge: Charge): SubscriptionPeriod['state'] => (PAID.has(charge.status) ? 'paid' : FAILED.has(charge.status) ? 'failed' : VOID.has(charge.status) ? 'void' : charge.status === 'submitted' ? 'processing' : 'open');

export function createGocardlessSubscriptions(context: PaymentProviderContext, options: GocardlessOptions = {}): SubscriptionProvider {
  const now = options.now ?? (() => Date.now());
  const client = createClient(context, { now });
  const { live, request } = client;

  // ─── reading a subscription ──────────────────────────────────────────────

  /** The days a subscription charges on by its own calendar, weekends included: the so-manieth from its start. */
  type Calendar = (slot: number) => number;
  function calendarOf(body: Json, terms: Terms | null): Calendar | null {
    const start = dayMs(body['start_date']);
    return start === null || terms === null ? null : (slot) => later(start, terms.every, terms.count * slot);
  }
  /** The slot a day falls in: a debit is taken on its day or, over a weekend or a holiday, a few days after it. */
  function slotAt(calendar: Calendar, day: number): number {
    let slot = 0;
    while (slot < 5_000 && calendar(slot + 1) <= day) slot += 1;
    return slot;
  }

  function chargeOf(body: Json, ref: string, terms: Terms | null, calendar: Calendar | null): Charge | null {
    const id = text(body['id']);
    const minor = readMinor(body['amount']);
    const currency = text(body['currency'])?.toUpperCase() ?? null;
    const day = dayMs(body['charge_date']) ?? dayMs(body['created_at']);
    if (id === null || minor === null || minor === 0 || currency === null || day === null) return null;
    const note = metaOf(body, META.notes);
    const inPlace = note?.startsWith(IN_PLACE) === true ? dayMs(note.slice(IN_PLACE.length)) : null;
    const fee = isFee(body, ref);
    const slot = fee || calendar === null ? null : slotAt(calendar, inPlace ?? day);
    // One in place of another may be taken later than its day, and still pays for that one's time only.
    const end = inPlace === null || slot === null ? later(day, terms?.every ?? 'month', terms?.count ?? 1) : Math.max(calendar!(slot + 1), day + DAY_MS);
    return { id, status: text(body['status']) ?? 'pending_submission', minor, currency, day, fee, scheme: text(body['scheme']), slot, end };
  }

  /** Whether a payment of a subscription's mandate is its joining fee: asked for beside the subscription, and not in place of a debit of it. */
  const isFee = (body: Json, ref: string): boolean => linkOf(body, 'subscription') === null && metaOf(body, META.price) === ref && metaOf(body, META.notes)?.startsWith(IN_PLACE) !== true;

  /**
   * How the payments and the subscription of a mandate are found: by its
   * customer, whom each sign-up makes anew. GoCardless can replace a mandate
   * (when a business gets a name of its own on bank statements), and what was
   * made with the old one may then not be listed with the new one.
   */
  const customers = new Map<string, string>();
  async function ownerOf(mandate: string): Promise<Record<string, string> | ProviderError> {
    let customer = customers.get(mandate) ?? null;
    if (customer === null) {
      const found = await request('GET', PATHS.mandate(mandate), 'mandates');
      if (isError(found)) return found.code === 'NOT_FOUND' ? { mandate } : found;
      customer = linkOf(found, 'customer');
      if (customer !== null) customers.set(mandate, customer);
    }
    return customer === null ? { mandate } : { customer };
  }

  /** Everything a subscription took, whichever mandate it was taken with. */
  async function chargesOf(ref: string, body: Json, terms: Terms | null): Promise<Charge[] | ProviderError> {
    const mandate = linkOf(body, 'mandate');
    const owner = mandate === null ? { subscription: ref } : await ownerOf(mandate);
    if (isError(owner)) return owner;
    const rows = await client.all(PATHS.payments, 'payments', owner);
    if (isError(rows)) return rows;
    const calendar = calendarOf(body, terms);
    return rows
      .filter((one) => linkOf(one, 'subscription') === ref || metaOf(one, META.price) === ref)
      .map((one) => chargeOf(one, ref, terms, calendar))
      .filter((one): one is Charge => one !== null)
      .sort((a, b) => a.day - b.day || Number(b.fee) - Number(a.fee) || (a.id < b.id ? -1 : 1));
  }

  async function holdOf(body: Json): Promise<Held | ProviderError> {
    const ref = text(body['id']);
    const status = text(body['status']);
    if (ref === null || status === null) return providerError('UNAVAILABLE', 'GoCardless sent a subscription with no id.');
    let notes = notesOf(metaOf(body, META.notes));
    const terms = termsOf(metaOf(body, META.price));
    const mandate = linkOf(body, 'mandate');
    const charges = await chargesOf(ref, body, terms);
    if (isError(charges)) return charges;
    // With its last payment made it takes no more changes, whatever it is called: GoCardless says `finished` only later.
    const spent = status === 'finished' || (status === 'active' && readMinor(body['count']) !== null && list(body['upcoming_payments']).length === 0 && charges.some((one) => !one.fee));
    if (spent && mandate !== null) {
      const found = await request('GET', PATHS.mandate(mandate), 'mandates');
      if (isError(found)) {
        if (found.code !== 'NOT_FOUND') return found;
      } else notes = notesOf(metaOf(found, META.notes)) ?? notes;
    }
    return { ref, body, status: spent ? 'finished' : status, notes: notes ?? { q: 1, f: null, j: null }, terms, charges, mandate };
  }

  async function hold(ref: string): Promise<Held | ProviderError> {
    const body = await request('GET', PATHS.subscription(ref), 'subscriptions');
    return isError(body) ? body : holdOf(body);
  }

  /** The day of the next payment GoCardless has announced and not made yet, or null. */
  function nextDay(held: Held): number | null {
    const days = list(held.body['upcoming_payments']).map((one) => dayMs(one['charge_date'])).filter((one): one is number => one !== null);
    return days.length === 0 ? null : Math.min(...days);
  }

  const periodsIn = (held: Held): Charge[] => held.charges.filter((one) => !one.fee && !VOID.has(one.status));
  /** The end of the time that is paid for or whose money has gone to be collected; null when there is none. */
  function paidEnd(held: Held): number | null {
    const ends = periodsIn(held).filter((one) => PAID.has(one.status) || one.status === 'submitted').map((one) => one.end);
    return ends.length === 0 ? null : Math.max(...ends);
  }

  /** When an end asked for takes effect: its own day, or the end of what is paid (a debit already at the bank included). */
  function endingAt(held: Held): number | null {
    const asked = held.notes.e;
    if (asked === undefined) return null;
    return asked.paid ? Math.max(asked.at, paidEnd(held) ?? 0) : asked.at;
  }

  /** The day the first debit is taken, while none has been: null once one has. */
  function firstDay(held: Held): number | null {
    const taken = periodsIn(held).some((one) => one.day <= now());
    if (taken) return null;
    const days = [...periodsIn(held).map((one) => one.day), ...(nextDay(held) === null ? [] : [nextDay(held)!]), ...(dayMs(held.body['start_date']) === null ? [] : [dayMs(held.body['start_date'])!])];
    return days.length === 0 ? null : Math.min(...days);
  }

  // ─── stopping ────────────────────────────────────────────────────────────

  /** A refusal that leaves the thing as it was asked to be (stopped already) is no refusal. */
  const act = async (path: string, envelope: string, settled: readonly string[] = []): Promise<ProviderError | null> => {
    const done = await client.call('POST', path, envelope, {});
    return !isRefusal(done) || done.reasons.some((one) => settled.includes(one)) ? null : done.error;
  };

  /** Cancels the payments that have not gone to the bank and are due on or after a day. */
  async function stopCharges(held: Held, from: number): Promise<ProviderError | null> {
    for (const charge of held.charges) {
      if (!WAITING.has(charge.status)) continue;
      if (charge.day < from) continue;
      // Gone to the bank a moment ago: it is collected, and pays for its time.
      const failed = await act(PATHS.paymentCancel(charge.id), 'payments', ['cancellation_failed']);
      if (failed !== null) return failed;
    }
    return null;
  }

  const pauseIt = (ref: string, settled: readonly string[]): Promise<ProviderError | null> => act(PATHS.subscriptionAction(ref, 'pause'), 'subscriptions', settled);
  const wake = (ref: string): Promise<ProviderError | null> => act(PATHS.subscriptionAction(ref, 'resume'), 'subscriptions', ['subscription_not_paused']);

  const metaWith = (held: Held, notes: Notes, price = metaOf(held.body, META.price) ?? ''): Json => ({ [META.owner]: metaOf(held.body, META.owner) ?? '', [META.price]: price, [META.notes]: notesText(notes) });

  /**
   * Changes a subscription. GoCardless changes nothing on one that is paused,
   * its metadata included: it is started for the change. A look at the same
   * moment may pause it again before the change is through, so that is tried again.
   */
  async function change(held: Held, body: Json): Promise<Json | Refusal> {
    for (let tries = 1; ; tries += 1) {
      if (held.status === 'paused' || tries > 1) {
        const woken = await client.call('POST', PATHS.subscriptionAction(held.ref, 'resume'), 'subscriptions', {});
        if (isRefusal(woken) && !woken.reasons.includes('subscription_not_paused')) return woken;
      }
      const done = await client.call('PUT', PATHS.subscription(held.ref), 'subscriptions', body);
      if (!isRefusal(done) || !done.reasons.includes('subscription_not_active') || held.status === 'pending_customer_approval' || tries === TRIES) return done;
    }
  }

  /**
   * The notes of a subscription that takes no more changes are kept on its
   * mandate, which is its alone. It may become one at any moment: started
   * again on the last possible day it makes its last debit at once.
   */
  async function writeNotes(held: Held, notes: Notes): Promise<ProviderError | null> {
    const done = held.status === 'finished' ? await noteOnMandate(held, notes) : await change(held, { metadata: metaWith(held, notes) });
    const last = isRefusal(done) && held.status !== 'finished' && done.reasons.includes(LAST_MADE) ? await noteOnMandate(held, notes) : done;
    return isRefusal(last) ? last.error : null;
  }
  const noteOnMandate = (held: Held, notes: Notes): Promise<Json | Refusal> =>
    held.mandate === null ? client.call('PUT', PATHS.subscription(held.ref), 'subscriptions', { metadata: metaWith(held, notes) }) : client.call('PUT', PATHS.mandate(held.mandate), 'mandates', { metadata: { [META.notes]: notesText(notes) } });

  /**
   * A change of one that is, and stays, stopped: its notes, and with a `body`
   * what it takes. That it is paused goes with the change, for one that was
   * paused in GoCardless itself as well: were the next call lost, a look would
   * pause it again. It is paused again whether or not the change was taken.
   */
  async function whileStopped(held: Held, notes: Notes, body: Json | null = null, price?: string): Promise<Json | Refusal> {
    const kept: Notes = held.status !== 'paused' || held.notes.e !== undefined ? notes : { ...notes, p: true };
    let done = await change(held, { ...body, metadata: metaWith(held, kept, price) });
    if (isRefusal(done) && done.reasons.includes(LAST_MADE) && body === null) done = await noteOnMandate(held, kept);
    if (held.status !== 'paused') return done;
    // With its last debit made it cannot be paused: that debit is stopped, here or by the look its notes ask for.
    const failed = await pauseIt(held.ref, ['subscription_cannot_be_paused', LAST_MADE]);
    if (isRefusal(done) && held.notes.e === undefined && held.notes.p === undefined) {
      // Nothing is written down to stop what was made in between by. Was it the last one, the pause is written down now, so that it can be taken back.
      const after = await hold(held.ref);
      if (!isError(after) && after.status === 'finished') await noteOnMandate(after, { ...held.notes, p: true });
      if (!isError(after)) await stopCharges({ ...after, charges: after.charges.filter((one) => !one.fee) }, now());
    }
    return isRefusal(done) || failed === null ? done : { error: failed, status: 0, reasons: [], conflicting: null, refundIn: null };
  }

  /**
   * The days that were passed over: a stopped debit is never made again (with
   * a set number of payments it even counts as made), and one that fell due
   * during a pause was not made at all. (Of a set number that one is made at
   * the end instead, so asking for it would take one too many.) From the last
   * debit that stands to the next one GoCardless will make, without those
   * whose time is over.
   */
  function passedOver(held: Held): { slot: number; day: number; stopped: number }[] {
    const calendar = calendarOf(held.body, held.terms);
    if (calendar === null || !['active', 'paused', 'finished'].includes(held.status)) return [];
    const own = held.charges.filter((one) => !one.fee && one.slot !== null);
    const next = held.status === 'paused' ? dayMs(held.body['earliest_charge_date_after_resume']) : nextDay(held);
    const counted = readMinor(held.body['count']) !== null;
    const until = next !== null ? slotAt(calendar, next) : counted ? own.reduce((last, one) => Math.max(last, one.slot! + 1), 0) : 0;
    const out: { slot: number; day: number; stopped: number }[] = [];
    for (let slot = own.reduce((last, one) => (VOID.has(one.status) ? last : Math.max(last, one.slot!)), -1) + 1; slot < until; slot += 1) {
      const stopped = own.filter((one) => one.slot === slot).length;
      // One that runs may have made it this second, and the list not say so yet: only what is seen to be stopped counts.
      if (calendar(slot + 1) > now() && (stopped > 0 || (held.status !== 'active' && !counted))) out.push({ slot, day: calendar(slot), stopped });
    }
    return out;
  }

  /** Asks for one payment on the mandate, on its day or the first one that can still be made. Once: its key says what for. */
  async function ask(held: Held, asked: { minor: number; day: number; note?: string; key: string }): Promise<ProviderError | null> {
    const found = await request('GET', PATHS.mandate(held.mandate!), 'mandates');
    if (isError(found)) return found;
    const name = text(held.body['name']);
    const made = await client.create(
      PATHS.payments,
      'payments',
      {
        amount: asked.minor,
        currency: text(held.body['currency'])?.toUpperCase(),
        charge_date: dayText(Math.max(asked.day, dayMs(found['next_possible_charge_date']) ?? 0)),
        ...(name === null ? {} : { description: name }),
        metadata: { [META.owner]: metaOf(held.body, META.owner) ?? '', [META.price]: held.ref, ...(asked.note === undefined ? {} : { [META.notes]: asked.note }) },
        links: { mandate: held.mandate! },
      },
      asked.key,
    );
    return isRefusal(made) ? made.error : null;
  }

  /**
   * What a subscription that goes on will not take by itself is asked for, or
   * the member would have that time, and the joining fee, for nothing.
   */
  async function askAgain(held: Held): Promise<ProviderError | null> {
    if (held.mandate === null) return null;
    const amount = readMinor(held.body['amount']);
    const fees = held.charges.filter((one) => one.fee);
    const lost = fees.at(-1);
    if (lost !== undefined && lost.day > now() && fees.every((one) => VOID.has(one.status))) {
      const failed = await ask(held, { minor: lost.minor, day: lost.day, key: `again:${held.ref}:fee:${String(fees.length)}` });
      if (failed !== null) return failed;
    }
    for (const { day, stopped } of amount === null ? [] : passedOver(held)) {
      const failed = await ask(held, { minor: amount!, day, note: `${IN_PLACE}${dayText(day)}`, key: `again:${held.ref}:${dayText(day)}:${String(stopped)}` });
      if (failed !== null) return failed;
    }
    return null;
  }

  /** A joining fee nobody asked for yet: the call that should have was lost, or refused. */
  const feeMissing = (held: Held): boolean =>
    (held.notes.j ?? 0) > 0 && held.notes.r !== undefined && held.notes.e === undefined && held.mandate !== null && held.status !== 'cancelled' && held.status !== 'customer_approval_denied' && !held.charges.some((one) => one.fee);
  /**
   * Asked for with the first charge, or as soon after it as it can be.
   * GoCardless away is asked again by the next look. A fee it refuses is
   * written down and told as one that failed (`periods`): it is collected
   * another way, so it is never asked for again.
   */
  async function askFee(held: Held): Promise<Held | ProviderError> {
    if (held.notes.x === true) return held;
    const failed = await ask(held, { minor: held.notes.j!, day: dayMs(held.body['start_date']) ?? 0, key: `fee:${held.notes.r!}` });
    if (failed === null) return hold(held.ref);
    if (failed.retryable) return failed;
    return held.status === 'active' || held.status === 'finished' ? ((await writeNotes(held, { ...held.notes, x: true })) ?? hold(held.ref)) : held;
  }

  /** Starts a stopped subscription again, with what it will not take by itself asked for first: while it is stopped, nothing else is made. */
  async function goOn(held: Held): Promise<ProviderError | null> {
    return (await askAgain(held)) ?? (held.status === 'paused' ? wake(held.ref) : null);
  }

  /** Takes an end or a pause back. The note goes last: interrupted before that it still stands, and the next look keeps it. */
  async function takeBack(held: Held): Promise<Held | ProviderError> {
    const { e: _end, p: _pause, ...kept } = held.notes;
    const started: Held = held.status === 'paused' ? { ...held, status: 'active' } : held;
    const failed = (await goOn(held)) ?? (held.notes.e === undefined && held.notes.p === undefined ? null : await writeNotes(started, kept));
    if (failed !== null) return failed;
    return settled(await hold(held.ref));
  }

  /**
   * After a stop or a start: where the notes no longer ask for a stop, but a
   * call that read them a moment before stopped it all the same, it goes on.
   */
  async function settled(after: Held | ProviderError): Promise<Held | ProviderError> {
    if (isError(after) || after.notes.e !== undefined || after.notes.p !== undefined || !['active', 'paused'].includes(after.status)) return after;
    if (after.status === 'active' && passedOver(after).length === 0) return after;
    const failed = await goOn(after);
    return failed ?? hold(after.ref);
  }

  /** Puts a subscription and its waiting debits where its notes say. */
  async function keep(held: Held): Promise<Held | ProviderError> {
    const { ref, notes } = held;
    if (held.status === 'cancelled' || held.status === 'customer_approval_denied') {
      // Over: nothing more is taken, whoever ended it and wherever that stopped half way.
      if (!held.charges.some((one) => WAITING.has(one.status))) return held;
      return (await stopCharges(held, 0)) ?? hold(ref);
    }
    const end = endingAt(held);
    if (end === null && notes.p === undefined) {
      // One whose time is over is left alone: a fee is not asked of a member who has gone.
      const over = held.status === 'finished' && periodsIn(held).every((one) => one.end <= now());
      return feeMissing(held) && !over ? askFee(held) : held;
    }
    if (end !== null && now() >= end) {
      if (held.status !== 'finished') {
        const failed = await act(PATHS.subscriptionAction(ref, 'cancel'), 'subscriptions', ['cancellation_failed']);
        if (failed !== null) return failed;
      } else if (!held.charges.some((one) => WAITING.has(one.status))) return held;
      return (await stopCharges(held, 0)) ?? hold(ref);
    }
    const paid = notes.e?.paid === true;
    const from = end === null || notes.p !== undefined ? 0 : (paid ? end : notes.e!.at) - ROLL_MS;
    // Ended before anything was taken: the joining fee goes too. Else it was owed with the first debit, and stands.
    const charges = held.charges.filter((one) => !one.fee || (end !== null && firstDay(held) !== null));
    const waiting = charges.some((one) => WAITING.has(one.status) && one.day >= from);
    const next = nextDay(held);
    const run = held.status === 'active' && (paid || notes.p !== undefined || (next !== null && next >= from));
    if (!run && !waiting) return held;
    const failed = (run ? await pauseIt(ref, [LAST_MADE, 'subscription_cannot_be_paused']) : null) ?? (await stopCharges({ ...held, charges }, from));
    return failed ?? settled(await hold(ref));
  }

  // ─── how it stands ───────────────────────────────────────────────────────

  /** When a cancelled subscription ended, as its own events say. */
  async function endedAt(held: Held): Promise<number | ProviderError> {
    const events = await client.all(PATHS.events, 'events', { subscription: held.ref }, 2);
    if (isError(events)) return events;
    const at = events.filter((one) => one['resource_type'] === 'subscriptions' && one['action'] === 'cancelled').map((one) => momentOf(one['created_at'])).find((one) => one !== null);
    return at ?? held.notes.e?.at ?? held.charges.at(-1)?.day ?? momentOf(held.body['created_at']) ?? now();
  }

  async function stateOf(held: Held): Promise<SubscriptionState | ProviderError> {
    const { body, notes, terms } = held;
    const said = readMinor(body['amount']);
    const currency = text(body['currency'])?.toUpperCase() ?? null;
    if (said === null || currency === null) return providerError('UNAVAILABLE', 'GoCardless sent a subscription Adminium cannot read.');
    // One that was cancelled shows the amount it was made with, not the one it was changed to: its price says that.
    const amount = held.status === 'cancelled' && terms !== null ? terms.minor * notes.q : said;
    const due = periodsIn(held).filter((one) => one.day <= now());
    const latest = due.at(-1) ?? null;
    let failures = 0;
    // A bank may refuse a debit before its day: that one counts as well.
    for (const charge of periodsIn(held).filter((one) => one.day <= now() || FAILED.has(one.status)).reverse()) {
      if (!FAILED.has(charge.status)) break;
      failures += 1;
    }
    const lastEnd = periodsIn(held).reduce<number | null>((end, one) => Math.max(end ?? 0, one.end), null);
    const asked = endingAt(held);
    const first = firstDay(held);
    let status: SubscriptionStatus;
    let ended: number | null = null;
    let cancelAt: number | null = null;
    let atPeriodEnd = false;
    // Its last payment made (a set number of them): it runs to the end of what that one pays for, and is then over.
    // (With every one of them stopped, to the end that was asked for: until then it can be taken back.)
    const upTo = lastEnd ?? asked;
    const over = held.status === 'finished' && (upTo === null || now() >= upTo || (asked !== null && now() >= asked));
    if (held.status === 'cancelled' || held.status === 'customer_approval_denied') {
      status = 'ended';
      const at = await endedAt(held);
      if (typeof at !== 'number') return at;
      ended = at;
    } else if (over) {
      status = 'ended';
      ended = Math.min(asked ?? Infinity, upTo ?? now());
    } else if (held.status === 'pending_customer_approval') {
      status = 'pending';
    } else if ((held.status === 'paused' || notes.p === true) && notes.e === undefined) {
      status = 'paused';
    } else {
      // A first day asked for and not reached is a charge held back; the days a new mandate needs are not.
      status = notes.f !== null && first !== null && first > now() ? 'delayed' : failures > 0 ? 'past_due' : 'active';
      if (held.status === 'finished') cancelAt = upTo;
      else if (notes.e !== undefined) {
        if (notes.e.paid) atPeriodEnd = true;
        else cancelAt = asked;
      }
    }
    const running = status !== 'ended' && status !== 'pending' && status !== 'delayed' && latest !== null;
    const start = running ? latest.day : null;
    let end = running ? latest.end : null;
    if (start !== null && end !== null && held.status === 'active') {
      // The next debit is where the time being served runs to: a made one, else the next one announced.
      const made = periodsIn(held).find((one) => one.day > now())?.day ?? nextDay(held);
      if (made !== null && made > start) end = made;
    }
    const whole = amount % notes.q === 0;
    return {
      ok: true,
      subscriptionRef: held.ref,
      status,
      membershipId: metaOf(body, META.owner),
      customerRef: null,
      priceRef: terms === null ? 'unknown' : metaOf(body, META.price)!,
      quantity: notes.q,
      unitAmount: whole ? decimalOf(amount / notes.q) : null,
      currency,
      currentPeriodStart: start,
      currentPeriodEnd: end,
      firstChargeAt: status === 'delayed' ? first : null,
      cancelAtPeriodEnd: atPeriodEnd,
      cancelAt,
      pausedBy: status === 'paused' ? 'request' : null,
      failedAttempts: Math.min(failures, 1000),
      discounted: false,
      // Made or changed by somebody else: another rhythm than its price says, or none of Adminium's marks.
      foreign:
        !whole || terms === null || metaOf(body, META.owner) === null || terms.currency !== currency || UNITS[terms.every] !== text(body['interval_unit']) || terms.count !== (readMinor(body['interval']) ?? 1) || notesOf(metaOf(body, META.notes)) === null,
      delayedMethod: true,
      pendingChange: null,
      endedAt: ended,
      livemode: live,
    };
  }

  /** The subscription as it stands, any end asked for kept. */
  async function current(ref: string): Promise<{ held: Held; state: SubscriptionState } | ProviderError> {
    const read = await hold(ref);
    if (isError(read)) return read;
    const held = await keep(read);
    if (isError(held)) return held;
    const state = await stateOf(held);
    return isError(state) ? state : { held, state };
  }

  /** …refused for a call that would change one that has ended. */
  async function changeable(ref: string): Promise<{ held: Held; state: SubscriptionState } | ProviderError> {
    const found = await current(ref);
    if (isError(found)) return found;
    if (found.state.status === 'ended') return providerError('SUBSCRIPTION_ENDED', 'The subscription has ended at GoCardless.');
    return found;
  }

  async function reread(ref: string): Promise<SubscriptionState | ProviderError> {
    const found = await current(ref);
    return isError(found) ? found : found.state;
  }

  // ─── the sign-up ─────────────────────────────────────────────────────────

  function signupOf(body: Json, subscriptionRef: string | null): SignupState | ProviderError {
    const ref = text(body['id']);
    if (ref === null) return providerError('UNAVAILABLE', 'GoCardless sent a sign-up with no id.');
    return {
      ok: true,
      signupRef: ref,
      status: subscriptionRef !== null ? 'completed' : text(body['status']) === 'cancelled' ? 'expired' : 'open',
      membershipId: metaOf(body, META.owner),
      subscriptionRef,
      customerRef: null,
      livemode: live,
    };
  }

  /**
   * The subscription of a mandate a member has just set up, made the first
   * time it is asked for, and its joining fee with it. Asked again it finds
   * both, by the sign-up they carry: a key is only remembered for a month.
   */
  async function subscribe(signup: Json, mandate: string): Promise<string | ProviderError> {
    const ref = text(signup['id'])!;
    const price = metaOf(signup, META.price);
    const terms = termsOf(price);
    const notes = notesOf(metaOf(signup, META.notes));
    const owner = metaOf(signup, META.owner);
    if (terms === null || notes === null || owner === null) return providerError('UNAVAILABLE', 'This sign-up was not made by Adminium.');
    const payer = await ownerOf(mandate);
    if (isError(payer)) return payer;
    const known = await client.all(PATHS.subscriptions, 'subscriptions', payer, 1);
    if (isError(known)) return known;
    let body = known.find((one) => notesOf(metaOf(one, META.notes))?.r === ref) ?? null;
    if (body === null) {
      // Never before the mandate can be charged; on the day asked for when that is later; as soon as it can when none was.
      let start: string | null = null;
      if (notes.f !== null) {
        const found = await request('GET', PATHS.mandate(mandate), 'mandates');
        if (isError(found)) return found;
        const soonest = dayMs(found['next_possible_charge_date']);
        const wanted = dayMs(chargeDay(notes.f, true))!;
        start = new Date(Math.max(wanted, soonest ?? 0)).toISOString().slice(0, 10);
      }
      const made = await client.create(
        PATHS.subscriptions,
        'subscriptions',
        {
          amount: terms.minor * notes.q,
          currency: terms.currency,
          interval_unit: UNITS[terms.every],
          interval: terms.count,
          ...(terms.name === '' ? {} : { name: terms.name }),
          ...(start === null ? {} : { start_date: start }),
          ...(terms.cycles === null ? {} : { count: terms.cycles }),
          metadata: { [META.owner]: owner, [META.price]: price, [META.notes]: notesText({ q: notes.q, f: notes.f, j: notes.j, r: ref }) },
          links: { mandate },
        },
        `subscribe:${ref}`,
      );
      if (isRefusal(made)) return made.error;
      body = made.made;
    }
    const subscriptionRef = text(body['id']);
    if (subscriptionRef === null) return providerError('UNAVAILABLE', 'GoCardless made the subscription but sent no id.');
    if (notes.j !== null && notes.j > 0) {
      // The subscription stands whatever becomes of this: every look at it asks for a fee that is missing.
      const held = await holdOf(body);
      if (!isError(held) && feeMissing(held)) await askFee(held);
    }
    return subscriptionRef;
  }

  async function signupAt(ref: string): Promise<SignupState | ProviderError> {
    const read = await request('GET', PATHS.request(ref), 'billing_requests');
    if (isError(read)) return read;
    let body = read;
    const old = () => now() > (momentOf(body['created_at']) ?? now()) + SIGNUP_LIFETIME_MS;
    if (old() && text(body['status']) !== 'fulfilled' && text(body['status']) !== 'cancelled') {
      // Its page has run out, but the request behind it would not by itself: ended, so nobody can finish it later.
      const closed = await client.call('POST', PATHS.requestCancel(ref), 'billing_requests', {});
      if (isRefusal(closed) && closed.error.retryable) return closed.error;
      const again = await request('GET', PATHS.request(ref), 'billing_requests');
      if (isError(again)) return again;
      body = again;
    }
    const mandate = linkOf(body, 'mandate_request_mandate') ?? linkOf(asObject(body['mandate_request']), 'mandate');
    if (text(body['status']) !== 'fulfilled' || mandate === null) return signupOf(body, null);
    const made = await subscribe(body, mandate);
    return isError(made) ? made : signupOf(body, made);
  }

  // ─── the half ────────────────────────────────────────────────────────────

  const placesOk = (quantity: number): boolean => Number.isInteger(quantity) && quantity >= 1 && quantity <= 10_000;
  const PLACES = providerError('INVALID_REQUEST', 'A membership is for 1 to 10,000 places.');

  const provider: SubscriptionProvider = {
    key: GOCARDLESS_ADD_ON_KEY,
    mode: context.mode,
    /** A change of what a member pays is debited from the next period only. */
    changesAtOnce: false,
    // A debit is made at the price of that moment: two (SEPA) or five (Bacs) working days ahead, twelve days over Christmas.
    priceChangeLeadDays: 14,
    // `resumesAtOnce` is left out: a debit cannot be taken on the day a pause ends, so a member cannot book one.

    async checkCredentials(): Promise<CredentialCheck | ProviderError> {
      return client.check();
    },

    /** The payer types who they are on the GoCardless page, which makes the customer. */
    async ensureCustomer(_input: CustomerInput): Promise<CustomerEnsured | ProviderError> {
      return { ok: true, customerRef: null, livemode: live };
    },

    async ensurePrice(input: PriceInput): Promise<PriceEnsured | ProviderError> {
      const money = toCollect(input.amount, input.currency);
      if (isError(money)) return money;
      const minor = Number(money.minor);
      if (!Number.isSafeInteger(minor)) return providerError('INVALID_REQUEST', 'This is more than a bank debit can take.');
      if (input.interval === 'day') return providerError('INVALID_REQUEST', 'A bank debit is taken every week, month or year, not every day.');
      const largest = MAX_INTERVAL[input.interval];
      if (!Number.isInteger(input.intervalCount) || input.intervalCount < 1 || input.intervalCount > largest) return providerError('INVALID_REQUEST', `GoCardless charges every 1 to ${String(largest)} ${input.interval}${largest === 1 ? '' : 's'}.`);
      if (input.maxCycles !== null && (!Number.isInteger(input.maxCycles) || input.maxCycles < 1 || input.maxCycles > 999)) return providerError('INVALID_REQUEST', 'A subscription ends after 1 to 999 payments.');
      const priceRef = priceRefOf({ minor, currency: money.currency, every: input.interval, count: input.intervalCount, cycles: input.maxCycles, mark: markOf(input.productKey, input.planKey), name: input.name.trim() });
      return { ok: true, productRef: `gcp1.${markOf(input.productKey)}`, priceRef, cyclesEnforced: true, livemode: live };
    },

    async startSignup(input: SignupInput): Promise<SignupStarted | ProviderError> {
      if (input.firstChargeAt !== null && input.firstChargeAt < now() + FIRST_CHARGE_MIN_LEAD_MS) return providerError('TOO_SOON', 'A first charge is set at least two days ahead.');
      if (!placesOk(input.quantity)) return PLACES;
      const nowhere = noWayBack(input.successUrl, input.cancelUrl);
      if (nowhere !== null) return nowhere;
      const terms = termsOf(input.priceRef);
      if (terms === null) return providerError('NOT_FOUND', 'This price was not made by Adminium.');
      const fee = input.joiningFee === null ? null : Number(input.joiningFee) === 0 ? toMinor(input.joiningFee, terms.currency) : toCollect(input.joiningFee, terms.currency);
      if (isError(fee)) return fee;
      const account = await client.ready();
      if (isError(account)) return account;
      // A start is a day, and an end of free days a moment: an engine that does not say which means the second.
      const first = input.firstChargeAt === null ? null : dayMs(chargeDay(input.firstChargeAt, input.firstChargeFor === 'start'));
      const notes: Notes = { q: input.quantity, f: first, j: fee === null || Number(fee.minor) === 0 ? null : Number(fee.minor) };
      const words = [terms.name, `${decimalOf(terms.minor * input.quantity)} ${terms.currency}`, ...(notes.j === null ? [] : [`+ ${decimalOf(notes.j)} ${terms.currency}`]), ...(first === null ? [] : [new Date(first).toISOString().slice(0, 10)])].filter((one) => one !== '').join(' · ');
      const asked: Json = {
        mandate_request: { currency: terms.currency, scheme: SCHEMES[terms.currency]!.scheme, description: words },
        metadata: { [META.owner]: input.membershipId.slice(0, 500), [META.price]: input.priceRef, [META.notes]: notesText(notes) },
        ...(account.creditor === null ? {} : { links: { creditor: account.creditor } }),
      };
      const same = (body: Json): boolean => ['pending', 'ready_to_fulfil', 'fulfilling'].includes(text(body['status']) ?? '') && metaOf(body, META.owner) === input.membershipId && metaOf(body, META.price) === input.priceRef && metaOf(body, META.notes) === notesText(notes) && (momentOf(body['created_at']) ?? 0) + SIGNUP_LIFETIME_MS > now();
      // The key made a page before: that one while it is open and for the same terms, else a new one under a key of its own.
      let key = input.idempotencyKey;
      let body: Json | null = null;
      for (let tries = 0; body === null && tries < 5; tries += 1) {
        const made = await client.create(PATHS.requests, 'billing_requests', asked, key);
        if (isRefusal(made)) return made.error;
        if (!made.again || same(made.made)) body = made.made;
        else if (text(made.made['status']) === 'fulfilled') return providerError('ALREADY_COMPLETED', 'The member has set up this debit already.');
        else {
          // Replaced: the older page is ended, so two can never both be finished.
          const closed = text(made.made['status']) === 'cancelled' ? null : await client.call('POST', PATHS.requestCancel(text(made.made['id']) ?? ''), 'billing_requests', {});
          if (closed !== null && isRefusal(closed) && closed.error.retryable) return closed.error;
          key = `${input.idempotencyKey}:${text(made.made['id']) ?? String(tries)}`;
        }
      }
      const signupRef = text(body?.['id']);
      if (body === null || signupRef === null) return providerError('UNAVAILABLE', 'GoCardless made the sign-up but sent no id.');
      const language = pageLanguage(input.locale);
      const flow = await request('POST', PATHS.flows, 'billing_request_flows', {
        redirect_uri: input.successUrl,
        exit_uri: input.cancelUrl,
        prefilled_customer: { email: input.customerEmail },
        // Else the payer may choose another currency on the page, and the mandate would not fit the price.
        lock_currency: true,
        ...(language === null ? {} : { language }),
        links: { billing_request: signupRef },
      });
      if (isError(flow)) return flow;
      const url = client.payUrl(flow);
      if (typeof url !== 'string') return url;
      return { ok: true, signupRef, url, expiresAt: (momentOf(body['created_at']) ?? now()) + SIGNUP_LIFETIME_MS };
    },

    async signupStatus(signupRef: string): Promise<SignupState | ProviderError> {
      return signupAt(signupRef);
    },

    async endSignup(signupRef: string): Promise<SignupState | ProviderError> {
      const done = () => providerError('ALREADY_COMPLETED', 'The member finished signing up before the sign-up could be ended.');
      const state = await signupAt(signupRef);
      if (isError(state) || state.status === 'expired') return state;
      if (state.status === 'completed') return done();
      const closed = await client.call('POST', PATHS.requestCancel(signupRef), 'billing_requests', {});
      const again = await signupAt(signupRef);
      if (isError(again)) return again;
      if (again.status === 'completed') return done();
      return again.status === 'open' && isRefusal(closed) ? closed.error : again;
    },

    async status(subscriptionRef: string): Promise<SubscriptionState | ProviderError> {
      return reread(subscriptionRef);
    },

    async periods(subscriptionRef: string, query: PeriodsQuery): Promise<SubscriptionPeriods | ProviderError> {
      const from = query.cursor === null ? 0 : /^\d{1,6}$/.test(query.cursor) ? Number(query.cursor) : null;
      if (from === null) return providerError('INVALID_REQUEST', 'The cursor is not one this list gave.');
      const read = await hold(subscriptionRef);
      const held = isError(read) ? read : await keep(read);
      if (isError(held)) return held;
      const day = dayMs(held.body['start_date']) ?? momentOf(held.body['created_at']) ?? now();
      const fee = decimalOf(held.notes.j ?? 0);
      const unasked: SubscriptionPeriod[] = !feeMissing(held) || (query.since !== null && day < query.since)
        ? []
        : [{ periodRef: `fee:${held.notes.r!}`, kind: 'fee', state: 'failed', amount: fee, currency: text(held.body['currency'])?.toUpperCase() ?? '', joiningFee: fee, start: day, end: day, chargeRef: null, paidWith: null, paidAt: null, failureMessage: 'The joining fee could not be asked for at GoCardless, so it was not debited.' }];
      const charged = held.charges
        .filter((one) => query.since === null || one.day >= query.since)
        .map((one): SubscriptionPeriod => {
          const state = stateOfCharge(one);
          const label = SCHEMES[one.currency]?.label ?? 'Direct Debit';
          return {
            periodRef: one.id,
            kind: one.fee ? 'fee' : 'period',
            state,
            amount: decimalOf(one.minor),
            currency: one.currency,
            joiningFee: one.fee ? decimalOf(one.minor) : null,
            start: one.day,
            end: one.fee ? one.day : one.end,
            chargeRef: state === 'paid' || state === 'processing' ? one.id : null,
            paidWith: state === 'paid' || state === 'processing' ? { method: METHOD, label, delayed: true } : null,
            // The day it left the member's account: GoCardless keeps no moment for it.
            paidAt: state === 'paid' ? Math.min(one.day, now()) : null,
            failureMessage: state === 'failed' ? (one.status === 'charged_back' ? 'The member’s bank took this debit back.' : 'The member’s bank did not pay this debit.') : null,
          };
        });
      const rows = [...unasked, ...charged];
      const page = rows.slice(from, from + PERIODS_PAGE);
      const more = from + PERIODS_PAGE < rows.length;
      return { ok: true, periods: page, cursor: more ? String(from + PERIODS_PAGE) : null, more, livemode: live };
    },

    async cancel(subscriptionRef: string, input: CancelInput): Promise<SubscriptionState | ProviderError> {
      const found = await changeable(subscriptionRef);
      if (isError(found)) return found;
      const { held } = found;
      // One that waits for a second signature has nothing paid to run to, and takes no note.
      if (input.at === 'now' || (input.at === 'period_end' && held.status === 'pending_customer_approval')) {
        // One GoCardless calls finished may not be cancelled there: its end is written down as well.
        if (held.status === 'finished') {
          const written = await writeNotes(held, { ...held.notes, e: { at: now(), paid: false } });
          if (written !== null) return written;
        }
        const failed = await act(PATHS.subscriptionAction(subscriptionRef, 'cancel'), 'subscriptions', ['cancellation_failed']);
        if (failed !== null) return failed;
        // Every debit that has not gone to the bank, the joining fee among them.
        const stopped = await stopCharges(held, 0);
        if (stopped !== null) return stopped;
        return reread(subscriptionRef);
      }
      if (typeof input.at === 'number' && !(Number.isSafeInteger(input.at) && input.at > now())) return providerError('INVALID_REQUEST', 'An end is set for a day still to come.');
      const at = typeof input.at === 'number' ? input.at : (paidEnd(held) ?? firstDay(held) ?? now());
      // Written first: a stop that is interrupted is finished by the next read.
      const notes: Notes = { ...held.notes, e: { at, paid: input.at === 'period_end' } };
      if (held.status === 'finished') return (await writeNotes(held, notes)) ?? reread(subscriptionRef);
      const written = await whileStopped(held, notes);
      return isRefusal(written) ? written.error : reread(subscriptionRef);
    },

    async undoCancel(subscriptionRef: string): Promise<SubscriptionState | ProviderError> {
      const found = await changeable(subscriptionRef);
      if (isError(found)) return found;
      const { held } = found;
      if (held.notes.e === undefined) return found.state;
      const back = await takeBack(held);
      return isError(back) ? back : stateOf(back);
    },

    async pause(subscriptionRef: string): Promise<SubscriptionState | ProviderError> {
      const found = await changeable(subscriptionRef);
      if (isError(found)) return found;
      const { held, state } = found;
      if (state.status === 'paused') return state;
      if (held.notes.e !== undefined) return providerError('INVALID_REQUEST', 'This membership is ending, so there is nothing to pause.');
      if (held.status === 'finished') return providerError('INVALID_REQUEST', 'The last payment has been made, so there is nothing to pause.');
      // Written first, and kept by the look that follows: it stops the next period's debit too, where that can still be stopped.
      return (await writeNotes(held, { ...held.notes, p: true })) ?? reread(subscriptionRef);
    },

    async resume(subscriptionRef: string, input: ResumeInput): Promise<SubscriptionState | ProviderError> {
      if ((input.at ?? 'now') === 'now') return providerError('NOT_SUPPORTED', 'A bank debit cannot be taken at once: the member signs up again.');
      const found = await changeable(subscriptionRef);
      if (isError(found)) return found;
      if (found.state.status !== 'paused' && found.held.notes.p === undefined) return found.state;
      // Until the paid time is over, or the first day comes of one that has paid nothing yet.
      const end = paidEnd(found.held) ?? firstDay(found.held);
      if (end === null || end <= now()) return providerError('INVALID_REQUEST', 'The paid period has ended; the member signs up again.');
      let { held } = found;
      if (held.status === 'paused' && held.notes.p === undefined) {
        // Paused in GoCardless itself: written down first, so that a start which stops half way is no start.
        const written = await whileStopped(held, held.notes);
        const again = isRefusal(written) ? written.error : await current(subscriptionRef);
        if (isError(again)) return again;
        held = again.held;
      }
      const back = await takeBack(held);
      return isError(back) ? back : stateOf(back);
    },

    async changePrice(subscriptionRef: string, input: ChangeInput): Promise<ChangeMade | ProviderError> {
      if (input.when === 'now') return providerError('NOT_SUPPORTED', 'A bank debit changes from the next period only.');
      if (!placesOk(input.quantity)) return PLACES;
      const target = termsOf(input.priceRef);
      if (target === null) return providerError('NOT_FOUND', 'This price was not made by Adminium.');
      const found = await changeable(subscriptionRef);
      if (isError(found)) return found;
      const { held } = found;
      const was = held.terms;
      if (was === null || was.currency !== target.currency || was.every !== target.every || was.count !== target.count || was.cycles !== target.cycles) {
        return providerError('INVALID_REQUEST', 'GoCardless keeps how often a subscription is charged: a change is to a price with the same period. For another one the member signs up again.');
      }
      if (held.status === 'finished') return providerError('INVALID_REQUEST', 'The last payment has been made, so there is nothing left to change.');
      // Changed already, by a call whose answer was lost: GoCardless takes ten changes and no more.
      if (metaOf(held.body, META.price) === input.priceRef && held.notes.q === input.quantity && readMinor(held.body['amount']) === target.minor * input.quantity) return { ok: true, subscription: found.state, approveUrl: null, differenceRef: null };
      const changed = await whileStopped(
        held,
        { ...held.notes, q: input.quantity },
        { amount: target.minor * input.quantity, ...(target.name === '' ? {} : { name: target.name }) },
        input.priceRef,
      );
      if (isRefusal(changed)) {
        if (changed.reasons.includes(LAST_MADE)) return providerError('INVALID_REQUEST', 'The last payment has been made, so there is nothing left to change.');
        return changed.reasons.includes('number_of_subscription_amendments_exceeded') ? providerError('INVALID_REQUEST', 'GoCardless changes what a subscription takes ten times at most. The member signs up again.') : changed.error;
      }
      const subscription = await reread(subscriptionRef);
      return isError(subscription) ? subscription : { ok: true, subscription, approveUrl: null, differenceRef: null };
    },

    async previewChange(_subscriptionRef: string, _input: { priceRef: string; quantity: number }): Promise<ChangePreview | ProviderError> {
      return providerError('NOT_SUPPORTED', 'Nothing is debited at once for a change.');
    },

    async refund(input: RefundInput): Promise<RefundState | ProviderError> {
      return client.refund(input);
    },

    async refundStatus(refundRef: string): Promise<RefundState | ProviderError> {
      return client.refundStatus(refundRef);
    },

    /** GoCardless has no page of its own for a member: a new bank account is a new sign-up. */
    async ensurePortal(_input: PortalInput): Promise<PortalEnsured | ProviderError> {
      return { ok: true, configurationRef: null, defaultWarnings: [] };
    },

    async manageLink(_customerRef: string, _input: ManageLinkInput): Promise<ManageLink | ProviderError> {
      return { ok: true, url: null };
    },

    async readEvent(delivery: WebhookDelivery): Promise<SubscriptionEvent | ProviderError> {
      const events = await client.verified(delivery);
      if (isError(events)) return events;
      return membershipNews(client, worstFirst(events)[0]!, null);
    },

    async listMissedEvents(cursor: string | null): Promise<SubscriptionMissedEvents | ProviderError> {
      return client.missed<SubscriptionEvent>(cursor, [{ type: 'billing_requests' }, { type: 'subscriptions', include: 'subscription' }, { type: 'payments', include: 'payment' }], async (event, linked) => {
        // Steps on the page (a visit, a bank chosen) are no news of a membership.
        if (event['resource_type'] === 'billing_requests' && event['action'] !== 'fulfilled' && event['action'] !== 'cancelled') return null;
        return membershipNews(client, event, linked);
      });
    },
  };
  return provider;
}

/** The server half's export: the factory the engine calls per operation. */
export const createSubscriptionProvider: CreateSubscriptionProvider = (context) => createGocardlessSubscriptions(context);
