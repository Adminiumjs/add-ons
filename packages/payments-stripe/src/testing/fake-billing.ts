/**
 * THE FAKE STRIPE'S BILLING HALF: customers, products, prices, Checkout in
 * subscription mode, subscriptions, their invoices, pause and resume, pending
 * updates and the card page, in Stripe's own wire format (API
 * `2026-09-30.endive`), for the `subscription-provider@1` conformance suite.
 *
 * Where it copies a behaviour that is not obvious, it copies what a sandbox
 * showed on 2026-12-16:
 *   - the period lives on the subscription ITEM; an invoice's paid period is
 *     its subscription line's `period`;
 *   - `cancel_at_period_end: true` also sets `cancel_at` to the period's end;
 *   - an invoice's money is under `payments.data[].payment.payment_intent`;
 *   - the pause endpoint pauses now and moves the item's period end to now;
 *     a resume with `billing_cycle_anchor[type]=unchanged` gives the old end
 *     back and charges nothing; one with `now` starts and charges a new period;
 *   - an unknown parameter on a POST is refused (400 `parameter_unknown`) once
 *     the permission allows it, and nothing is made.
 *
 * Test only. It is under `testing/`, which nothing shipped imports.
 */

import type { PaymentHttpResponse, WebhookDelivery } from '@adminium/add-on-host/contracts';

import { signStripeWebhook } from '../signature.ts';
import type { Charge, FakeEvent, Intent } from './fake-stripe.ts';
import { refusal, respond } from './fake-stripe.ts';

type Json = Record<string, unknown>;

export interface BillingShared {
  id(prefix: string): string;
  seconds(): number;
  emit(type: string, object: Json): void;
  denied(permission: string): PaymentHttpResponse | null;
  readonly intents: Map<string, Intent>;
  readonly charges: Map<string, Charge>;
  eventBody(event: FakeEvent): Json;
  events(): readonly FakeEvent[];
}

interface Price {
  id: string;
  product: string;
  currency: string;
  unit_amount: number;
  interval: string;
  interval_count: number;
  lookup_key: string | null;
  nickname: string | null;
}

interface Line {
  amount: number;
  start: number;
  end: number;
  price: string | null;
  subscription: boolean;
  proration: boolean;
}

interface Invoice {
  id: string;
  subscription: string;
  status: 'draft' | 'open' | 'paid' | 'void' | 'uncollectible';
  billing_reason: string;
  currency: string;
  lines: Line[];
  attempt_count: number;
  intent: string | null;
  created: number;
  paid_at: number | null;
}

interface Subscription {
  id: string;
  status: string;
  customer: string;
  item: { id: string; price: string; quantity: number; start: number; end: number };
  metadata: Json;
  cancel_at_period_end: boolean;
  cancel_at: number | null;
  ended_at: number | null;
  trial_end: number | null;
  pending: { price: string; quantity: number; expires_at: number } | null;
  paused_from_end: number | null;
  latest_invoice: string | null;
  waiting: { id: string; amount: number; metadata: Json }[];
  card: 'succeeds' | 'fails';
}

interface BillingSession {
  id: string;
  status: 'open' | 'complete' | 'expired';
  customer: string | null;
  customer_email: string | null;
  client_reference_id: string | null;
  metadata: Json;
  subscription_metadata: Json;
  /** Our line at the button of the page. */
  says: string | null;
  trial_end: number | null;
  price: string;
  quantity: number;
  fees: { amount: number; currency: string }[];
  expires_at: number;
  subscription: string | null;
}

export interface FakeBilling {
  /** Answers a billing request, or null when the path is not billing's. */
  route(method: string, path: string, params: Json, query: URLSearchParams): PaymentHttpResponse | null;
  /** The member pays on the sign-up page. A decline leaves it open. */
  completeSignup(sessionId: string, outcome: 'succeeds' | 'fails'): void;
  /** Stripe bills the next period now. */
  renew(subscriptionId: string, outcome: 'succeeds' | 'fails'): void;
  /** A genuine signed delivery of the newest event about this subscription or sign-up. */
  latestDelivery(about: { subscriptionRef: string | null; signupRef: string | null }, webhookSecret: string): Promise<WebhookDelivery | null>;
  /** Our line at the button of a sign-up page, or null. */
  says(sessionId: string): string | null;
  /** The member's card declines every charge from now on. */
  declineCard(subscriptionId: string): void;
  /** Sets a subscription's fields as the Stripe dashboard could (a coupon, a second item, a status). */
  tamper(subscriptionId: string, change: (raw: Json) => void): void;
}

