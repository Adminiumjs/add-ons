/**
 * THE SERVER HALF: the only file the engine loads from this add-on.
 *
 * The engine imports the built `dist/server.js` and calls a factory once per
 * operation. There is no client half: the screens that set this add-on up are
 * Adminium's own, and a payer's bank account is typed on the GoCardless page
 * and nowhere else.
 */

export { createPaymentProvider, createGocardlessProvider, GOCARDLESS_ADD_ON_KEY, type GocardlessOptions } from './transport.ts';
export { createSubscriptionProvider, createGocardlessSubscriptions } from './subscriptions.ts';

/**
 * GoCardless puts many events in one delivery, and the contracts answer one of
 * them: the most serious. Said here so an engine that knows the word reads the
 * rest from the events list at once, rather than on its next look.
 */
export const webhookBatches = true;
