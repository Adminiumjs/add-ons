/**
 * THE FAKE PAYPAL'S SUBSCRIPTIONS: products, subscription prices,
 * subscriptions, their charges (v1 sales) and the refunds of those, in
 * PayPal's own wire format, with what the sandbox showed on 2026-12-16:
 *
 *   - a chosen product id may not start with `PROD-`; the same id twice is a 422;
 *   - a price reads its amount back trimmed ("12.0");
 *   - every subscription create is a new subscription: the request id is ignored;
 *   - an unapproved subscription answers every call but a read with a 404;
 *   - a ref PayPal could never have made is a 400 (INVALID_PARAMETER_SYNTAX), a well-formed unknown one a 404;
 *   - the charges list needs both ends of its window.
 *
 * What the sandbox could not show without a buyer is the fake's guess, each
 * marked "guess" below; the sandbox proof script lists the same open points.
 *
 * Test only.
 */
import type { PaymentHttpResponse } from '@adminium/add-on-host/contracts';

type Json = Record<string, unknown>;

export interface FakeBillingHooks {
  api: string;
  checkoutHost: string;
  now: () => number;
  id: (prefix: string) => string;
  emit: (type: string, resourceType: string, resource: Json) => string;
  respond: (status: number, body?: unknown) => PaymentHttpResponse;
  issue: (status: number, name: string, code: string, description: string) => PaymentHttpResponse;
}

interface Price {
  id: string;
  productId: string;
  name: string;
  description: string;
  status: string;
  cycles: Json[];
  preferences: Json;
  quantitySupported: boolean;
  createTime: number;
}

interface Subscription {
  id: string;
  status: string;
  priceId: string;
  quantity: string;
  customId: string | null;
  email: string | null;
  startTime: number;
  createTime: number;
  statusUpdateTime: number;
  note: string | null;
  setupFee: Json | null;
  lastPayment: { value: string; currency: string; time: number } | null;
  lastFailed: { value: string; currency: string; time: number } | null;
  failedCount: number;
  cyclesCompleted: number;
  nextBilling: number | null;
  revise: { priceId: string; quantity: string } | null;
  activated: boolean;
}

interface Sale {
  id: string;
  subscription: string;
  status: string;
  value: string;
  currency: string;
  time: number;
}

interface SaleRefund {
  id: string;
  sale: string;
  value: string;
  currency: string;
  time: number;
}

const WHOLE = new Set(['HUF', 'JPY', 'TWD']);
const cents = (value: string, currency: string) => (WHOLE.has(currency) ? Math.round(Number(value)) : Math.round(Number(value) * 100));
const fromCents = (amount: number, currency: string) => (WHOLE.has(currency) ? String(amount) : (amount / 100).toFixed(2));
/** "12.00" → "12.0", "12.50" → "12.5", "100" → "100": how PayPal writes a price back. */
const trimmed = (value: string) => (value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '.0') : value);
const iso = (ms: number) => new Date(Math.floor(ms / 1000) * 1000).toISOString().replace('.000Z', 'Z');
const SUBSCRIPTION_ID = /^I-[A-Z0-9]{12}$/;

function asObject(value: unknown): Json | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null;
}

function shiftedBy(at: number, unit: string, count: number): number {
  const date = new Date(at);
  if (unit === 'DAY') date.setUTCDate(date.getUTCDate() + count);
  else if (unit === 'WEEK') date.setUTCDate(date.getUTCDate() + 7 * count);
  else if (unit === 'MONTH') date.setUTCMonth(date.getUTCMonth() + count);
  else date.setUTCFullYear(date.getUTCFullYear() + count);
  return date.getTime();
}

