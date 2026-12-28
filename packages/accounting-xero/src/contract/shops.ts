/** The add-on as `npm run build` left it. */
import { join } from 'node:path';

import { builtIn, type Bundle } from '@adminium/add-on-books-console/contract';

export const built = (): Bundle => builtIn(join(import.meta.dirname, '../..'));