/** Adds one billing period to a time in seconds, as Stripe counts months: the same day, held at the month's last. */
export function addPeriod(at: number, interval: string, count: number): number {
  if (interval === 'day') return at + count * 86_400;
  if (interval === 'week') return at + count * 7 * 86_400;
  const date = new Date(at * 1000);
  const months = interval === 'year' ? 12 * count : count;
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last));
  return Math.floor(date.getTime() / 1000);
}

export function createFakeBilling(shared: BillingShared): FakeBilling {
  const { id, seconds, emit, denied } = shared;
  const customers = new Map<string, { id: string; email: string; metadata: Json; deleted: boolean }>();
  const products = new Map<string, { id: string; name: string; active: boolean; metadata: Json }>();
  const prices = new Map<string, Price>();
  const sessions = new Map<string, BillingSession>();
  const subscriptions = new Map<string, Subscription>();
  const invoices = new Map<string, Invoice>();
  const portals = new Map<string, Json>();
  const tampered = new Map<string, (raw: Json) => void>();

  const missing = (resource: string, ref: string) => refusal(404, 'invalid_request_error', `No such ${resource}: '${ref}'`, { code: 'resource_missing', param: 'id' });
  const list = (data: unknown[], hasMore = false) => respond(200, { object: 'list', data, has_more: hasMore, url: '/v1/x' });
  const unknownParameter = (param: string) => refusal(400, 'invalid_request_error', `Received unknown parameter: ${param}`, { code: 'parameter_unknown', param });

  // ─── Bodies ───────────────────────────────────────────────────────────────

  function priceBody(price: Price): Json {
    return {
      id: price.id,
      object: 'price',
      active: true,
      billing_scheme: 'per_unit',
      currency: price.currency,
      unit_amount: price.unit_amount,
      product: price.product,
      lookup_key: price.lookup_key,
      nickname: price.nickname,
      type: 'recurring',
      recurring: { interval: price.interval, interval_count: price.interval_count, usage_type: 'licensed' },
      livemode: false,
    };
  }

  function invoiceTotal(invoice: Invoice): number {
    return invoice.lines.reduce((sum, line) => sum + line.amount, 0);
  }

  function invoiceBody(invoice: Invoice): Json {
    const sub = subscriptions.get(invoice.subscription)!;
    const total = Math.max(0, invoiceTotal(invoice));
    return {
      id: invoice.id,
      object: 'invoice',
      status: invoice.status,
      billing_reason: invoice.billing_reason,
      currency: invoice.currency,
      total,
      amount_due: total,
      amount_paid: invoice.status === 'paid' ? total : 0,
      attempt_count: invoice.attempt_count,
      created: invoice.created,
      livemode: false,
      // The invoice's own period is the one BEFORE the period it pays (measured): never read for the paid period.
      period_start: invoice.created - 86_400,
      period_end: invoice.created,
      status_transitions: { paid_at: invoice.paid_at },
      parent: { type: 'subscription_details', subscription_details: { subscription: invoice.subscription, metadata: sub.metadata } },
      lines: {
        object: 'list',
        has_more: false,
        data: invoice.lines.map((line) => ({
          object: 'line_item',
          amount: line.amount,
          currency: invoice.currency,
          period: { start: line.start, end: line.end },
          parent: line.subscription
            ? { type: 'subscription_item_details', subscription_item_details: { proration: line.proration, subscription: invoice.subscription, subscription_item: sub.item.id } }
            : { type: 'invoice_item_details', invoice_item_details: { invoice_item: id('ii') } },
          pricing: line.price === null ? null : { type: 'price_details', price_details: { price: line.price } },
        })),
      },
      payments: {
        object: 'list',
        has_more: false,
        data:
          invoice.intent === null
            ? []
            : [{ object: 'invoice_payment', status: invoice.status === 'paid' ? 'paid' : 'open', payment: { type: 'payment_intent', payment_intent: invoice.intent } }],
      },
    };
  }

  function subscriptionBody(sub: Subscription, expand: readonly string[] = []): Json {
    const raw: Json = {
      id: sub.id,
      object: 'subscription',
      status: sub.status,
      customer: sub.customer,
      currency: prices.get(sub.item.price)!.currency,
      livemode: false,
      metadata: { ...sub.metadata },
      cancel_at_period_end: sub.cancel_at_period_end,
      cancel_at: sub.cancel_at,
      canceled_at: sub.ended_at,
      ended_at: sub.ended_at,
      created: sub.item.start,
      trial_end: sub.trial_end,
      discounts: [],
      billing_mode: { type: 'flexible' },
      status_details: sub.status === 'paused' ? { paused: { subscription: { type: 'pause_requested' }, type: 'subscription', transitioned_at: seconds() } } : null,
      pause_collection: null,
      pending_update:
        sub.pending === null
          ? null
          : { expires_at: sub.pending.expires_at, subscription_items: [{ id: sub.item.id, price: priceBody(prices.get(sub.pending.price)!), quantity: sub.pending.quantity }] },
      items: {
        object: 'list',
        has_more: false,
        data: [
          {
            id: sub.item.id,
            object: 'subscription_item',
            price: priceBody(prices.get(sub.item.price)!),
            quantity: sub.item.quantity,
            current_period_start: sub.item.start,
            current_period_end: sub.item.end,
          },
        ],
      },
      default_payment_method: expand.includes('default_payment_method') ? { id: 'pm_test_visa', object: 'payment_method', type: 'card' } : 'pm_test_visa',
      latest_invoice:
        sub.latest_invoice === null ? null : expand.includes('latest_invoice') ? invoiceBody(invoices.get(sub.latest_invoice)!) : sub.latest_invoice,
    };
    tampered.get(sub.id)?.(raw);
    return raw;
  }

  function sessionBody(session: BillingSession): Json {
    return {
      id: session.id,
      object: 'checkout.session',
      mode: 'subscription',
      status: session.status,
      customer: session.customer,
      customer_email: session.customer_email,
      client_reference_id: session.client_reference_id,
      metadata: session.metadata,
      expires_at: session.expires_at,
      subscription: session.subscription,
      livemode: false,
      url: session.status === 'open' ? `https://checkout.stripe.com/c/pay/${session.id}` : null,
    };
  }

  // ─── Money ────────────────────────────────────────────────────────────────

  /** Charges an invoice with the member's card: paid, or open with a failed attempt. */
  function charge(invoice: Invoice, outcome: 'succeeds' | 'fails'): void {
    const amount = Math.max(0, invoiceTotal(invoice));
    invoice.status = 'open';
    if (amount === 0) {
      invoice.status = 'paid';
      invoice.paid_at = seconds();
      return;
    }
    const chargeRef: Charge = { id: id('ch'), created: seconds(), payment_method_details: { type: 'card', card: { brand: 'visa', last4: outcome === 'succeeds' ? '4242' : '0341' } } };
    shared.charges.set(chargeRef.id, chargeRef);
    const intent: Intent = {
      id: id('pi'),
      status: outcome === 'succeeds' ? 'succeeded' : 'requires_payment_method',
      amount,
      amount_received: outcome === 'succeeds' ? amount : 0,
      currency: invoice.currency,
      last_payment_error: outcome === 'succeeds' ? null : { type: 'card_error', code: 'card_declined', message: 'Your card was declined.' },
      charge: chargeRef.id,
    };
    shared.intents.set(intent.id, intent);
    invoice.intent = intent.id;
    invoice.attempt_count += 1;
    if (outcome === 'succeeds') {
      invoice.status = 'paid';
      invoice.paid_at = seconds();
      emit('invoice.paid', invoiceBody(invoice));
    } else {
      emit('invoice.payment_failed', invoiceBody(invoice));
    }
  }

  function newInvoice(sub: Subscription, reason: string, lines: Line[]): Invoice {
    const invoice: Invoice = {
      id: id('in'),
      subscription: sub.id,
      status: 'draft',
      billing_reason: reason,
      currency: prices.get(sub.item.price)!.currency,
      lines,
      attempt_count: 0,
      intent: null,
      created: seconds(),
      paid_at: null,
    };
    invoices.set(invoice.id, invoice);
    sub.latest_invoice = invoice.id;
    return invoice;
  }

  function periodLine(sub: Subscription, start: number, end: number): Line {
    const price = prices.get(sub.item.price)!;
    return { amount: price.unit_amount * sub.item.quantity, start, end, price: price.id, subscription: true, proration: false };
  }

  /** What an at-once change to `price` × `quantity` costs now: the new remainder less the old one. */
  function proration(sub: Subscription, priceRef: string, quantity: number, at: number): { credit: number; debit: number } {
    const old = prices.get(sub.item.price)!;
    const next = prices.get(priceRef)!;
    const length = Math.max(1, sub.item.end - sub.item.start);
    const left = Math.max(0, sub.item.end - at) / length;
    return { credit: -Math.round(old.unit_amount * sub.item.quantity * left), debit: Math.round(next.unit_amount * quantity * left) };
  }

  function ended(sub: Subscription): PaymentHttpResponse | null {
    return sub.status === 'canceled' || sub.status === 'incomplete_expired'
      ? refusal(400, 'invalid_request_error', 'A canceled subscription can only update its cancellation_details and metadata.')
      : null;
  }

  // ─── Routes ───────────────────────────────────────────────────────────────

  function route(method: string, path: string, params: Json, query: URLSearchParams): PaymentHttpResponse | null {
    const parts = path.split('/').filter(Boolean);
    const expand = query.getAll('expand[]');

    // The write probes: one unknown parameter, refused for it once the permission allows it.
    if (method === 'POST' && query.get('probe') !== null) {
      const probes: Record<string, string> = {
        '/v1/customers': 'Customers: write',
        '/v1/products': 'Products: write',
        '/v1/prices': 'Prices: write',
        '/v1/subscriptions': 'Subscriptions: write',
        '/v1/invoices': 'Invoices: write',
        '/v1/billing_portal/configurations': 'Customer portal: write',
      };
      const permission = probes[path];
      if (permission !== undefined) return denied(permission) ?? unknownParameter('probe');
    }

    if (parts[1] === 'customers') {
      if (method === 'POST' && parts.length === 2) {
        const block = denied('Customers: write');
        if (block !== null) return block;
        const customer = { id: id('cus'), email: String(params['email'] ?? ''), metadata: (params['metadata'] as Json | undefined) ?? {}, deleted: false };
        customers.set(customer.id, customer);
        return respond(200, { ...customer, object: 'customer', livemode: false });
      }
      if (method === 'GET' && parts[2] !== undefined) {
        const customer = customers.get(parts[2]);
        if (customer === undefined) return missing('customer', parts[2]);
        return respond(200, customer.deleted ? { id: customer.id, object: 'customer', deleted: true } : { ...customer, object: 'customer', livemode: false });
      }
    }

    if (parts[1] === 'products') {
      if (method === 'POST' && parts.length === 2) {
        const block = denied('Products: write');
        if (block !== null) return block;
        const ref = String(params['id'] ?? id('prod'));
        if (products.has(ref)) return refusal(400, 'invalid_request_error', `Product already exists.`, { code: 'resource_already_exists', param: 'id' });
        const product = { id: ref, name: String(params['name'] ?? ''), active: true, metadata: (params['metadata'] as Json | undefined) ?? {} };
        products.set(ref, product);
        return respond(200, { ...product, object: 'product', livemode: false });
      }
      const product = parts[2] === undefined ? undefined : products.get(parts[2]);
      if (parts[2] !== undefined && product === undefined) return missing('product', parts[2]);
      if (method === 'GET' && product !== undefined) return respond(200, { ...product, object: 'product', livemode: false });
      if (method === 'POST' && product !== undefined) {
        if (params['name'] !== undefined) product.name = String(params['name']);
        if (params['active'] !== undefined) product.active = params['active'] === 'true';
        return respond(200, { ...product, object: 'product', livemode: false });
      }
    }

    if (parts[1] === 'prices') {
      if (method === 'GET' && parts.length === 2) {
        const keys = [...query.entries()].filter(([name]) => name.startsWith('lookup_keys[')).map(([, value]) => value);
        return list([...prices.values()].filter((one) => keys.length === 0 || (one.lookup_key !== null && keys.includes(one.lookup_key))).map(priceBody));
      }
      if (method === 'GET' && parts[2] !== undefined) {
        const price = prices.get(parts[2]);
        return price === undefined ? missing('price', parts[2]) : respond(200, priceBody(price));
      }
      if (method === 'POST' && parts.length === 2) {
        const block = denied('Prices: write');
        if (block !== null) return block;
        const recurring = (params['recurring'] as Json | undefined) ?? {};
        const lookup = params['lookup_key'] === undefined ? null : String(params['lookup_key']);
        if (lookup !== null && [...prices.values()].some((one) => one.lookup_key === lookup)) {
          return refusal(400, 'invalid_request_error', `A price (\`${lookup}\`) already uses that lookup key.`, { param: 'lookup_key' });
        }
        if (!products.has(String(params['product']))) return missing('product', String(params['product']));
        const price: Price = {
          id: id('price'),
          product: String(params['product']),
          currency: String(params['currency']),
          unit_amount: Number(params['unit_amount']),
          interval: String(recurring['interval']),
          interval_count: Number(recurring['interval_count'] ?? 1),
          lookup_key: lookup,
          nickname: params['nickname'] === undefined ? null : String(params['nickname']),
        };
        prices.set(price.id, price);
        return respond(200, priceBody(price));
      }
    }

    if (parts[1] === 'checkout' && parts[2] === 'sessions') {
      if (method === 'GET' && parts.length === 3 && (query.get('status') !== null || query.get('customer') !== null)) {
        const block = denied('Checkout Sessions: read');
        if (block !== null) return block;
        const status = query.get('status');
        const customer = query.get('customer');
        return list([...sessions.values()].filter((one) => (status === null || one.status === status) && (customer === null || one.customer === customer)).reverse().map(sessionBody));
      }
      if (method === 'POST' && parts.length === 3 && params['mode'] === 'subscription') {
        const block = denied('Checkout Sessions: write');
        if (block !== null) return block;
        const lines = (params['line_items'] as Json[] | undefined) ?? [];
        const data = (params['subscription_data'] as Json | undefined) ?? {};
        const first = lines[0] ?? {};
        if (!prices.has(String(first['price']))) return missing('price', String(first['price']));
        const fees = lines.slice(1).map((line) => {
          const priceData = (line['price_data'] as Json | undefined) ?? {};
          return { amount: Number(priceData['unit_amount']), currency: String(priceData['currency']) };
        });
        const session: BillingSession = {
          id: id('cs'),
          status: 'open',
          customer: params['customer'] === undefined ? null : String(params['customer']),
          customer_email: params['customer_email'] === undefined ? null : String(params['customer_email']),
          client_reference_id: params['client_reference_id'] === undefined ? null : String(params['client_reference_id']),
          metadata: (params['metadata'] as Json | undefined) ?? {},
          subscription_metadata: (data['metadata'] as Json | undefined) ?? {},
          says: (((params['custom_text'] as Json | undefined)?.['submit'] as Json | undefined)?.['message'] as string | undefined) ?? null,
          trial_end: data['trial_end'] === undefined ? null : Number(data['trial_end']),
          price: String(first['price']),
          quantity: Number(first['quantity'] ?? 1),
          fees,
          expires_at: Number(params['expires_at'] ?? seconds() + 86_400),
          subscription: null,
        };
        if (session.trial_end !== null && session.trial_end < seconds() + 48 * 3600) {
          return refusal(400, 'invalid_request_error', 'The `trial_end` date has to be at least 2 days in the future.', { param: 'subscription_data[trial_end]' });
        }
        sessions.set(session.id, session);
        return respond(200, sessionBody(session));
      }
      const session = parts[3] === undefined ? undefined : sessions.get(parts[3]);
      if (session !== undefined) {
        if (session.status === 'open' && seconds() >= session.expires_at) {
          session.status = 'expired';
          emit('checkout.session.expired', sessionBody(session));
        }
        if (method === 'POST' && parts[4] === 'expire') {
          if (session.status !== 'open') return refusal(400, 'invalid_request_error', 'Only Checkout Sessions with a status in ["open"] can be expired.');
          session.status = 'expired';
          emit('checkout.session.expired', sessionBody(session));
          return respond(200, sessionBody(session));
        }
        if (method === 'GET') return respond(200, sessionBody(session));
      }
      return null;
    }

    if (parts[1] === 'subscriptions' && parts[2] !== undefined) {
      const sub = subscriptions.get(parts[2]);
      if (sub === undefined) return missing('subscription', parts[2]);
      if (method === 'GET') return respond(200, subscriptionBody(sub, expand));
      const block = denied('Subscriptions: write');
      if (block !== null) return block;
      if (method === 'DELETE') {
        const stop = ended(sub);
        if (stop !== null) return stop;
        sub.status = 'canceled';
        sub.ended_at = seconds();
        emit('customer.subscription.deleted', subscriptionBody(sub));
        return respond(200, subscriptionBody(sub, expand));
      }
      if (method === 'POST' && parts[3] === 'pause') {
        const stop = ended(sub);
        if (stop !== null) return stop;
        if (sub.status !== 'active' && sub.status !== 'past_due') return refusal(400, 'invalid_request_error', `Cannot pause a subscription with status ${sub.status}.`);
        sub.paused_from_end = sub.item.end;
        sub.item.end = Math.max(sub.item.start, seconds());
        sub.status = 'paused';
        emit('customer.subscription.paused', subscriptionBody(sub));
        return respond(200, subscriptionBody(sub, expand));
      }
      if (method === 'POST' && parts[3] === 'resume') {
        if (sub.status !== 'paused') return refusal(400, 'invalid_request_error', 'Only a paused subscription can be resumed.');
        const anchor = String(((params['billing_cycle_anchor'] as Json | undefined) ?? {})['type'] ?? 'now');
        const price = prices.get(sub.item.price)!;
        if (anchor === 'unchanged' && sub.paused_from_end !== null && sub.paused_from_end > seconds()) {
          sub.item.end = sub.paused_from_end;
          sub.status = 'active';
        } else {
          const start = seconds();
          const end = addPeriod(start, price.interval, price.interval_count);
          const invoice = newInvoice(sub, 'subscription_cycle', [periodLine(sub, start, end)]);
          charge(invoice, sub.card);
          // A declined card keeps it paused, the fresh period's invoice open (measured): the answer is still 200.
          if (invoice.status !== 'paid') return respond(200, subscriptionBody(sub, expand));
          sub.item.start = start;
          sub.item.end = end;
          sub.status = 'active';
        }
        sub.paused_from_end = null;
        emit('customer.subscription.resumed', subscriptionBody(sub));
        return respond(200, subscriptionBody(sub, expand));
      }
      if (method === 'POST' && parts.length === 3) {
        const onlyMetadata = Object.keys(params).every((name) => name === 'metadata');
        const stop = onlyMetadata ? null : ended(sub);
        if (stop !== null) return stop;
        if (params['metadata'] !== undefined) {
          for (const [name, value] of Object.entries(params['metadata'] as Json)) {
            if (value === '') delete sub.metadata[name];
            else sub.metadata[name] = value;
          }
        }
        if (params['cancel_at_period_end'] !== undefined) {
          sub.cancel_at_period_end = params['cancel_at_period_end'] === 'true';
          sub.cancel_at = sub.cancel_at_period_end ? sub.item.end : null;
        }
        if (params['cancel_at'] !== undefined) {
          sub.cancel_at = params['cancel_at'] === '' ? null : Number(params['cancel_at']);
          sub.cancel_at_period_end = false;
        }
        for (const added of (params['add_invoice_items'] as Json[] | undefined) ?? []) {
          const data = (added['price_data'] as Json | undefined) ?? {};
          // Stripe takes an existing product here and no `product_data`.
          if (!products.has(String(data['product']))) return missing('product', String(data['product']));
          sub.waiting.push({ id: id('ii'), amount: Number(data['unit_amount']) * Number(added['quantity'] ?? 1), metadata: (added['metadata'] as Json | undefined) ?? {} });
        }
        const items = params['items'] as Json[] | undefined;
        if (items !== undefined) {
          const next = items[0] ?? {};
          const priceRef = String(next['price'] ?? sub.item.price);
          const quantity = Number(next['quantity'] ?? sub.item.quantity);
          if (!prices.has(priceRef)) return missing('price', priceRef);
          if (params['proration_behavior'] === 'always_invoice') {
            const { credit, debit } = proration(sub, priceRef, quantity, seconds());
            const old = sub.item.price;
            const invoice = newInvoice(sub, 'subscription_update', [
              { amount: credit, start: seconds(), end: sub.item.end, price: old, subscription: true, proration: true },
              { amount: debit, start: seconds(), end: sub.item.end, price: priceRef, subscription: true, proration: true },
            ]);
            charge(invoice, sub.card);
            if (invoice.status === 'paid') {
              sub.item.price = priceRef;
              sub.item.quantity = quantity;
            } else if (params['payment_behavior'] === 'pending_if_incomplete') {
              sub.pending = { price: priceRef, quantity, expires_at: seconds() + 23 * 3600 };
            }
          } else {
            sub.item.price = priceRef;
            sub.item.quantity = quantity;
          }
        }
        emit('customer.subscription.updated', subscriptionBody(sub));
        return respond(200, subscriptionBody(sub, expand));
      }
    }

    if (parts[1] === 'invoices') {
      if (method === 'GET' && parts.length === 2) {
        const block = denied('Invoices: write');
        if (block !== null) return block;
        const ref = query.get('subscription');
        const since = query.get('created[gte]');
        const newestFirst = [...invoices.values()]
          .filter((one) => (ref === null || one.subscription === ref) && (since === null || one.created >= Number(since)))
          .reverse();
        const after = query.get('starting_after');
        const from = after === null ? 0 : newestFirst.findIndex((one) => one.id === after) + 1;
        const limit = Number(query.get('limit') ?? 10);
        const page = newestFirst.slice(from, from + limit);
        return list(page.map(invoiceBody), from + limit < newestFirst.length);
      }
      if (method === 'POST' && parts[2] === 'create_preview') {
        const sub = subscriptions.get(String(params['subscription']));
        if (sub === undefined) return missing('subscription', String(params['subscription']));
        const details = (params['subscription_details'] as Json | undefined) ?? {};
        const item = ((details['items'] as Json[] | undefined) ?? [])[0] ?? {};
        const at = Number(details['proration_date'] ?? seconds());
        const { credit, debit } = proration(sub, String(item['price']), Number(item['quantity'] ?? 1), at);
        return respond(200, { object: 'invoice', amount_due: Math.max(0, credit + debit), currency: prices.get(sub.item.price)!.currency, livemode: false });
      }
    }

    if (parts[1] === 'invoiceitems') {
      const block = denied('Invoice items: write');
      if (block !== null) return block;
      if (method === 'GET') return list([...subscriptions.values()].filter((sub) => sub.customer === query.get('customer')).flatMap((sub) => sub.waiting.map((one) => ({ ...one, object: 'invoiceitem', invoice: null, livemode: false }))));
      const holder = [...subscriptions.values()].find((sub) => sub.waiting.some((one) => one.id === parts[2]));
      if (method === 'DELETE' && holder !== undefined) {
        holder.waiting = holder.waiting.filter((one) => one.id !== parts[2]);
        return respond(200, { id: parts[2], object: 'invoiceitem', deleted: true });
      }
      return missing('invoiceitem', parts[2] ?? '');
    }

    if (parts[1] === 'payment_intents' && parts[2] !== undefined && method === 'GET') {
      const intent = shared.intents.get(parts[2]);
      if (intent === undefined) return missing('payment_intent', parts[2]);
      return respond(200, { id: intent.id, object: 'payment_intent', status: intent.status, amount: intent.amount, currency: intent.currency, last_payment_error: intent.last_payment_error, livemode: false });
    }

    if (parts[1] === 'billing_portal') {
      if (parts[2] === 'configurations') {
        if (method === 'GET' && parts[3] === undefined) {
          const block = denied('Customer portal: write');
          return block ?? list([...portals.values()]);
        }
        if (method === 'GET' && parts[3] !== undefined) return portals.get(parts[3]) === undefined ? missing('billing_portal.configuration', parts[3]) : respond(200, portals.get(parts[3]));
        if (method === 'POST' && parts[3] === undefined) {
          const block = denied('Customer portal: write');
          if (block !== null) return block;
          const features = (params['features'] as Json | undefined) ?? {};
          const flag = (name: string) => ({ enabled: ((features[name] as Json | undefined) ?? {})['enabled'] === 'true' });
          const config: Json = {
            id: id('bpc'),
            object: 'billing_portal.configuration',
            active: true,
            is_default: portals.size === 0,
            livemode: false,
            metadata: (params['metadata'] as Json | undefined) ?? {},
            login_page: { enabled: false },
            features: {
              payment_method_update: flag('payment_method_update'),
              invoice_history: flag('invoice_history'),
              customer_update: flag('customer_update'),
              subscription_cancel: flag('subscription_cancel'),
              subscription_update: flag('subscription_update'),
            },
          };
          portals.set(String(config['id']), config);
          return respond(200, config);
        }
      }
      if (parts[2] === 'sessions' && method === 'POST') {
        const block = denied('Customer portal: write');
        if (block !== null) return block;
        if (!customers.has(String(params['customer']))) return missing('customer', String(params['customer']));
        return respond(200, { id: id('bps'), object: 'billing_portal.session', url: `https://billing.stripe.com/p/session/${id('test')}`, livemode: false });
      }
    }
    return null;
  }

  // ─── The member and Stripe's own clock ────────────────────────────────────

  return {
    route,
    completeSignup(sessionId, outcome) {
      const session = sessions.get(sessionId);
      if (session === undefined) throw new Error(`no fake sign-up ${sessionId}`);
      if (session.status !== 'open') throw new Error(`fake sign-up ${sessionId} is ${session.status}`);
      if (outcome === 'fails') return;
      let customer = session.customer;
      if (customer === null) {
        customer = id('cus');
        customers.set(customer, { id: customer, email: session.customer_email ?? '', metadata: {}, deleted: false });
      }
      const price = prices.get(session.price)!;
      const start = seconds();
      const delayed = session.trial_end !== null;
      const end = delayed ? session.trial_end! : addPeriod(start, price.interval, price.interval_count);
      const sub: Subscription = {
        id: id('sub'),
        status: delayed ? 'trialing' : 'active',
        customer,
        item: { id: id('si'), price: price.id, quantity: session.quantity, start, end },
        metadata: { ...session.subscription_metadata },
        cancel_at_period_end: false,
        cancel_at: null,
        ended_at: null,
        trial_end: session.trial_end,
        pending: null,
        paused_from_end: null,
        latest_invoice: null,
        waiting: [],
        card: 'succeeds',
      };
      subscriptions.set(sub.id, sub);
      const line = periodLine(sub, start, end);
      if (delayed) line.amount = 0;
      const fees: Line[] = session.fees.map((fee) => ({ amount: fee.amount, start, end: start, price: null, subscription: false, proration: false }));
      const invoice = newInvoice(sub, 'subscription_create', [line, ...fees]);
      charge(invoice, 'succeeds');
      session.status = 'complete';
      session.customer = customer;
      session.subscription = sub.id;
      emit('customer.subscription.created', subscriptionBody(sub));
      emit('checkout.session.completed', sessionBody(session));
    },
    renew(subscriptionId, outcome) {
      const sub = subscriptions.get(subscriptionId);
      if (sub === undefined) throw new Error(`no fake subscription ${subscriptionId}`);
      const price = prices.get(sub.item.price)!;
      const start = sub.item.end;
      const end = addPeriod(start, price.interval, price.interval_count);
      sub.item.start = start;
      sub.item.end = end;
      sub.card = outcome;
      // A subscription that ends with its trial is billed for nothing but what still waits on it.
      const over = sub.cancel_at !== null && sub.cancel_at <= start;
      const waiting: Line[] = sub.waiting.map((one) => ({ amount: one.amount, start, end: start, price: null, subscription: false, proration: false }));
      sub.waiting = [];
      if (over) {
        if (waiting.length > 0) charge(newInvoice(sub, 'subscription_cycle', waiting), outcome);
        sub.status = 'canceled';
        sub.ended_at = start;
        emit('customer.subscription.deleted', subscriptionBody(sub));
        return;
      }
      const invoice = newInvoice(sub, 'subscription_cycle', [periodLine(sub, start, end), ...waiting]);
      charge(invoice, outcome);
      sub.status = outcome === 'succeeds' ? 'active' : 'past_due';
      emit('customer.subscription.updated', subscriptionBody(sub));
    },
    async latestDelivery(about, webhookSecret) {
      const event = [...shared.events()]
        .reverse()
        .find((one) => one.object['id'] === about.subscriptionRef || one.object['id'] === about.signupRef);
      if (event === undefined) return null;
      const rawBody = JSON.stringify(shared.eventBody(event));
      return { rawBody, headers: { 'stripe-signature': await signStripeWebhook(rawBody, webhookSecret, seconds()) } };
    },
    declineCard(subscriptionId) {
      const sub = subscriptions.get(subscriptionId);
      if (sub === undefined) throw new Error(`no fake subscription ${subscriptionId}`);
      sub.card = 'fails';
    },
    says: (sessionId) => sessions.get(sessionId)?.says ?? null,
    tamper(subscriptionId, change) {
      tampered.set(subscriptionId, change);
    },
  };
}
