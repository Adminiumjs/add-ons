/**
 * THE FACTS A HOST'S OWN GATES NEED FROM THIS ADD-ON (see `shipping-dhl`'s
 * copy of this file for why they travel with the add-on).
 *
 * It is loaded by the Adminium engine only and has no client half, so no
 * browser can hold any of it; the lists say what a host would have to keep out
 * of one if that ever changed.
 */

/** Addresses this add-on names. None is inert: all are in `manifest.json`'s `network.allow`. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [];

/** Strings that must never reach a browser. */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [
  { text: 'access_token', why: 'a `secret: true` setting key from manifest.json: the token can collect from every mandate of the account' },
  { text: 'webhook_secret', why: 'a `secret: true` setting key from manifest.json' },
  { text: 'api.gocardless.com', why: 'the live API host the token is sent to' },
  { text: 'api-sandbox.gocardless.com', why: 'the sandbox API host the token is sent to' },
];

/** The marks this add-on's words name (TRADEMARKS.md, "Bank debit payments"). */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [{ mark: 'GoCardless', owner: 'GoCardless Ltd' }];
