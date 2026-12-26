/**
 * WHAT THIS ADD-ON REACHES, HIDES AND NAMES — the three lists the shared gates
 * read. An empty list says why it is empty: it is the
 * same shape a forgotten one takes.
 */

/** Addresses that appear in the sources without ever being called. */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [{ origin: 'https://adminium.dev', why: "the publisher's own page, written into the manifest" }, { origin: 'https://github.com', why: 'the guides of the running version, opened by a press on a link and called by nothing' }];

/**
 * Text that must never reach a browser. There is none: the add-on connects to
 * nothing (`connect: { kind: "none" }`) and holds no credential.
 */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/** Company marks the package names. There is none: vans, map apps and phones are never named by their makers. */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [];
