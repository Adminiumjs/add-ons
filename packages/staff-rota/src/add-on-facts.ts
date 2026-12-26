/**
 * WHAT THIS ADD-ON REACHES, HIDES AND NAMES — the three lists the shared gates
 * read. The two that are empty say why, because an empty list is the same shape
 * a forgotten one takes.
 */

/** Addresses that appear in the sources without ever being called: this add-on calls nothing. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [{ origin: 'https://github.com', why: 'the guides of the running version, opened by a press on a link and called by nothing' }];

/** Text that must never reach a browser. There is none: the add-on connects to nothing and holds no credential. A PIN is Adminium's own and never stands in a table here. */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/** Company marks the package names. There is none: places, jobs and people are the operator's own rows, and the pay file is a plain list that names no payroll product. */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [];
