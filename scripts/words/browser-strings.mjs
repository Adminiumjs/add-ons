/**
 * CODEMOD: A SCREEN ON A SHOP'S OWN PAGE, `src/browser/strings/<tag>.ts`.
 *
 * The same layout as a page bundle's words (`page-strings.mjs`: one module
 * per language, one object per section, ICU MessageFormat), read where no
 * Adminium screen is around it: a customer sees these, so they are the
 * `customer` part. The browser bundle reads them itself (`browser/i18n.ts`),
 * which `rewire` leaves to a person: it imports each language's section by
 * name, not through an index.
 */
import { join } from 'node:path';

import { read as readModules } from './page-strings.mjs';

export const DIR = 'src/browser/strings';

/** The customer screen's words, as `{ customer: { tag: { key: text } } }`. */
export function read(packageDir, { addOn }) {
  return readModules(join(packageDir, DIR), { part: 'customer', addOn });
}
