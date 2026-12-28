/**
 * THE SERVER HALF: what the engine loads from this add-on
 * (`accounting-provider@1`). It is handed a client that adds the sign-in, and
 * never holds a token or the app's secret.
 */
export { createAccountingProvider } from './provider.ts';
