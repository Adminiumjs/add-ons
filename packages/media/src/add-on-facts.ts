/**
 * WHAT THIS ADD-ON REACHES, HIDES AND NAMES — the three lists the shared gates read.
 */

/**
 * Addresses in the sources that the add-on never calls. There are none: the
 * page reads and writes through the dashboard's own data kit, and shows a
 * stored file from the dashboard's own files route, on the same origin.
 */
export const INERT_ORIGINS: readonly { origin: string; why: string }[] = [];

/** Text that must never reach a browser. There is none: the add-on holds no key and no secret. */
export const NEVER_IN_A_BROWSER: readonly { text: string; why: string }[] = [];

/** Company marks the package names. None: file formats are named by their own short names (PNG, MP4, PDF), and no service is named at all. */
export const COMPANY_MARKS: readonly { mark: string; owner: string }[] = [];
