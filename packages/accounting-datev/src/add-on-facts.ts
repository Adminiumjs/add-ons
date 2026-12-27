/**
 * THE FACTS A HOST'S OWN GATES NEED FROM THIS ADD-ON (see `shipping-dhl`'s
 * copy of this file for why they travel with the add-on).
 */

/** Addresses this add-on names. None: it writes a file and asks nobody. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [];

/** Strings that must never reach a browser. None: it keeps no secret. */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/** The marks this add-on's words name (TRADEMARKS.md, "Files for DATEV"). */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [{ mark: 'DATEV', owner: 'DATEV eG' }];
