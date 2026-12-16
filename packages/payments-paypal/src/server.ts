/**
 * THE SERVER HALF: the only file the engine loads from this add-on.
 *
 * The engine imports the built `dist/server.js` and calls
 * `createPaymentProvider({ http, credentials, mode })` once per operation
 * (`payment-provider@1`). There is no client half: the screens that set this
 * add-on up are Adminium's own (Studio → Payments), so no line of this
 * package ever reaches a browser, and the credentials it reads cannot either.
 */

export { createPaymentProvider, createPaypalProvider, forgetPaypalCaches, PAYPAL_ADD_ON_KEY, type PaypalProviderOptions } from './transport.ts';

/**
 * The memberships half (`subscription-provider@1`): PayPal subscriptions, with
 * the same client id, secret and webhook. Its events are added to the same webhook.
 */
export { createSubscriptionProvider, createPaypalSubscriptions, type PaypalSubscriptionsOptions } from './subscriptions.ts';
export { SUBSCRIPTION_EVENTS as subscriptionWebhookEvents } from './wire.ts';

/** The events the admin ticks on the PayPal webhook (`PAYMENT_WEBHOOK_EVENTS_EXPORT`). */
export { LISTENED_EVENTS as webhookEvents } from './wire.ts';
