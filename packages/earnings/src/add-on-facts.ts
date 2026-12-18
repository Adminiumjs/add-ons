/**
 * WHAT THIS ADD-ON REACHES, HIDES AND NAMES — the three lists the shared gates
 * read. All three are empty, and each says why, because an empty list is the
 * same shape a forgotten one takes.
 */

/** Addresses that appear in the sources without ever being called. There is none: Earnings calls nothing. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [];

/**
 * Text that must never reach a browser. There is none: the add-on connects to
 * nothing (`connect: { kind: "none" }`), holds no credential and moves no
 * money. A payee's tax details are a row of the operator's database, read only
 * by the roles the operator gives them.
 */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/**
 * Company marks the package names. There is none: every payee, rule, line and
 * payout is the operator's own row. Nothing here names a payment service, a
 * bank or anybody's product.
 */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [];
