/** What the add-on is proved with: itself as it was built, and an app that writes invoices. */
import { join } from 'node:path';

import { builtIn, type Bundle } from '@adminium/add-on-books-console/contract';

export { biller, invoices } from '@adminium/add-on-books-console/contract';
export const built = (): Bundle => builtIn(join(import.meta.dirname, '../..'));
