/**
 * WHAT THIS ADD-ON REACHES, HIDES AND NAMES: the three lists the shared gates
 * read.
 */

/** Addresses in the sources that the server half never calls: pages a person opens. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [
  { origin: 'https://developer.intuit.com', why: 'A link in the guide, pressed by the person setting up.' },
  { origin: 'https://qbo.intuit.com', why: 'The books themselves, opened by a person.' },
  { origin: 'https://app.qbo.intuit.com', why: 'The page of a document there, opened by a person.' },
  { origin: 'https://app.sandbox.qbo.intuit.com', why: 'The same in Intuit\'s practice companies. Only a build made to try things has it.' },
  { origin: 'https://sandbox-quickbooks.api.intuit.com', why: 'Those companies themselves, for that build alone.' },
  { origin: 'https://developer.xero.com', why: 'A link in the Xero guide, in the screens every bookkeeping add-on shares.' },
];

/** Text that must never reach a browser. The add-on holds no secret: the engine keeps the app's and the sign-in's. */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/** The marks this add-on's words name (TRADEMARKS.md, "QuickBooks Online"). */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [
  { mark: 'QuickBooks', owner: 'Intuit Inc.' },
  { mark: 'Intuit', owner: 'Intuit Inc.' },
];
