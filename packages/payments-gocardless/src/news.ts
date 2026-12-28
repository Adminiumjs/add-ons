/**
 * WHAT AN EVENT IS ABOUT, told in each contract's words.
 *
 * An event is an identity, never a standing: the engine reads the payment or
 * the subscription again after it. Two things need more than the event holds:
 *
 * - GoCardless names a payment by its id alone. The page or the subscription
 *   it belongs to is read from the payment.
 * - A debit can fail days AFTER it was confirmed, and GoCardless gives that
 *   the same event as a debit that never went through. They are told apart by
 *   the payment's own events: one that was confirmed first is money that came
 *   and went back. That, and a payer's bank taking a debit back, are told as a
 *   dispute that was LOST: the one way the contract has for money returned
 *   after it was paid. A debit that failed that late can be asked for again in
 *   GoCardless; when that is paid, the dispute was WON after all.
 */

import { providerError, type PaymentDispute, type PaymentEvent, type PaymentEventKind, type ProviderError, type SubscriptionEvent, type SubscriptionEventKind } from '@adminium/add-on-host/contracts';

import { isError, linkOf, metaOf, momentOf, text, type GocardlessClient, type Json } from './client.ts';
import { decimalOf, readMinor } from './money.ts';
import { notesOf } from './terms.ts';
import { META, PATHS } from './wire.ts';

/** The gravest first: money gone back, then a mandate or a subscription ended, then a debit that failed, and so on. */
const GRAVITY: readonly RegExp[] = [
  /^payments\.charged_back$/,
  /^payments\.(?:failed|late_failure_settled|chargeback_settled)$/,
  /^mandates\.(?:cancelled|failed|expired|blocked|consumed)$/,
  /^subscriptions\.(?:cancelled|finished|customer_approval_denied)$/,
  /^refunds\.(?:failed|funds_returned)$/,
  /^payments\.chargeback_cancelled$/,
  /^billing_requests\.(?:fulfilled|cancelled|failed)$/,
  /^payments\.(?:confirmed|cancelled|customer_approval_denied)$/,
  /^refunds\./,
  /^subscriptions\.(?:paused|resumed|amended)$/,
  /^payments\.(?:submitted|created|resubmission_requested|paid_out)$/,
  /^(?:payments|subscriptions)\./,
];

export const typeOf = (event: Json): string => `${text(event['resource_type']) ?? 'unknown'}.${text(event['action']) ?? 'unknown'}`;

function gravity(event: Json): number {
  const at = GRAVITY.findIndex((one) => one.test(typeOf(event)));
  return at === -1 ? GRAVITY.length : at;
}

/** A delivery's events, the gravest first; of two as grave, the one that came first in it. */
export function worstFirst(events: readonly Json[]): Json[] {
  return events
    .map((event, at) => ({ event, at }))
    .sort((a, b) => gravity(a.event) - gravity(b.event) || a.at - b.at)
    .map((one) => one.event);
}

interface Told {
  id: string;
  type: string;
  at: number;
}

function identity(event: Json): Told | ProviderError {
  const id = text(event['id']);
  const at = momentOf(event['created_at']);
  if (id === null || at === null || text(event['resource_type']) === null || text(event['action']) === null) return providerError('INVALID_REQUEST', 'The event is missing its id, kind or time.');
  return { id: id.slice(0, 255), type: typeOf(event).slice(0, 120), at };
}

/** The payment an event is about: handed in with a list, else read. Null when GoCardless has none by that id. */
async function paymentFor(client: GocardlessClient, event: Json, linked: Json | null): Promise<Json | null | ProviderError> {
  if (linked !== null) return linked;
  const ref = linkOf(event, 'payment');
  if (ref === null) return null;
  const read = await client.request('GET', PATHS.payment(ref), 'payments');
  return isError(read) && read.code === 'NOT_FOUND' ? null : read;
}

/** What happened to a payment up to an event, oldest first. */
async function storyOf(client: GocardlessClient, ref: string, until: number): Promise<{ action: string | null; at: number }[] | ProviderError> {
  const events = await client.all(PATHS.events, 'events', { payment: ref }, 2);
  if (isError(events)) return events;
  return events
    .map((one) => ({ action: text(one['action']), at: momentOf(one['created_at']) ?? Infinity }))
    .filter((one) => one.at <= until)
    .reverse();
}
const wasPaid = (one: { action: string | null }): boolean => one.action === 'confirmed' || one.action === 'paid_out';

/** Whether an event is news of money that was paid and went back, or came again; null when it is not. */
async function returned(client: GocardlessClient, told: Told, event: Json, payment: Json | null): Promise<PaymentDispute | null | ProviderError> {
  const status = told.type === 'payments.charged_back' ? 'lost' : told.type === 'payments.chargeback_cancelled' ? 'won' : told.type === 'payments.failed' ? 'late' : told.type === 'payments.confirmed' ? 'again' : null;
  if (status === null) return null;
  let openedAt = told.at;
  if (status !== 'lost') {
    const ref = linkOf(event, 'payment');
    if (ref === null) return null;
    if (status === 'again') {
      // Every debit is confirmed, and hardly any was asked for twice: one list says which.
      const twice = await client.retried(ref);
      if (twice !== true) return twice === false ? null : twice;
    }
    const story = await storyOf(client, ref, told.at);
    if (isError(story)) return story;
    if (status === 'late') {
      if (!story.some(wasPaid)) return null;
    } else {
      // It is about the dispute told when the money went back, and starts when that did.
      const back = story.filter((one, at) => (one.action === 'failed' || one.action === 'charged_back') && story.slice(0, at).some(wasPaid)).at(-1);
      if (back !== undefined) openedAt = back.at;
      else if (status === 'again') return null;
    }
  }
  const minor = readMinor(payment?.['amount']);
  const currency = text(payment?.['currency'])?.toUpperCase() ?? null;
  return { status: status === 'won' || status === 'again' ? 'won' : 'lost', amount: minor === null || currency === null ? null : decimalOf(minor), currency: minor === null ? null : currency, openedAt };
}

