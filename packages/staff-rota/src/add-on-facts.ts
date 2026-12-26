/**
 * WHAT THIS ADD-ON REACHES, HIDES AND NAMES — the three lists the shared gates
 * read. All three are empty, and each says why, because an empty list is the
 * same shape a forgotten one takes.
 */

/** Addresses that appear in the sources without ever being called. There is none: this add-on calls nothing and names no address. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [];

/** Text that must never reach a browser. There is none: the add-on connects to nothing and holds no credential. A PIN is Adminium's own and never stands in a table here. */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/** Company marks the package names. There is none: places, jobs and people are the operator's own rows, and the pay file is a plain list that names no payroll product. */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [];
