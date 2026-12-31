/** A file's bytes in, everything the page shows out: the one call that is made apart from the page. */
import { check, type Finding } from './check.ts';
import { openInvoice, type Opened } from './open.ts';
import { Refused, type Refusal } from './refused.ts';

export type Answer =
  /** `findings`: what the check says of each invoice in `opened.found`. */
  | { readonly opened: Opened; readonly findings: readonly (readonly Finding[])[] }
  | { readonly why: Refusal };

export function answer(bytes: Uint8Array): Answer {
  try {
    const opened = openInvoice(bytes);
    return { opened, findings: opened.found.map((one) => check(one.invoice)) };
  } catch (error) {
    return { why: error instanceof Refused ? error.why : 'broken' };
  }
}