export async function paymentNews(client: GocardlessClient, event: Json, linked: Json | null): Promise<PaymentEvent | ProviderError> {
  const told = identity(event);
  if (isError(told)) return told;
  let kind: PaymentEventKind = 'other';
  let checkoutRef: string | null = null;
  let paymentRef: string | null = null;
  let refundRef: string | null = null;
  let dispute: PaymentDispute | null = null;
  const of = text(event['resource_type']);
  if (of === 'billing_requests') {
    kind = 'checkout';
    checkoutRef = linkOf(event, 'billing_request');
  } else if (of === 'payments') {
    paymentRef = linkOf(event, 'payment');
    const payment = await paymentFor(client, event, linked);
    if (isError(payment)) return payment;
    kind = 'checkout';
    // A payment of a page of ours carries the page (a subscription's names its subscription, and is the memberships').
    checkoutRef = linkOf(payment, 'subscription') === null && metaOf(payment, META.price)?.startsWith('BRQ') === true ? metaOf(payment, META.price) : null;
    const news = await returned(client, told, event, payment);
    if (isError(news)) return news;
    if (news !== null) {
      kind = 'dispute';
      dispute = news;
    }
  } else if (of === 'refunds') {
    kind = 'refund';
    refundRef = linkOf(event, 'refund');
    const refund = linked ?? (refundRef === null ? null : await client.request('GET', PATHS.refund(refundRef), 'refunds'));
    if (isError(refund)) {
      if (refund.code !== 'NOT_FOUND') return refund;
    } else paymentRef = linkOf(refund, 'payment');
  }
  return { ok: true, eventId: told.id, type: told.type, kind, checkoutRef, paymentRef, refundRef, livemode: client.live, occurredAt: told.at, ...(dispute === null ? {} : { dispute }) };
}

export async function membershipNews(client: GocardlessClient, event: Json, linked: Json | null): Promise<SubscriptionEvent | ProviderError> {
  const told = identity(event);
  if (isError(told)) return told;
  let kind: SubscriptionEventKind = 'other';
  let signupRef: string | null = null;
  let subscriptionRef: string | null = null;
  let membershipId: string | null = null;
  let chargeRef: string | null = null;
  let refundRef: string | null = null;
  let dispute: PaymentDispute | null = null;
  const of = text(event['resource_type']);
  /** What a subscription says of itself. */
  const about = async (ref: string | null, known: Json | null): Promise<ProviderError | null> => {
    subscriptionRef = ref;
    const body = known ?? (ref === null ? null : await client.request('GET', PATHS.subscription(ref), 'subscriptions'));
    if (isError(body)) return body.code === 'NOT_FOUND' ? null : body;
    membershipId = metaOf(body, META.owner);
    signupRef = notesOf(metaOf(body, META.notes))?.r ?? null;
    return null;
  };
  if (of === 'billing_requests') {
    kind = 'signup';
    signupRef = linkOf(event, 'billing_request');
    if (signupRef !== null && /^billing_requests\.(?:fulfilled|cancelled)$/.test(told.type)) {
      const body = await client.request('GET', PATHS.request(signupRef), 'billing_requests');
      if (isError(body)) {
        if (body.code !== 'NOT_FOUND') return body;
      } else if (metaOf(body, META.price)?.startsWith('gc1.') === true) membershipId = metaOf(body, META.owner);
    }
  } else if (of === 'subscriptions') {
    kind = told.type === 'subscriptions.payment_created' ? 'period' : 'subscription';
    const failed = await about(linkOf(event, 'subscription'), linked);
    if (failed !== null) return failed;
  } else if (of === 'payments') {
    kind = 'period';
    chargeRef = linkOf(event, 'payment');
    const payment = await paymentFor(client, event, linked);
    if (isError(payment)) return payment;
    // A joining fee is a payment of its own: it carries the subscription it came with.
    const own = linkOf(payment, 'subscription') ?? (metaOf(payment, META.price)?.startsWith('SB') === true ? metaOf(payment, META.price) : null);
    subscriptionRef = own;
    membershipId = own === null ? null : metaOf(payment, META.owner);
    const news = await returned(client, told, event, payment);
    if (isError(news)) return news;
    if (news !== null) {
      kind = 'dispute';
      dispute = news;
    }
  } else if (of === 'refunds') {
    kind = 'refund';
    refundRef = linkOf(event, 'refund');
  }
  return { ok: true, eventId: told.id, type: told.type, kind, signupRef, subscriptionRef, membershipId, periodRef: chargeRef, chargeRef, refundRef, declined: false, livemode: client.live, occurredAt: told.at, ...(dispute === null ? {} : { dispute }) };
}