export interface FakeBilling {
  route(method: string, path: string, query: URLSearchParams, body: Json | unknown[] | null): PaymentHttpResponse | null;
  /** The member approves on the PayPal page: `succeeds` activates it (charging the first period unless it starts later); `fails` leaves it waiting. */
  completeSignup(subscriptionId: string, outcome: 'succeeds' | 'fails'): void;
  /** PayPal charges the next period now. */
  renew(subscriptionId: string, outcome: 'succeeds' | 'fails'): void;
  /** The member approves a revise. Guess: PayPal shows the new price at once. */
  approveChange(subscriptionId: string): void;
  /** A charge's status changes (a held one clears, or fails). */
  setSale(saleId: string, status: string): void;
  /** The id of the newest event about a subscription (its own, or one of its charges). */
  latestEventAbout(subscriptionId: string): string | null;
  subscription(id: string): Readonly<Subscription> | undefined;
  /** PayPal suspends after the failed periods the price allows. */
  suspendForFailures(subscriptionId: string): void;
}

export function createFakeBilling(hooks: FakeBillingHooks): FakeBilling {
  const { now, id, emit, respond, issue } = hooks;
  const products = new Map<string, Json>();
  const prices = new Map<string, Price>();
  const subscriptions = new Map<string, Subscription>();
  const sales = new Map<string, Sale>();
  const refunds = new Map<string, SaleRefund>();
  const events: { id: string; about: string }[] = [];
  let made = 0;
  const subscriptionId = () => `I-${(made += 1).toString(36).toUpperCase().padStart(12, '0')}`;
  const priceId = () => `P-${(made += 1).toString(36).toUpperCase().padStart(24, '0')}`;
  const saleId = () => `${(made += 1).toString(36).toUpperCase().padStart(17, '0')}`;

  function note(type: string, resourceType: string, resource: Json, about: string): void {
    events.push({ id: emit(type, resourceType, resource), about });
  }

  function priceBody(price: Price): Json {
    return {
      id: price.id,
      product_id: price.productId,
      name: price.name,
      status: price.status,
      description: price.description,
      usage_type: 'LICENSED',
      billing_cycles: price.cycles,
      payment_preferences: price.preferences,
      quantity_supported: price.quantitySupported,
      create_time: iso(price.createTime),
      update_time: iso(price.createTime),
      links: [{ href: `${hooks.api}/v1/billing/plans/${price.id}`, rel: 'self', method: 'GET' }],
    };
  }

  function regular(price: Price): Json {
    return price.cycles.find((one) => one['tenure_type'] === 'REGULAR')!;
  }

  function priceMoney(price: Price): { value: string; currency: string } {
    const fixed = asObject(asObject(regular(price)['pricing_scheme'])?.['fixed_price'])!;
    const currency = String(fixed['currency_code']);
    return { value: fromCents(cents(String(fixed['value']), currency), currency), currency };
  }

  function frequency(price: Price): { unit: string; count: number } {
    const f = asObject(regular(price)['frequency'])!;
    return { unit: String(f['interval_unit']), count: Number(f['interval_count'] ?? 1) };
  }

  function subscriptionBody(sub: Subscription, withPrice: boolean): Json {
    const price = prices.get(sub.priceId)!;
    const pending = sub.status === 'APPROVAL_PENDING';
    const body: Json = {
      status: sub.status,
      ...(sub.note === null ? {} : { status_change_note: sub.note }),
      ...(pending ? {} : { status_update_time: iso(sub.statusUpdateTime) }),
      id: sub.id,
      plan_id: sub.priceId,
      start_time: iso(sub.startTime),
      quantity: sub.quantity,
      subscriber: { ...(sub.email === null ? {} : { email_address: sub.email }), tenant: 'PAYPAL' },
      ...(sub.activated
        ? {
            billing_info: {
              outstanding_balance: { currency_code: priceMoney(price).currency, value: '0.0' },
              cycle_executions: [{ tenure_type: 'REGULAR', sequence: 1, cycles_completed: sub.cyclesCompleted, cycles_remaining: 0, current_pricing_scheme_version: 1, total_cycles: regular(price)['total_cycles'] ?? 0 }],
              ...(sub.lastPayment === null ? {} : { last_payment: { amount: { currency_code: sub.lastPayment.currency, value: sub.lastPayment.value }, time: iso(sub.lastPayment.time) } }),
              ...(sub.nextBilling === null || sub.status === 'CANCELLED' ? {} : { next_billing_time: iso(sub.nextBilling) }),
              failed_payments_count: sub.failedCount,
              ...(sub.lastFailed === null ? {} : { last_failed_payment: { amount: { currency_code: sub.lastFailed.currency, value: sub.lastFailed.value }, time: iso(sub.lastFailed.time), reason_code: 'PAYMENT_DENIED' } }),
            },
          }
        : {}),
      create_time: iso(sub.createTime),
      ...(pending ? {} : { update_time: iso(sub.statusUpdateTime) }),
      ...(sub.customId === null ? {} : { custom_id: sub.customId }),
      plan_overridden: sub.setupFee !== null,
      links: [
        ...(pending ? [{ href: `https://${hooks.checkoutHost}/webapps/billing/subscriptions?ba_token=BA-${sub.id.slice(2)}`, rel: 'approve', method: 'GET' }] : []),
        { href: `${hooks.api}/v1/billing/subscriptions/${sub.id}`, rel: 'self', method: 'GET' },
      ],
    };
    if (withPrice) {
      body['plan'] = {
        product_id: price.productId,
        name: price.name,
        description: price.description,
        billing_cycles: price.cycles,
        payment_preferences: { ...price.preferences, ...(sub.setupFee === null ? {} : { setup_fee: sub.setupFee }) },
        quantity_supported: price.quantitySupported,
      };
    }
    return body;
  }

  function saleBody(sale: Sale): Json {
    const sub = subscriptions.get(sale.subscription);
    return {
      id: sale.id,
      state: sale.status.toLowerCase(),
      amount: { total: sale.value, currency: sale.currency, details: { subtotal: sale.value } },
      payment_mode: 'INSTANT_TRANSFER',
      billing_agreement_id: sale.subscription,
      ...(sub?.customId === null || sub === undefined ? {} : { custom: sub.customId }),
      create_time: iso(sale.time),
      update_time: iso(sale.time),
      links: [{ href: `${hooks.api}/v1/payments/sale/${sale.id}`, rel: 'self', method: 'GET' }],
    };
  }

  function refundBody(refund: SaleRefund): Json {
    return {
      id: refund.id,
      state: 'completed',
      amount: { total: refund.value, currency: refund.currency },
      sale_id: refund.sale,
      parent_payment: `PAYID-${refund.sale}`,
      create_time: iso(refund.time),
      update_time: iso(refund.time),
      links: [
        { href: `${hooks.api}/v1/payments/refund/${refund.id}`, rel: 'self', method: 'GET' },
        { href: `${hooks.api}/v1/payments/sale/${refund.sale}`, rel: 'sale', method: 'GET' },
      ],
    };
  }

  function charge(sub: Subscription, value: string, currency: string, status: string): Sale {
    const sale: Sale = { id: saleId(), subscription: sub.id, status, value, currency, time: now() };
    sales.set(sale.id, sale);
    return sale;
  }

  function periodTotal(sub: Subscription): { value: string; currency: string } {
    const money = priceMoney(prices.get(sub.priceId)!);
    return { value: fromCents(cents(money.value, money.currency) * Number(sub.quantity), money.currency), currency: money.currency };
  }

  function paid(sub: Subscription, sale: Sale): void {
    const price = prices.get(sub.priceId)!;
    const { unit, count } = frequency(price);
    sub.lastPayment = { value: sale.value, currency: sale.currency, time: sale.time };
    sub.cyclesCompleted += 1;
    sub.nextBilling = shiftedBy(sub.nextBilling ?? sub.startTime, unit, count);
    sub.failedCount = 0;
    note('PAYMENT.SALE.COMPLETED', 'sale', saleBody(sale), sub.id);
  }

  function failed(sub: Subscription, total: { value: string; currency: string }): void {
    charge(sub, total.value, total.currency, 'DECLINED');
    sub.failedCount += 1;
    sub.lastFailed = { ...total, time: now() };
    note('BILLING.SUBSCRIPTION.PAYMENT.FAILED', 'subscription', subscriptionBody(sub, false), sub.id);
  }

  function findSubscription(raw: string | undefined): Subscription | PaymentHttpResponse {
    if (raw === undefined || !SUBSCRIPTION_ID.test(raw)) return issue(400, 'INVALID_REQUEST', 'INVALID_PARAMETER_SYNTAX', 'The value of a field does not conform to the expected format.');
    const sub = subscriptions.get(raw);
    return sub ?? issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'Requested resource ID was not found.');
  }

  function route(method: string, path: string, query: URLSearchParams, body: Json | unknown[] | null): PaymentHttpResponse | null {
    const parts = path.split('/').filter(Boolean);
    const request = asObject(body) ?? {};

    if (parts[1] === 'catalogs' && parts[2] === 'products') {
      if (method === 'POST' && parts.length === 3) {
        const productId = String(request['id'] ?? `PROD-${id('')}`);
        if (request['id'] !== undefined && productId.startsWith('PROD-')) return issue(400, 'INVALID_REQUEST', 'INVALID_PARAMETER_SYNTAX', 'The value of a field does not conform to the expected format.');
        if (products.has(productId)) return issue(422, 'UNPROCESSABLE_ENTITY', 'DUPLICATE_RESOURCE_IDENTIFIER', 'The value of the field should not be duplicated.');
        const product = { id: productId, name: request['name'], type: request['type'], create_time: iso(now()) };
        products.set(productId, product);
        return respond(201, product);
      }
      if (method === 'GET' && parts.length === 4) {
        const product = products.get(parts[3]!);
        return product === undefined ? issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'The specified resource does not exist.') : respond(200, product);
      }
    }

    if (parts[1] === 'billing' && parts[2] === 'plans') {
      if (method === 'POST' && parts.length === 3) {
        const productId = String(request['product_id'] ?? '');
        if (!products.has(productId)) return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'The specified resource does not exist.');
        const cycles = (request['billing_cycles'] as Json[] | undefined) ?? [];
        for (const cycle of cycles) {
          const fixed = asObject(asObject(cycle['pricing_scheme'])?.['fixed_price'])!;
          const currency = String(fixed['currency_code']);
          const decimals = String(fixed['value']).split('.')[1] ?? '';
          if (decimals.length > (WHOLE.has(currency) ? 0 : 2)) return issue(400, 'INVALID_REQUEST', 'INVALID_PARAMETER_VALUE', 'The value of a field is invalid.');
          const f = asObject(cycle['frequency'])!;
          const limit = { DAY: 365, WEEK: 52, MONTH: 12, YEAR: 1 }[String(f['interval_unit'])] ?? 0;
          if (Number(f['interval_count'] ?? 1) > limit) return issue(400, 'INVALID_REQUEST', 'INVALID_PARAMETER_VALUE', 'The value of a field is invalid.');
        }
        const price: Price = {
          id: priceId(),
          productId,
          name: String(request['name']),
          description: String(request['description'] ?? ''),
          status: String(request['status'] ?? 'ACTIVE'),
          cycles: cycles.map((cycle) => {
            const fixed = asObject(asObject(cycle['pricing_scheme'])?.['fixed_price'])!;
            return { ...cycle, pricing_scheme: { version: 1, fixed_price: { currency_code: fixed['currency_code'], value: trimmed(String(fixed['value'])) } } };
          }),
          preferences: { service_type: 'PREPAID', auto_bill_outstanding: false, setup_fee: { currency_code: 'USD', value: '0.0' }, setup_fee_failure_action: 'CONTINUE', payment_failure_threshold: 0, ...asObject(request['payment_preferences']) },
          quantitySupported: request['quantity_supported'] === true,
          createTime: now(),
        };
        prices.set(price.id, price);
        return respond(201, priceBody(price));
      }
      if (method === 'GET' && parts.length === 3) {
        const productId = query.get('product_id');
        const size = Math.min(20, Number(query.get('page_size') ?? 10));
        const page = Math.max(1, Number(query.get('page') ?? 1));
        const all = [...prices.values()].filter((one) => productId === null || one.productId === productId);
        const shown = all.slice((page - 1) * size, page * size);
        return respond(200, { plans: shown.map(priceBody), total_items: all.length, total_pages: Math.max(1, Math.ceil(all.length / size)), links: [] });
      }
      const price = prices.get(parts[3] ?? '');
      if (price === undefined) return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'The specified resource does not exist.');
      if (method === 'GET' && parts.length === 4) return respond(200, priceBody(price));
      if (method === 'PATCH' && parts.length === 4) {
        for (const op of (body as Json[] | null) ?? []) if (op['path'] === '/name' && op['op'] === 'replace') price.name = String(op['value']);
        return respond(204);
      }
    }

    if (parts[1] === 'billing' && parts[2] === 'subscriptions') {
      if (method === 'POST' && parts.length === 3) {
        const price = prices.get(String(request['plan_id'] ?? ''));
        if (price === undefined) return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'The specified resource does not exist.');
        if (price.status !== 'ACTIVE') return issue(422, 'UNPROCESSABLE_ENTITY', 'PLAN_STATUS_INVALID', 'Invalid plan status.');
        const startTime = request['start_time'] === undefined ? now() : Date.parse(String(request['start_time']));
        if (startTime < now() - 60_000) return issue(400, 'INVALID_REQUEST', 'INVALID_PARAMETER_VALUE', 'Start time must be a future date.');
        const override = asObject(asObject(asObject(request['plan'])?.['payment_preferences'])?.['setup_fee']);
        const sub: Subscription = {
          id: subscriptionId(),
          status: 'APPROVAL_PENDING',
          priceId: price.id,
          quantity: String(request['quantity'] ?? '1'),
          customId: request['custom_id'] === undefined ? null : String(request['custom_id']),
          email: String(asObject(request['subscriber'])?.['email_address'] ?? '') || null,
          startTime,
          createTime: now(),
          statusUpdateTime: now(),
          note: null,
          setupFee: override,
          lastPayment: null,
          lastFailed: null,
          failedCount: 0,
          cyclesCompleted: 0,
          nextBilling: null,
          revise: null,
          activated: false,
        };
        subscriptions.set(sub.id, sub);
        note('BILLING.SUBSCRIPTION.CREATED', 'subscription', subscriptionBody(sub, false), sub.id);
        const { plan: _price, ...created } = subscriptionBody(sub, false);
        return respond(201, created);
      }
      const found = findSubscription(parts[3]);
      if (!('id' in found)) return found;
      const sub = found;
      if (method === 'GET' && parts.length === 4) return respond(200, subscriptionBody(sub, (query.get('fields') ?? '').split(',').includes('plan')));
      if (method === 'GET' && parts[4] === 'transactions') {
        if (query.get('start_time') === null || query.get('end_time') === null) return issue(400, 'INVALID_REQUEST', 'MISSING_REQUIRED_PARAMETER', 'A required field / parameter is missing.');
        if (sub.status === 'APPROVAL_PENDING') return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'Requested resource ID was not found.');
        const start = Date.parse(query.get('start_time')!);
        const end = Date.parse(query.get('end_time')!) + 999;
        const listed = [...sales.values()].filter((one) => one.subscription === sub.id && one.time >= start && one.time <= end);
        return respond(200, {
          transactions: listed.map((one) => ({
            status: one.status,
            id: one.id,
            amount_with_breakdown: { gross_amount: { currency_code: one.currency, value: one.value }, fee_amount: { currency_code: one.currency, value: '0.50' }, net_amount: { currency_code: one.currency, value: one.value } },
            payer_name: { given_name: 'Test', surname: 'Member' },
            payer_email: sub.email ?? 'member@example.test',
            time: iso(one.time),
          })),
          total_items: listed.length,
          total_pages: 1,
          links: [],
        });
      }
      if (method === 'PATCH' && parts.length === 4) {
        if (sub.status === 'APPROVAL_PENDING') return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'Requested resource ID was not found.');
        return respond(204);
      }
      if (method === 'POST' && parts.length === 5) {
        // Measured: a subscription nobody approved answers every action with a 404.
        if (sub.status === 'APPROVAL_PENDING') return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'Requested resource ID was not found.');
        const ended = sub.status === 'CANCELLED' || sub.status === 'EXPIRED';
        const refusedState = () => issue(422, 'UNPROCESSABLE_ENTITY', 'SUBSCRIPTION_STATUS_INVALID', 'Invalid subscription status for this action.');
        const reason = String(request['reason'] ?? '');
        switch (parts[4]) {
          case 'suspend':
            if (sub.status !== 'ACTIVE') return refusedState();
            sub.status = 'SUSPENDED';
            sub.note = reason;
            sub.statusUpdateTime = now();
            note('BILLING.SUBSCRIPTION.SUSPENDED', 'subscription', subscriptionBody(sub, false), sub.id);
            return respond(204);
          case 'activate':
            // Guess: an activate charges nothing and keeps the next charge date.
            if (sub.status !== 'SUSPENDED') return refusedState();
            sub.status = 'ACTIVE';
            sub.note = reason;
            sub.statusUpdateTime = now();
            note('BILLING.SUBSCRIPTION.ACTIVATED', 'subscription', subscriptionBody(sub, false), sub.id);
            return respond(204);
          case 'cancel':
            if (ended) return refusedState();
            sub.status = 'CANCELLED';
            sub.note = reason;
            sub.statusUpdateTime = now();
            note('BILLING.SUBSCRIPTION.CANCELLED', 'subscription', subscriptionBody(sub, false), sub.id);
            return respond(204);
          case 'revise': {
            if (ended) return refusedState();
            const price = prices.get(String(request['plan_id'] ?? ''));
            if (price === undefined) return issue(404, 'RESOURCE_NOT_FOUND', 'INVALID_RESOURCE_ID', 'The specified resource does not exist.');
            sub.revise = { priceId: price.id, quantity: String(request['quantity'] ?? sub.quantity) };
            return respond(200, {
              plan_id: price.id,
              quantity: sub.revise.quantity,
              plan_overridden: false,
              links: [
                { href: `https://${hooks.checkoutHost}/webapps/billing/subscriptions/update?ba_token=BA-${sub.id.slice(2)}`, rel: 'approve', method: 'GET' },
                { href: `${hooks.api}/v1/billing/subscriptions/${sub.id}`, rel: 'self', method: 'GET' },
              ],
            });
          }
          default:
            return null;
        }
      }
    }

    if (parts[0] === 'v1' && parts[1] === 'payments' && parts[2] === 'sale' && parts[4] === 'refund' && method === 'POST') {
      const sale = sales.get(parts[3] ?? '');
      if (sale === undefined) return respond(404, { name: 'INVALID_RESOURCE_ID', message: 'Requested resource ID was not found.', debug_id: 'f00dbabe' });
      if (sale.status !== 'COMPLETED' && sale.status !== 'PARTIALLY_REFUNDED') return respond(400, { name: 'TRANSACTION_ALREADY_REFUNDED', message: 'Requested transaction has already been fully refunded.', debug_id: 'f00dbabe' });
      const given = [...refunds.values()].filter((one) => one.sale === sale.id).reduce((sum, one) => sum + cents(one.value, one.currency), 0);
      const left = cents(sale.value, sale.currency) - given;
      const asked = asObject(request['amount']);
      const amount = asked === null ? left : cents(String(asked['total']), sale.currency);
      if (amount > left) return respond(400, { name: 'TRANSACTION_REFUSED', message: 'The request was refused. Refund amount exceeds the amount left.', debug_id: 'f00dbabe' });
      const refund: SaleRefund = { id: saleId(), sale: sale.id, value: fromCents(amount, sale.currency), currency: sale.currency, time: now() };
      refunds.set(refund.id, refund);
      sale.status = amount === left ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      note('PAYMENT.SALE.REFUNDED', 'refund', refundBody(refund), sale.subscription);
      return respond(201, refundBody(refund));
    }
    if (parts[0] === 'v1' && parts[1] === 'payments' && parts[2] === 'refund' && method === 'GET') {
      const refund = refunds.get(parts[3] ?? '');
      return refund === undefined ? respond(404, { name: 'INVALID_RESOURCE_ID', message: 'Requested resource ID was not found.', debug_id: 'f00dbabe' }) : respond(200, refundBody(refund));
    }
    return null;
  }

  function mustSubscription(subscriptionId: string): Subscription {
    const sub = subscriptions.get(subscriptionId);
    if (sub === undefined) throw new Error(`no fake subscription ${subscriptionId}`);
    return sub;
  }

  return {
    route,
    completeSignup(subscriptionId, outcome) {
      const sub = mustSubscription(subscriptionId);
      if (sub.status !== 'APPROVAL_PENDING') throw new Error(`fake subscription ${subscriptionId} is ${sub.status}`);
      // Guess: a card refused on the page leaves the subscription waiting, as an order is.
      if (outcome === 'fails') return;
      sub.status = 'ACTIVE';
      sub.activated = true;
      sub.statusUpdateTime = now();
      note('BILLING.SUBSCRIPTION.ACTIVATED', 'subscription', subscriptionBody(sub, false), sub.id);
      const total = periodTotal(sub);
      // Guess: the joining fee is its own charge, made at once.
      const fee = sub.setupFee === null ? null : { value: fromCents(cents(String(sub.setupFee['value']), total.currency), total.currency), currency: total.currency };
      if (fee !== null && cents(fee.value, fee.currency) > 0) note('PAYMENT.SALE.COMPLETED', 'sale', saleBody(charge(sub, fee.value, fee.currency, 'COMPLETED')), sub.id);
      if (sub.startTime > now() + 60_000) {
        sub.nextBilling = sub.startTime;
        return;
      }
      paid(sub, charge(sub, total.value, total.currency, 'COMPLETED'));
    },
    renew(subscriptionId, outcome) {
      const sub = mustSubscription(subscriptionId);
      const total = periodTotal(sub);
      if (outcome === 'fails') return failed(sub, total);
      paid(sub, charge(sub, total.value, total.currency, 'COMPLETED'));
    },
    approveChange(subscriptionId) {
      const sub = mustSubscription(subscriptionId);
      if (sub.revise === null) throw new Error(`fake subscription ${subscriptionId} has no change waiting`);
      sub.priceId = sub.revise.priceId;
      sub.quantity = sub.revise.quantity;
      sub.revise = null;
      note('BILLING.SUBSCRIPTION.UPDATED', 'subscription', subscriptionBody(sub, false), sub.id);
    },
    setSale(saleId, status) {
      const sale = sales.get(saleId);
      if (sale === undefined) throw new Error(`no fake sale ${saleId}`);
      sale.status = status;
    },
    latestEventAbout(subscriptionId) {
      return [...events].reverse().find((one) => one.about === subscriptionId)?.id ?? null;
    },
    subscription(id) {
      return subscriptions.get(id);
    },
    suspendForFailures(subscriptionId) {
      const sub = mustSubscription(subscriptionId);
      sub.status = 'SUSPENDED';
      sub.note = null;
      sub.statusUpdateTime = now();
      note('BILLING.SUBSCRIPTION.SUSPENDED', 'subscription', subscriptionBody(sub, false), sub.id);
    },
  };
}
